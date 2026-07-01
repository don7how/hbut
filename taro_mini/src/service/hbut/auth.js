// auth.js —— 统一身份认证(CAS) 登录
//
// 两条路径：
//   · H5  ：浏览器直连 auth.hbut.edu.cn（经 /hbut_auth 代理），登录从用户自己的 IP 发出，风控最干净。
//   · weapp：微信会强制带 MicroMessenger UA，被 auth 服务器 302 跳企业微信登录而 404，所以改走【我们自己的后端】：
//            后端用 PC 身份登录 → 拿到指向 jwxt 的一次性 ticket 还给小程序 → 小程序自己(设备IP)去 jwxt 兑换会话。
//            之后查成绩/课表全程走设备 IP，后端只碰 auth 这一下。
import Taro from "@tarojs/taro";
import { authRequest, hbutRequest, backendRequest, hbutCookies } from "../../utils/request";
import { API_BASE } from "../../config/api";
import { encryptCasPassword } from "../../utils/hbut/casEncrypt";
import userManager from "../userInfo";
import runtimeLogger from "../../utils/runtimeLogger";

const IS_H5 = process.env.TARO_ENV === "h5";
const JWXT = "https://jwxt.hbut.edu.cn";
const SERVICE = JWXT + "/admin/caslogin";
const LOGIN_PATH = "/authserver/login?service=" + encodeURIComponent(SERVICE);
const REFERER = "https://jwxt.hbut.edu.cn/admin/login";

// 本次登录会话状态
let _session = { salt: "", execution: "", backendSessionId: "" };

function asObj(data) {
  if (data == null) return null;
  if (typeof data === "object") return data;
  try { return JSON.parse(data); } catch (_) { return null; }
}

function find(html, regexes) {
  for (const re of regexes) {
    const m = html.match(re);
    if (m) return m[1];
  }
  return "";
}

function extractError(html) {
  if (!html) return "";
  // 金智 authserver 的错误文案在 <span id="showErrorTip"><span>真实信息</span></span>（套了一层子标签）；
  // (?:<[^>]*>\s*)* 用来跳过嵌套开标签再取文本，空的 showErrorTip 不会匹配。
  // ⚠ 不做「含『验证码』+『错误』」松散兜底：登录页硬编码了 alt="验证码错误"、到处是"密码/错误"字样，
  //   任何 contains 判断都会把账号密码错误报成验证码错。只认 showErrorTip 里服务端注入的真实文案。
  // 嵌套跳过只允许「开标签」(<[^/]...)：否则空的 <span id="showErrorTip"></span> 那个 </span> 会被
  // 当成嵌套标签吞掉，越过本元素一路吞到下游无关文本(如页面里的"手机号")造成假阳性。
  const e = find(html, [
    /id="showErrorTip"[^>]*>\s*(?:<[^/][^>]*>\s*)*([^<]+?)\s*</,
    /id="msg"[^>]*>\s*(?:<[^/][^>]*>\s*)*([^<]+?)\s*</,
    /class="[^"]*auth_error[^"]*"[^>]*>\s*(?:<[^/][^>]*>\s*)*([^<]+?)\s*</,
    /"msg"\s*:\s*"([^"]+?)"/,
    /"message"\s*:\s*"([^"]+?)"/,
  ]);
  return e ? e.trim() : "";
}

// ════════════════ H5：直连 CAS ════════════════
async function initCasSessionDirect() {
  const res = await authRequest.get(LOGIN_PATH, { headers: { Referer: REFERER }, withCredentials: true });
  const html = typeof res.data === "string" ? res.data : String(res.data || "");
  _session.salt = find(html, [
    /id="pwdEncryptSalt"[^>]*value="([^"]*)"/,
    /value="([^"]*)"[^>]*id="pwdEncryptSalt"/,
    /id="pwdDefaultEncryptSalt"[^>]*value="([^"]*)"/,
    /pwdDefaultEncryptSalt\s*=\s*["']([^"']+)["']/,
    /pwdEncryptSalt\s*=\s*["']([^"']+)["']/,
  ]);
  _session.execution = find(html, [
    /name="execution"[^>]*value="([^"]*)"/,
    /value="([^"]*)"[^>]*name="execution"/,
  ]);
  if (!_session.execution) runtimeLogger.warn("Auth", "未解析到 execution（H5）");
  return { ok: !!_session.execution };
}

