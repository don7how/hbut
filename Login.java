import java.awt.Desktop;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.regex.*;
import javax.crypto.Cipher;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * 湖北工业大学 统一身份认证(CAS / 金智authserver) 登录打通脚本。
 *
 * 流程：
 *   1) GET  auth.hbut.edu.cn/authserver/login?service=jwxt...   拿登录页 -> 解析 pwdEncryptSalt + execution
 *   2) GET  checkNeedCaptcha.htl?username=学号                  判断是否要验证码
 *   3) GET  getCaptcha.htl                                      取验证码图片(同一会话) -> 存盘并打开 -> 人工输入
 *   4) AES-CBC(salt) 加密密码  ->  POST authserver/login         提交
 *   5) 302 带 ticket -> 跟随跳回 jwxt -> 拿到 jwxt 会话 cookie    登录成功
 *
 * 编译: javac -encoding UTF-8 Login.java
 * 运行: java Login           (交互输入学号密码)
 *   或: 先 set HBUT_USER=学号 & set HBUT_PASS=密码  再 java Login
 */
public class Login {

    static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            + "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    static final String AUTH = "https://auth.hbut.edu.cn";
    static final String JWXT = "https://jwxt.hbut.edu.cn";
    static final String SERVICE = "https://jwxt.hbut.edu.cn/admin/caslogin";
    // 金智 authserver 加密用的字符集（固定）
    static final String CHARS = "ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678";
    static final Random RND = new Random();

    static {
        // 全局 cookie 罐：自动在每次请求里携带/保存 cookie（跨 auth 和 jwxt 两个域）
        CookieHandler.setDefault(new CookieManager(null, CookiePolicy.ACCEPT_ALL));
    }

    // ---------- HTTP ----------
    static class Resp {
        int status;
        String url;        // 实际请求到的最终 URL
        String location;   // 3xx 的 Location
        String contentType;
        byte[] body = new byte[0];
        String text() { return new String(body, StandardCharsets.UTF_8); }
    }

    static Resp request(String method, String url, String formBody, String referer) throws IOException {
        return request(method, url, formBody, referer, null);
    }

