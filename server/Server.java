import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.nio.file.Files;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import javax.crypto.Cipher;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.*;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;

/**
 * HBUT 统一认证(CAS) 登录中转后端 —— 零依赖（JDK 自带 HttpServer + javax.crypto）。
 *
 * 设计要点（最小暴露 + 防风控）：
 *   - 后端只对 auth.hbut.edu.cn 做 2 个请求（取登录页 + POST 登录），用 PC 身份绕过微信UA重定向。
 *   - POST 成功后拿到指向 jwxt 的一次性 ticket，【不消费】，原样还给小程序；
 *     由小程序(用户设备 IP)自己去 jwxt 兑换会话 → 后续查询全程走用户 IP。
 *   - 按学号限频，防止把账号刷到锁定。会话 5 分钟过期清理。
 *
 * 接口：
 *   GET  /api/cas/init                          → { ok, sessionId, captcha(base64 data uri) }
 *   POST /api/cas/login {sessionId,username,password,captcha} → { ok, ticketUrl, message }
 *   GET  /health
 *
 * 编译: javac -encoding UTF-8 Server.java Json.java
 * 运行: java Server [port]        (默认 8080)
 */
public class Server {

    static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            + "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    static final String AUTH = "https://auth.hbut.edu.cn";
    static final String JWXT = "https://jwxt.hbut.edu.cn";
    static final String SERVICE = JWXT + "/admin/caslogin";
    static String LOGIN_URL;       // 在 main 里初始化（需要 url 编码）
    static final String CHARS = "ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678";
    static final Random RND = new Random();

    // ---- 会话与限频 ----
    static class Sess {
        Map<String, String> cookies = new LinkedHashMap<>();
        String salt = "", execution = "";
        long ts;
        Proxy proxy = Proxy.NO_PROXY;   // 本会话固定走这个出口节点（init 选定、login 复用）
        int nodeIdx = -1;
    }
    static final Map<String, Sess> SESSIONS = new ConcurrentHashMap<>();
    static final Map<String, long[]> RATE = new ConcurrentHashMap<>(); // 学号 -> [窗口起点ms, 次数]
    static final int RATE_MAX = 10, RATE_WINDOW_MS = 60 * 60 * 1000; // 每学号每小时最多 10 次

    // ---- 出口节点池 ----
    // 每个端口是 sing-box/clash 的一个本地 SOCKS 入站，各自绑定一个出口节点（见 exit-nodes.singbox.json）。
    // 登录握手从这些出口发出，使 auth 侧看到的登录 IP 分散，避免「单 IP 多账号」被当撞库封禁。
    // 从环境变量读：EXIT_SOCKS_PORTS=10001,10002,10003 ；留空 → 直连（保持原行为，可灰度上线）。
    static final int[] NODE_PORTS = parsePorts(System.getenv("EXIT_SOCKS_PORTS"));
    static final java.util.concurrent.atomic.AtomicInteger RR = new java.util.concurrent.atomic.AtomicInteger();

    static int[] parsePorts(String csv) {
        if (csv == null || csv.trim().isEmpty()) return new int[0];
        String[] parts = csv.trim().split("\\s*,\\s*");
        int[] out = new int[parts.length];
        for (int i = 0; i < parts.length; i++) out[i] = Integer.parseInt(parts[i].trim());
        return out;
    }

    /** 轮询选一个出口节点；池为空则直连。init 时定，login 复用同一节点（auth 的验证码/会话 cookie 需同 IP）。 */
    static Proxy pickNode(Sess s) {
        if (NODE_PORTS.length == 0) { s.nodeIdx = -1; return Proxy.NO_PROXY; }
        int idx = Math.floorMod(RR.getAndIncrement(), NODE_PORTS.length);
        s.nodeIdx = idx;
        return new Proxy(Proxy.Type.SOCKS, new InetSocketAddress("127.0.0.1", NODE_PORTS[idx]));
    }

