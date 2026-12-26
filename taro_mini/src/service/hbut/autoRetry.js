// utils/requestWithRetry.js
import {
  notifySessionExpired,
  SessionExpiredError,
} from "../../utils/sessionGuard";

/**
 * 判断响应是否表示登录已失效
 * @param {*} response - axios 返回的响应对象
 * @returns {boolean}
 */
function isCaptchaOrBan(response) {
  const html = typeof response?.data === "string" ? response.data : "";
  // 超星滑块验证 / 教务封禁页面表示当前小程序会话已不可用。
  return /captcha|jcaptcha|ban_error|无法访问|chaoxing\.com\/load\.min\.js/i.test(html);
}

/**
 * 教务请求状态包装器
 * @param {Function} requestFn - 返回 Promise<response> 的请求函数
 * @returns {Promise<any>}
 */
export async function AutoRetry(requestFn) {
  // 注意：原本会在 ret≠0/未登录 时自动调 auth() 静默重登。但本项目的 CAS 登录必须人工输图形验证码，
  // 无法在后台静默重登——硬重登只会发起一堆卡住/超时的请求（学期交替期课表/周次/作息全 ret≠0 时尤其明显）。
  // 故这里不再自动重登：业务错误码(ret≠0)一律原样返回，交由各调用方自行检查 response.data.ret 处理。
  const response = await requestFn();

  // 验证码/封禁页统一按登录失效处理：清本地登录态并跳转登录页。
  if (isCaptchaOrBan(response)) {
    notifySessionExpired();
    throw new SessionExpiredError();
  }

  return response;
}
