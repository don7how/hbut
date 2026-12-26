// auth.js —— 统一身份认证(CAS) 登录
//
// 微信会强制带 MicroMessenger UA，被 auth 服务器 302 跳企业微信登录而 404，所以走【我们自己的后端】：
// 后端用 PC 身份登录 → 拿到指向 jwxt 的一次性 ticket 还给小程序 → 小程序自己(设备IP)去 jwxt 兑换会话。
// 之后查成绩/课表全程走设备 IP，后端只碰 auth 这一下。
import { backendRequest, hbutCookies } from "../../utils/request";
import userManager from "../userInfo";
import runtimeLogger from "../../utils/runtimeLogger";

// 本次登录会话状态
let _backendSessionId = "";

function asObj(data) {
  if (data == null) return null;
  if (typeof data === "object") return data;
  try { return JSON.parse(data); } catch (_) { return null; }
}

export async function getCasCaptcha() {
  const res = await backendRequest.get("/api/cas/init");
  const data = asObj(res.data);
  if (!data || !data.ok) throw new Error((data && data.message) || "后端获取验证码失败");
  _backendSessionId = data.sessionId;
  return data.captcha; // base64 data uri
}

export async function auth(captcha = "") {
  const { stuId, password } = userManager.getAccount();
  if (!_backendSessionId) {
    await getCasCaptcha().catch((error) => { if (error.cancelled) throw error; });
    if (!_backendSessionId) return { success: false, message: "登录会话失效，请刷新验证码" };
  }
  const body = JSON.stringify({
    sessionId: _backendSessionId,
    username: stuId,
    password,
    captcha,
  });
  let res;
  try {
    res = await backendRequest.post("/api/cas/login", body, { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    if (e.cancelled) throw e;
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
  _backendSessionId = "";
  return { success: true, message: "登录成功" };
}