async function getCaptchaDirect() {
  if (!_session.execution) await initCasSessionDirect();
  // 浏览器经代理直接加载图片即可（带上 GET 登录页时种下的会话 cookie）
  return `${API_BASE.auth}/authserver/getCaptcha.htl?${Date.now()}`;
}

async function authDirect(captcha) {
  const { stuId, password } = userManager.getAccount();
  if (!_session.execution) {
    const init = await initCasSessionDirect();
    if (!init.ok) return { success: false, message: "无法初始化登录会话，请重试" };
  }
  let encPwd;
  try { encPwd = encryptCasPassword(password, _session.salt); }
  catch (e) { return { success: false, message: `密码加密失败: ${e.message}` }; }

  const form =
    "username=" + encodeURIComponent(stuId) +
    "&password=" + encodeURIComponent(encPwd) +
    "&captcha=" + encodeURIComponent(captcha) +
    "&_eventId=submit&cllt=userNameLogin&dllt=generalLogin&lt=" +
    "&execution=" + encodeURIComponent(_session.execution);

  const res = await authRequest.post(LOGIN_PATH, form, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      Referer: REFERER,
      Origin: "https://auth.hbut.edu.cn",
    },
    withCredentials: true,
  });
  const body = typeof res.data === "string" ? res.data : JSON.stringify(res.data || "");
  const err = extractError(body);
  if (err) { await initCasSessionDirect().catch(() => {}); return { success: false, message: err }; }
  const stillOnLogin = /name="execution"/.test(body) || /pwdEncryptSalt/.test(body);
  if (stillOnLogin) { await initCasSessionDirect().catch(() => {}); return { success: false, message: "登录失败，请检查账号密码或验证码" }; }
  _session = { salt: "", execution: "", backendSessionId: "" };
  return { success: true, message: "登录成功" };
}

// ════════════════ weapp：经后端中转 ════════════════
async function getCaptchaBackend() {
  const res = await backendRequest.get("/api/cas/init");
  const data = asObj(res.data);
  if (!data || !data.ok) throw new Error((data && data.message) || "后端获取验证码失败");
  _session.backendSessionId = data.sessionId;
  return data.captcha; // base64 data uri
}

async function authBackend(captcha) {
  const { stuId, password } = userManager.getAccount();
  if (!_session.backendSessionId) {
    await getCaptchaBackend().catch(() => {});
    if (!_session.backendSessionId) return { success: false, message: "登录会话失效，请刷新验证码" };
  }
  const body = JSON.stringify({
    sessionId: _session.backendSessionId,
    username: stuId,
    password,
    captcha,
  });
  let res;
  try {
    res = await backendRequest.post("/api/cas/login", body, { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    runtimeLogger.error("Auth", "后端登录请求失败", e);
    return { success: false, message: "连不上登录服务，请确认后端已启动" };
  }
  const data = asObj(res.data);
  if (!data || !data.ok) return { success: false, message: (data && data.message) || "登录失败" };

  // 后端已建立并校验好 jwxt 会话，把它的 cookie 灌进 hbutCookies，设备直接用它查成绩/课表
  if (data.cookies && typeof data.cookies === "object") {
    Object.keys(data.cookies).forEach((k) => hbutCookies.set(k, data.cookies[k]));
  } else {
    return { success: false, message: "后端未返回会话，请重试" };
  }
  _session = { salt: "", execution: "", backendSessionId: "" };
  return { success: true, message: "登录成功" };
}

// ════════════════ 对外统一接口 ════════════════
export async function initCasSession() {
  return IS_H5 ? initCasSessionDirect() : { ok: true };
}
export async function getCasCaptcha() {
  return IS_H5 ? getCaptchaDirect() : getCaptchaBackend();
}
export async function auth(captcha = "") {
  return IS_H5 ? authDirect(captcha) : authBackend(captcha);
}