    public static void main(String[] args) throws Exception {
        LOGIN_URL = AUTH + "/authserver/login?service=" + enc(SERVICE);
        // 端口优先级：环境变量 PORT（微信云托管/容器注入）> 命令行参数 > 默认 8080
        int port = 8080;
        String envPort = System.getenv("PORT");
        if (envPort != null && !envPort.trim().isEmpty()) port = Integer.parseInt(envPort.trim());
        else if (args.length > 0) port = Integer.parseInt(args[0]);
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/api/cas/init", Server::handleInit);
        server.createContext("/api/cas/login", Server::handleLogin);
        server.createContext("/api/weather/jwt", Server::handleWeatherJwt);
        server.createContext("/api/notice", Server::handleNotice);
        server.createContext("/health", ex -> respond(ex, 200, "{\"ok\":true}"));
        // 根路径：优先返回备案落地页 index.html（云托管绑定自定义域名后对外展示），
        // 文件缺失时退回 JSON，云托管健康检查探测 "/" 仍返回 200。
        server.createContext("/", Server::handleRoot);
        server.setExecutor(Executors.newFixedThreadPool(16));
        server.start();
        System.out.println("✅ CAS 中转后端已启动: http://localhost:" + port);
        System.out.println("   GET  /api/cas/init");
        System.out.println("   POST /api/cas/login");

        ScheduledExecutorService sch = Executors.newSingleThreadScheduledExecutor();
        sch.scheduleAtFixedRate(() -> {
            long now = System.currentTimeMillis();
            SESSIONS.entrySet().removeIf(e -> now - e.getValue().ts > 5 * 60 * 1000);
        }, 1, 1, TimeUnit.MINUTES);
    }

    // ---------- 根路径（备案落地页） ----------
    static void handleRoot(HttpExchange ex) throws IOException {
        if (cors(ex)) return;
        File idx = new File("index.html");
        if (idx.isFile()) {
            byte[] html = Files.readAllBytes(idx.toPath());
            Headers h = ex.getResponseHeaders();
            h.set("Content-Type", "text/html; charset=UTF-8");
            h.set("Access-Control-Allow-Origin", "*");
            ex.sendResponseHeaders(200, html.length);
            try (OutputStream os = ex.getResponseBody()) { os.write(html); }
        } else {
            respond(ex, 200, "{\"ok\":true,\"service\":\"hbut-cas\"}");
        }
    }

    // ---------- 接口 ----------
    static void handleInit(HttpExchange ex) throws IOException {
        if (cors(ex)) return;
        try {
            Sess s = new Sess();
            s.ts = System.currentTimeMillis();
            s.proxy = pickNode(s);   // 本会话固定出口节点：后面 login 复用同一个
            Resp page = req("GET", LOGIN_URL, null, s, null);
            String html = page.text();
            s.salt = find(html,
                    "id=\"pwdEncryptSalt\"[^>]*value=\"([^\"]*)\"",
                    "value=\"([^\"]*)\"[^>]*id=\"pwdEncryptSalt\"",
                    "id=\"pwdDefaultEncryptSalt\"[^>]*value=\"([^\"]*)\"",
                    "pwdDefaultEncryptSalt\\s*=\\s*[\"']([^\"']+)[\"']",
                    "pwdEncryptSalt\\s*=\\s*[\"']([^\"']+)[\"']");
            s.execution = find(html,
                    "name=\"execution\"[^>]*value=\"([^\"]*)\"",
                    "value=\"([^\"]*)\"[^>]*name=\"execution\"");
            if (s.execution.isEmpty()) {
                respond(ex, 502, jstr("ok", false, "message", "登录页解析失败(状态" + page.status + ")"));
                return;
            }
            Resp cap = req("GET", AUTH + "/authserver/getCaptcha.htl?" + System.currentTimeMillis(), null, s, null);
            String b64 = Base64.getEncoder().encodeToString(cap.body);
            String mime = (cap.body.length > 1 && (cap.body[0] & 0xff) == 0xFF && (cap.body[1] & 0xff) == 0xD8)
                    ? "image/jpeg" : "image/png";
            String id = "s" + Long.toHexString(System.nanoTime()) + Integer.toHexString(RND.nextInt(1 << 24));
            SESSIONS.put(id, s);

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("sessionId", id);
            out.put("captcha", "data:" + mime + ";base64," + b64);
            respond(ex, 200, Json.stringify(out));
        } catch (Exception e) {
            respond(ex, 500, jstr("ok", false, "message", String.valueOf(e.getMessage())));
        }
    }