    static Resp request(String method, String url, String formBody, String referer,
                        Map<String, String> extra) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);   // 手动跟跳转，方便抓 ticket
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        c.setRequestMethod(method);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept", "text/html,application/json,image/png,*/*");
        if (referer != null) c.setRequestProperty("Referer", referer);
        if (extra != null)
            for (Map.Entry<String, String> e : extra.entrySet())
                c.setRequestProperty(e.getKey(), e.getValue());
        if (formBody != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            c.getOutputStream().write(formBody.getBytes(StandardCharsets.UTF_8));
        }
        int status = c.getResponseCode();
        Resp r = new Resp();
        r.status = status;
        r.url = url;
        r.location = c.getHeaderField("Location");
        r.contentType = c.getContentType();
        InputStream in = (status >= 400) ? c.getErrorStream() : c.getInputStream();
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

    static Resp get(String url, String referer) throws IOException { return request("GET", url, null, referer); }

    /** 跟随 3xx 跳转，返回最终非 3xx 响应（cookie 由 CookieManager 自动累积）。 */
    static Resp follow(Resp r, String referer) throws IOException {
        int hops = 0;
        while (r.status >= 300 && r.status < 400 && r.location != null && hops++ < 12) {
            String next = new URL(new URL(r.url), r.location).toString();
            System.out.println("    ↳ " + r.status + " -> " + next);
            r = get(next, referer);
        }
        return r;
    }

    // ---------- 工具 ----------
    static String find(String html, String... regexes) {
        for (String rx : regexes) {
            Matcher m = Pattern.compile(rx, Pattern.DOTALL).matcher(html);
            if (m.find()) return m.group(1);
        }
        return null;
    }

    static String randomStr(int len) {
        StringBuilder sb = new StringBuilder(len);
        for (int i = 0; i < len; i++) sb.append(CHARS.charAt(RND.nextInt(CHARS.length())));
        return sb.toString();
    }

    /** 金智 authserver 的密码加密：明文 = 随机64字符 + 密码；AES/CBC/PKCS7，key=salt，iv=随机16字符；输出 base64。 */
    static String encryptPwd(String pwd, String salt) throws Exception {
        if (salt == null || salt.isEmpty()) return pwd;
        byte[] key = salt.getBytes(StandardCharsets.UTF_8);
        byte[] iv = randomStr(16).getBytes(StandardCharsets.UTF_8);
        Cipher c = Cipher.getInstance("AES/CBC/PKCS5Padding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new IvParameterSpec(iv));
        byte[] enc = c.doFinal((randomStr(64) + pwd).getBytes(StandardCharsets.UTF_8));
        return Base64.getEncoder().encodeToString(enc);
    }

    static String enc(String s) throws Exception { return URLEncoder.encode(s, "UTF-8"); }

    /** 登录后：抓"全部成绩查询"页面 + 它引用的同源 JS，扫出真正的成绩数据接口地址。 */
    static void exploreGradePage() throws Exception {
        System.out.println("\n[6] 抓取\"全部成绩查询\"页面以定位数据接口 ...");
        String referer = JWXT + "/admin/indexMain/M1402";
        Resp page = follow(get(JWXT + "/xsd/xsdcjcx/qbcjcx", referer), referer);
        System.out.println("    页面状态: " + page.status + "  最终URL: " + page.url
                + "  类型: " + page.contentType + "  大小: " + page.body.length + " bytes");
        Path hp = Paths.get("grade_page.html").toAbsolutePath();
        Files.write(hp, page.body);
        System.out.println("    已保存页面: " + hp);

        // 把页面 + 同源脚本拼在一起扫
        StringBuilder all = new StringBuilder(page.text());
        Matcher sm = Pattern.compile("<script[^>]*src=\"([^\"]+)\"", Pattern.CASE_INSENSITIVE).matcher(page.text());
        Set<String> seen = new LinkedHashSet<>();
        int fetched = 0;
        while (sm.find() && fetched < 12) {
            String src = sm.group(1);
            if (src.startsWith("//")) src = "https:" + src;
            String abs = new URL(new URL(page.url), src).toString();
            if (!abs.startsWith(JWXT) || !seen.add(abs)) continue;   // 只看同源、去重
            try {
                Resp js = get(abs, page.url);
                all.append("\n/*FILE:").append(abs).append("*/\n").append(js.text());
                fetched++;
            } catch (Exception ignore) {}
        }
        System.out.println("    已扫描同源脚本: " + fetched + " 个");

        // 找候选数据接口（含 cj/cjcx/list/cx 等关键字的字符串）
        Set<String> cands = new LinkedHashSet<>();
        Matcher cm = Pattern.compile(
                "[\"'`]([^\"'`\\s]*(?:cjcx|qbcj|cjList|cjlist|cxcj|score|grade)[^\"'`\\s]*)[\"'`]").matcher(all);
        while (cm.find()) {
            String s = cm.group(1).trim();
            if (s.length() > 4) cands.add(s);
        }
        System.out.println("    扫到的候选接口/关键字:");
        if (cands.isEmpty()) System.out.println("      (没扫到 —— 请把 grade_page.html 内容发我)");
        else for (String s : cands) System.out.println("      • " + s);
        System.out.println("\n把上面候选接口、或 grade_page.html 内容发我，我来写抓成绩+解析。");
    }

    /** 登录后：翻完全部分页，去重合并所有成绩，保存并打印成绩单。 */
    @SuppressWarnings("unchecked")
    static void fetchAllGrades() throws Exception {
        String url = JWXT + "/admin/xsd/xsdcjcx/xsdQueryXscjList";
        String referer = JWXT + "/xsd/xsdcjcx/qbcjcx";
        Map<String, String> ajax = new LinkedHashMap<>();
        ajax.put("X-Requested-With", "XMLHttpRequest");
        ajax.put("Accept", "application/json, text/plain, */*");

        int size = 200;                 // 一页尽量多拿；服务器认 rows/pageSize 任一即可
        List<Map<String, Object>> all = new ArrayList<>();
        Set<String> seenIds = new HashSet<>();
        int total = -1;

        System.out.println("\n[7] 拉取全部成绩 ...");
        for (int page = 0; page < 60; page++) {
            // 同时带上几种分页参数命名（page/rows 与 pageNum/pageSize），服务器用哪个都行
            String body = "page=" + page + "&rows=" + size
                    + "&pageNum=" + (page + 1) + "&pageSize=" + size
                    + "&offset=" + (page * size) + "&limit=" + size + "&sort=&order=";
            Resp r = request("POST", url, body, referer, ajax);
            Object o;
            try { o = Json.parse(r.text()); }
            catch (Exception ex) {
                System.out.println("    解析失败，原始返回前 300 字符: "
                        + r.text().substring(0, Math.min(300, r.text().length())));
                return;
            }
            if (!(o instanceof Map)) { System.out.println("    返回不是 JSON 对象。"); return; }
            Map<String, Object> m = (Map<String, Object>) o;
            if (total < 0 && m.get("total") != null)
                total = (int) Double.parseDouble(String.valueOf(m.get("total")));
            Object res = m.get("results");
            List<Object> list = (res instanceof List) ? (List<Object>) res : new ArrayList<>();
            int added = 0;
            for (Object x : list) {
                Map<String, Object> row = (Map<String, Object>) x;
                if (seenIds.add(String.valueOf(row.get("id")))) { all.add(row); added++; }
            }
            System.out.println("    第 " + (page + 1) + " 页: 返回 " + list.size()
                    + " 条, 新增 " + added + ", 累计 " + all.size() + "/" + (total < 0 ? "?" : total));
            if (total >= 0 && all.size() >= total) break;
            if (list.isEmpty() || added == 0) break;       // 服务器没分页/已取完，停止避免死循环
        }

        // 合并保存（供后端阶段复用）
        Map<String, Object> merged = new LinkedHashMap<>();
        merged.put("total", (double) all.size());
        merged.put("results", all);
        Files.write(Paths.get("grades_raw.json").toAbsolutePath(),
                Json.stringify(merged).getBytes(StandardCharsets.UTF_8));
        System.out.println("    已保存 grades_raw.json (" + all.size() + " 条)");

        Grades.printReport(all);
    }

    // ---------- 主流程 ----------
    public static void main(String[] args) throws Exception {
        BufferedReader stdin = new BufferedReader(new InputStreamReader(System.in));
        Console con = System.console();

        String user = System.getenv("HBUT_USER");
        String pass = System.getenv("HBUT_PASS");
        if (user == null || user.isEmpty()) {
            System.out.print("学号: ");
            user = (con != null) ? con.readLine() : stdin.readLine();
        }
        if (pass == null || pass.isEmpty()) {
            if (con != null) pass = new String(con.readPassword("密码: "));
            else { System.out.print("密码(注意会明文显示): "); pass = stdin.readLine(); }
        }
        user = user.trim();

        // [1] 取登录页
        String loginUrl = AUTH + "/authserver/login?service=" + enc(SERVICE);
        System.out.println("\n[1] GET 登录页: " + loginUrl);
        Resp page = follow(get(loginUrl, null), null);
        String html = page.text();
        String postUrl = page.url;   // 提交回这个最终 URL（带正确 service）
        System.out.println("    状态: " + page.status + "  最终URL: " + postUrl);

        // [2] 解析关键字段
        String salt = find(html,
                "id=\"pwdEncryptSalt\"[^>]*value=\"([^\"]*)\"",
                "value=\"([^\"]*)\"[^>]*id=\"pwdEncryptSalt\"",
                "id=\"pwdDefaultEncryptSalt\"[^>]*value=\"([^\"]*)\"",
                "pwdDefaultEncryptSalt\\s*=\\s*[\"']([^\"']+)[\"']",
                "pwdEncryptSalt\\s*=\\s*[\"']([^\"']+)[\"']");
        String execution = find(html,
                "name=\"execution\"[^>]*value=\"([^\"]*)\"",
                "value=\"([^\"]*)\"[^>]*name=\"execution\"");

        System.out.println("[2] 解析登录页:");
        System.out.println("    pwdEncryptSalt = " + (salt == null ? "❌ 未找到" : salt + "  (长度 " + salt.length() + ")"));
        System.out.println("    execution      = " + (execution == null ? "❌ 未找到" : "已获取 (长度 " + execution.length() + ")"));
        if (salt == null || execution == null) {
            System.out.println("\n    ⚠ 关键字段没解析到。把下面这段登录页源码发我，我来修正正则：");
            System.out.println("------8<------");
            System.out.println(html.substring(0, Math.min(html.length(), 2000)));
            System.out.println("------8<------");
            return;
        }

        // [3] 是否需要验证码
        String captcha = "";
        Resp need = get(AUTH + "/authserver/checkNeedCaptcha.htl?username=" + enc(user)
                + "&_=" + System.currentTimeMillis(), postUrl);
        String needRaw = need.text().trim();
        boolean isNeed = needRaw.replaceAll("\\s", "").toLowerCase().contains("\"isneed\":true");
        System.out.println("[3] 是否需要验证码: " + isNeed + "   (接口返回: " + needRaw + ")");

        if (isNeed) {
            Resp cap = get(AUTH + "/authserver/getCaptcha.htl?" + System.currentTimeMillis(), postUrl);
            Path p = Paths.get("captcha.png").toAbsolutePath();
            Files.write(p, cap.body);
            System.out.println("    验证码图片已保存并尝试打开: " + p);
            try { Desktop.getDesktop().open(p.toFile()); }
            catch (Throwable t) {
                try { Runtime.getRuntime().exec(new String[]{"cmd", "/c", "start", "", p.toString()}); }
                catch (Throwable t2) { System.out.println("    (自动打开失败，请手动打开上面的图片)"); }
            }
            System.out.print("    请输入验证码: ");
            captcha = ((con != null) ? con.readLine() : stdin.readLine()).trim();
        }

        // [4] 加密密码并提交
        String encPwd = encryptPwd(pass, salt);
        String form = "username=" + enc(user)
                + "&password=" + enc(encPwd)
                + "&captcha=" + enc(captcha)
                + "&_eventId=submit"
                + "&cllt=userNameLogin"
                + "&dllt=generalLogin"
                + "&lt="
                + "&execution=" + enc(execution);
        System.out.println("[4] 提交登录 ...");
        Resp login = request("POST", postUrl, form, postUrl);
        System.out.println("    状态: " + login.status + (login.location != null ? "  Location: " + login.location : ""));

        // [5] 判定结果
        if (login.status >= 300 && login.status < 400 && login.location != null) {
            System.out.println("[5] ✅ 认证通过，跟随 ticket 跳回 jwxt ...");
            Resp after = follow(login, postUrl);
            System.out.println("    最终落地: " + after.status + "  " + after.url);
            System.out.println("    会话 Cookie:");
            CookieStore store = ((CookieManager) CookieHandler.getDefault()).getCookieStore();
            for (HttpCookie ck : store.getCookies())
                System.out.println("      [" + ck.getDomain() + "] " + ck.getName() + "=" + ck.getValue());
            System.out.println("\n✅ 登录链路已打通！");
            fetchAllGrades();
        } else {
            String body = login.text();
            String err = find(body,
                    "id=\"showErrorTip\"[^>]*>\\s*([^<]+?)\\s*<",
                    "id=\"msg\"[^>]*>\\s*([^<]+?)\\s*<",
                    "class=\"[^\"]*auth_error[^\"]*\"[^>]*>\\s*([^<]+?)\\s*<",
                    "\"msg\"\\s*:\\s*\"([^\"]*)\"");
            System.out.println("[5] ❌ 登录未成功。" + (err != null ? "提示: " + err.trim() : "未解析到明确错误，下面是返回片段："));
            if (err == null) {
                System.out.println("------8<------");
                System.out.println(body.substring(0, Math.min(body.length(), 1500)));
                System.out.println("------8<------");
            }
        }
    }
}
