// src/utils/sessionGuard.js
// 会话失效统一处理：探测到 jwxt 登录态失效时，提示用户并跳回登录页。
// 带「去抖」：并发的多个请求同时探测到掉线时，只跳转 + 提示一次，避免刷屏 / 反复 reLaunch。
//
// ⚠ 本模块只依赖 Taro，刻意不 import 业务模块（request / userInfo 等），
//   否则会与请求层形成循环依赖。清 Cookie / 改登录态由外部通过 registerSessionExpiredHandler 注入。
import Taro from "@tarojs/taro";

const LOGIN_ROUTE = "/modules/pages/login/index";
export const SESSION_EXPIRED_MESSAGE = "登录已过期，请重新登录";

// 掉线专用错误：请求层探测到会话失效时抛它，上层可据 err.sessionExpired 识别并静默处理。
export class SessionExpiredError extends Error {
  constructor(message = SESSION_EXPIRED_MESSAGE) {
    super(message);
    this.name = "SessionExpiredError";
    this.sessionExpired = true;
  }
}

let handling = false;
let onExpire = null;

/** 注入「会话失效时的本地状态清理」回调（如清 Cookie、置 isLoggedIn=false）。 */
export function registerSessionExpiredHandler(fn) {
  onExpire = typeof fn === "function" ? fn : null;
}

/** 登录成功后调用，解除去抖，使下一次掉线能再次触发跳转。 */
export function resetSessionGuard() {
  handling = false;
}

/** 是否当前就停在登录页（登录页内部的失败不必再跳自己）。 */
function onLoginPage() {
  try {
    const pages = typeof Taro.getCurrentPages === "function" ? Taro.getCurrentPages() : [];
    const top = pages[pages.length - 1];
    const route = (top && (top.route || top.__route__)) || "";
    return route.indexOf("modules/pages/login") !== -1;
  } catch {
    return false;
  }
}

/**
 * 通知「会话已失效」。去抖：一个失效周期内只清理 + 提示 + 跳转一次。
 */
export function notifySessionExpired() {
  if (handling) return;
  handling = true;

  // 清理本地登录态（清 Cookie / 置未登录），失败不阻断跳转。
  try {
    if (onExpire) onExpire();
  } catch (_) {
    // ignore
  }

  if (onLoginPage()) {
    Taro.showToast({ title: SESSION_EXPIRED_MESSAGE, icon: "none", duration: 2000 });
  } else {
    Taro.reLaunch({ url: LOGIN_ROUTE })
      .then(() => Taro.showToast({ title: SESSION_EXPIRED_MESSAGE, icon: "none", duration: 2000 }))
      .catch(() => {});
  }

  // 3 秒后解除去抖，避免偶发再次掉线时永远不再提示。
  setTimeout(() => {
    handling = false;
  }, 3000);
}