    @SuppressWarnings("unchecked")
    static void handleLogin(HttpExchange ex) throws IOException {
        if (cors(ex)) return;
        try {
            Object parsed = Json.parse(readBody(ex));
            Map<String, Object> in = (parsed instanceof Map) ? (Map<String, Object>) parsed : new HashMap<>();
            String id = sval(in, "sessionId"), user = sval(in, "username"),
                    pass = sval(in, "password"), captcha = sval(in, "captcha");

            Sess s = SESSIONS.remove(id);   // 一次性
            if (s == null) { respond(ex, 400, jstr("ok", false, "message", "会话已过期，请重新获取验证码")); return; }
            if (!rateOk(user)) { respond(ex, 429, jstr("ok", false, "message", "登录过于频繁，请稍后再试")); return; }

            String encPwd = encryptPwd(pass, s.salt);
            String form = "username=" + enc(user) + "&password=" + enc(encPwd)
                    + "&captcha=" + enc(captcha) + "&_eventId=submit"
                    + "&cllt=userNameLogin&dllt=generalLogin&lt=&execution=" + enc(s.execution);
            Map<String, String> h = new HashMap<>();
            h.put("Referer", AUTH + "/authserver/login");
            h.put("Origin", AUTH);
            Resp login = req("POST", LOGIN_URL, form, s, h);

            // 后端自己跟随全部跳转（含消费 jwxt 的一次性 ticket），在【后端】建立 jwxt 会话
            Resp r = login;
            boolean reachedJwxt = false;
            int hops = 0;
            while (r.status >= 300 && r.status < 400 && r.location != null && hops++ < 12) {
                String next = new URL(new URL(LOGIN_URL), r.location).toString();
                if (next.startsWith(JWXT)) reachedJwxt = true;
                r = req("GET", next, null, s, null);
            }
            if (!reachedJwxt) {
                // 错误页可能在首个 POST 响应体里(直接 200/401 重渲染登录页)，也可能在被 302 带回登录页后的最终响应里
                String err = extractError(login.text());
                if (err.isEmpty() && r != login) err = extractError(r.text());
                respond(ex, 200, jstr("ok", false, "message",
                        err.isEmpty() ? "登录失败，请检查账号密码或验证码" : err));
                return;
            }

            // 校验会话是否真的登录成功：取一条成绩看是否返回业务 JSON（而非 jwxt 登录页）
            Map<String, String> ph = new HashMap<>();
            ph.put("X-Requested-With", "XMLHttpRequest");
            ph.put("Referer", JWXT + "/admin/login");
            Resp probe = req("GET", JWXT + "/admin/xsd/xsdcjcx/xsdQueryXscjList?page.size=1", null, s, ph);
            String pt = probe.text();
            boolean authed = pt.contains("\"ret\"") || pt.contains("\"results\"") || pt.contains("\"rows\"");
            if (!authed) {
                respond(ex, 200, jstr("ok", false, "message", "登录态校验失败，请重试（验证码或密码可能不对）"));
                return;
            }

            // 把后端建立好的 jwxt 会话 cookie 交给设备，设备直接用它查成绩/课表
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("message", "登录成功");
            out.put("cookies", s.cookies);
            respond(ex, 200, Json.stringify(out));
        } catch (Exception e) {
            respond(ex, 500, jstr("ok", false, "message", String.valueOf(e.getMessage())));
        }
    }

    // ---------- HTTP 客户端（每会话手动管 cookie） ----------
    static class Resp {
        int status;
        String location;
        byte[] body = new byte[0];
        String text() { return new String(body, StandardCharsets.UTF_8); }
    }

    // 教务站点证书过期/自签时仍可访问：不校验证书链与主机名。
    // 仅作用于 req() 的教务出口请求；后端自身对外不暴露 TLS。
    static volatile SSLSocketFactory TRUST_ALL_FACTORY;

    static SSLSocketFactory trustAllFactory() throws IOException {
        if (TRUST_ALL_FACTORY == null) {
            synchronized (Server.class) {
                if (TRUST_ALL_FACTORY == null) {
                    try {
                        TrustManager[] tm = { new X509TrustManager() {
                            public void checkClientTrusted(X509Certificate[] c, String a) {}
                            public void checkServerTrusted(X509Certificate[] c, String a) {}
                            public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                        }};
                        SSLContext ctx = SSLContext.getInstance("TLS");
                        ctx.init(null, tm, new SecureRandom());
                        TRUST_ALL_FACTORY = ctx.getSocketFactory();
                    } catch (Exception e) {
                        throw new IOException("init trust-all SSLContext: " + e);
                    }
                }
            }
        }
        return TRUST_ALL_FACTORY;
    }

    static Resp req(String method, String url, String body, Sess s, Map<String, String> extra) throws IOException {
        Proxy proxy = (s != null && s.proxy != null) ? s.proxy : Proxy.NO_PROXY;
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection(proxy);
        if (c instanceof HttpsURLConnection) {
            HttpsURLConnection h = (HttpsURLConnection) c;
            h.setSSLSocketFactory(trustAllFactory());
            h.setHostnameVerifier((host, sess) -> true);
        }
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        c.setRequestMethod(method);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept", "text/html,application/json,image/png,*/*");
        String ck = cookieHeader(s);
        if (!ck.isEmpty()) c.setRequestProperty("Cookie", ck);
        if (extra != null) for (Map.Entry<String, String> e : extra.entrySet()) c.setRequestProperty(e.getKey(), e.getValue());
        if (body != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
        }
        int st = c.getResponseCode();
        Map<String, List<String>> hs = c.getHeaderFields();
        List<String> sc = hs.get("Set-Cookie");
        if (sc == null) sc = hs.get("set-cookie");
        if (sc != null) for (String hh : sc) mergeCookie(s, hh);

        Resp r = new Resp();
        r.status = st;
        r.location = c.getHeaderField("Location");
        InputStream in = (st >= 400) ? c.getErrorStream() : c.getInputStream();
        if (in != null) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) != -1) bos.write(buf, 0, n);
            in.close();
            r.body = bos.toByteArray();
        }
        c.disconnect();
        return r;
    }

    static String cookieHeader(Sess s) {
        StringBuilder b = new StringBuilder();
        for (Map.Entry<String, String> e : s.cookies.entrySet()) {
            if (b.length() > 0) b.append("; ");
            b.append(e.getKey()).append("=").append(e.getValue());
        }
        return b.toString();
    }

    static void mergeCookie(Sess s, String setCookie) {
        if (setCookie == null) return;
        String first = setCookie.split(";", 2)[0].trim();
        int eq = first.indexOf('=');
        if (eq > 0) s.cookies.put(first.substring(0, eq).trim(), first.substring(eq + 1).trim());
    }

    // ---------- 公告（改 notice.json 即生效，无需发版；删除文件即下线） ----------
    static void handleNotice(HttpExchange ex) throws IOException {
        if (cors(ex)) return;
        File f = new File("notice.json");
        if (f.isFile()) {
            String json = Files.readString(f.toPath(), StandardCharsets.UTF_8);
            respond(ex, 200, "{\"ok\":true,\"notice\":" + json + "}");
        } else {
            respond(ex, 200, "{\"ok\":true,\"notice\":null}");
        }
    }

    // ---------- 工具 ----------
    static String find(String html, String... regexes) {
        for (String rx : regexes) {
            Matcher m = Pattern.compile(rx, Pattern.DOTALL).matcher(html);
            if (m.find()) return m.group(1);
        }
        return "";
    }

    static String extractError(String html) {
        if (html == null || html.isEmpty()) return "";
        // 金智 authserver 把服务端错误文案放在 <span id="showErrorTip"><span>真实信息</span></span>——
        // 外层套了一层子标签。正则里的 (?:<[^>]*>\s*)* 用来跳过这些嵌套开标签再取文本；空的 showErrorTip
        // (无文本)不会匹配，会自动跳到下一个被填充的同名元素。也兼容纯 JSON 返回。
        //
        // ⚠ 绝不能再用「页面是否含『验证码』+『错误』」这类松散 contains 兜底：登录页 HTML 里
        //   硬编码了 alt="验证码错误"，并到处是"密码/错误"字样，任何 contains 判断都会把账号密码错
        //   误报成验证码错(这正是之前的 bug)。唯一可靠来源就是 showErrorTip 里服务端注入的文案。
        // 嵌套跳过只允许「开标签」(<[^/]...)：否则空的 <span id="showErrorTip"></span> 那个 </span> 会被
        // 当成嵌套标签吞掉，进而越过本元素一路吞到下游无关文本(如页面里的"手机号")造成假阳性。
        String e = find(html,
                "id=\"showErrorTip\"[^>]*>\\s*(?:<[^/][^>]*>\\s*)*([^<]+?)\\s*<",
                "id=\"msg\"[^>]*>\\s*(?:<[^/][^>]*>\\s*)*([^<]+?)\\s*<",
                "class=\"[^\"]*auth_error[^\"]*\"[^>]*>\\s*(?:<[^/][^>]*>\\s*)*([^<]+?)\\s*<",
                "\"msg\"\\s*:\\s*\"([^\"]+?)\"",
                "\"message\"\\s*:\\s*\"([^\"]+?)\"");
        return e == null ? "" : e.trim();
    }

    static String randomStr(int len) {
        StringBuilder sb = new StringBuilder(len);
        for (int i = 0; i < len; i++) sb.append(CHARS.charAt(RND.nextInt(CHARS.length())));
        return sb.toString();
    }

    static String encryptPwd(String pwd, String salt) throws Exception {
        if (salt == null || salt.isEmpty()) return pwd;
        Cipher c = Cipher.getInstance("AES/CBC/PKCS5Padding");
        c.init(Cipher.ENCRYPT_MODE,
                new SecretKeySpec(salt.getBytes(StandardCharsets.UTF_8), "AES"),
                new IvParameterSpec(randomStr(16).getBytes(StandardCharsets.UTF_8)));
        byte[] enc = c.doFinal((randomStr(64) + pwd).getBytes(StandardCharsets.UTF_8));
        return Base64.getEncoder().encodeToString(enc);
    }

    static boolean rateOk(String user) {
        if (user == null || user.isEmpty()) return true;
        long now = System.currentTimeMillis();
        long[] v = RATE.compute(user, (k, old) -> {
            if (old == null || now - old[0] > RATE_WINDOW_MS) return new long[]{now, 1};
            old[1]++; return old;
        });
        return v[1] <= RATE_MAX;
    }

    static String enc(String s) throws Exception { return URLEncoder.encode(s, "UTF-8"); }

    // ---------- 和风天气 JWT 签发 ----------
    // 和风天气的凭据 ID、开发者 ID 和项目 ID 必须与上传的公钥对应。
    static final String QW_KID = envOr("QWEATHER_KID", "");
    static final String QW_ISS = envOr("QWEATHER_ISS", "");
    static final String QW_SUB = envOr("QWEATHER_SUB", "");
    static final String QW_KEY_FILE = envOr("QWEATHER_PRIVATE_KEY_FILE", "");
    static volatile String qwToken;
    static volatile long qwExp;

    static String envOr(String k, String def) {
        String v = System.getenv(k);
        return v == null || v.trim().isEmpty() ? def : v.trim();
    }

    static PrivateKey weatherPrivateKey() throws IOException, GeneralSecurityException {
        String encoded = QW_KEY_FILE.isEmpty()
                ? System.getenv("QWEATHER_PRIVATE_KEY")
                : Files.readString(new File(QW_KEY_FILE).toPath(), StandardCharsets.US_ASCII);
        String base64 = encoded.replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "").replaceAll("\\s+", "");
        return KeyFactory.getInstance("Ed25519")
                .generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(base64)));
    }

    static void handleWeatherJwt(HttpExchange ex) throws IOException {
        if (cors(ex)) return;
        String priv = System.getenv("QWEATHER_PRIVATE_KEY");
        if (QW_KEY_FILE.isEmpty() && (priv == null || priv.trim().isEmpty())) {
            respond(ex, 503, "{\"ok\":false,\"message\":\"未配置 QWEATHER_PRIVATE_KEY\"}");
            return;
        }
        if (QW_KID.isEmpty() || QW_ISS.isEmpty() || QW_SUB.isEmpty()) {
            respond(ex, 503, jstr("ok", false, "message", "未配置和风天气凭据 ID、开发者 ID 或项目 ID"));
            return;
        }
        try {
            long now = System.currentTimeMillis() / 1000;
            if (qwToken == null || now > qwExp - 300) {
                synchronized (Server.class) {
                    if (qwToken == null || now > qwExp - 300) {
                        long exp = now + 86000; // 和风上限 86400，留余量
                        String h = b64url(jstr("alg", "EdDSA", "kid", QW_KID));
                        String p = b64url(jstr("iss", QW_ISS, "sub", QW_SUB, "iat", now - 30, "exp", exp));
                        Signature sig = Signature.getInstance("Ed25519");
                        sig.initSign(weatherPrivateKey());
                        sig.update((h + "." + p).getBytes(StandardCharsets.UTF_8));
                        qwToken = h + "." + p + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(sig.sign());
                        qwExp = exp;
                    }
                }
            }
            respond(ex, 200, "{\"ok\":true,\"token\":\"" + qwToken + "\",\"exp\":" + qwExp + "}");
        } catch (Exception e) {
            respond(ex, 500, "{\"ok\":false,\"message\":\"天气凭证签发失败\"}");
        }
    }

    static String b64url(String s) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }

    static String sval(Map<String, Object> m, String k) {
        Object v = m.get(k);
        return v == null ? "" : String.valueOf(v);
    }

    static String readBody(HttpExchange ex) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[4096]; int n;
        InputStream in = ex.getRequestBody();
        while ((n = in.read(buf)) != -1) bos.write(buf, 0, n);
        return new String(bos.toByteArray(), StandardCharsets.UTF_8);
    }

    /** 简易构造小 JSON 对象字符串。 */
    static String jstr(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(String.valueOf(kv[i]), kv[i + 1]);
        return Json.stringify(m);
    }

    static boolean cors(HttpExchange ex) throws IOException {
        Headers h = ex.getResponseHeaders();
        h.set("Access-Control-Allow-Origin", "*");
        h.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
        h.set("Access-Control-Allow-Headers", "Content-Type");
        if ("OPTIONS".equalsIgnoreCase(ex.getRequestMethod())) {
            ex.sendResponseHeaders(204, -1);
            ex.close();
            return true;
        }
        return false;
    }

    static void respond(HttpExchange ex, int code, String json) throws IOException {
        byte[] b = json.getBytes(StandardCharsets.UTF_8);
        Headers h = ex.getResponseHeaders();
        h.set("Content-Type", "application/json; charset=utf-8");
        h.set("Access-Control-Allow-Origin", "*");
        ex.sendResponseHeaders(code, b.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(b); }
    }
}
