// utils/requestWithRetry.js
import { auth } from "./auth";
import runtimeLogger from "../../utils/runtimeLogger";

/**
 * 判断响应是否表示登录已失效
 * @param {*} response - axios 返回的响应对象
 * @returns {boolean}
 */
function isCaptchaOrBan(response) {
  const html = typeof response?.data === "string" ? response.data : "";
  // 超星滑块验证 / 教务封禁页面 → 不应重试，需用户手动登录
  return /captcha|jcaptcha|ban_error|无法访问|chaoxing\.com\/load\.min\.js/i.test(html);
}

function isLoginInvalid(response) {
  // 1. 业务 JSON 返回错误码（常见 ret !== 0 或 code 非 200）
  if (response?.data) {
    const { ret, code, msg } = response.data;
    // "学期暂未发布"等是正常业务提示（学期交替期教务未发课表），不是掉登录，绝不能触发重登
    if (typeof msg === "string" && /未发布/.test(msg)) {
      return false;
    }
    if ((ret !== undefined && ret !== 0) || (code !== undefined && code !== 200)) {
      return true;
    }
  }

  // 2. 返回的是 HTML 登录页面（如重定向到 /login）
  if (typeof response?.data === "string") {
    if (/login|password|用户名|密码/i.test(response.data)) {
      return true;
    }
    if (/^<!DOCTYPE/i.test(response.data.trim())) {
      return true;
    }
  }

  // 3. 原始响应状态码
  const status = response?.status || response?.statusCode;
  if (status && [300, 302, 303].includes(Number(status))) {
    return true;
  }

  return false;
}

/**
 * 自动重登请求包装器
 * @param {Function} requestFn - 返回 Promise<response> 的请求函数
 * @param {Object} options
 * @param {number} options.maxRetry - 最大重试次数，默认1
 * @returns {Promise<any>}
 */
export async function AutoRetry(requestFn, options = {}) {
  // 注意：原本会在 ret≠0/未登录 时自动调 auth() 静默重登。但本项目的 CAS 登录必须人工输图形验证码，
  // 无法在后台静默重登——硬重登只会发起一堆卡住/超时的请求（学期交替期课表/周次/作息全 ret≠0 时尤其明显）。
  // 故这里不再自动重登：业务错误码(ret≠0)一律原样返回，交由各调用方自行检查 response.data.ret 处理。
  const response = await requestFn();

  // 验证码/封禁页面：明确报错，提示用户去浏览器手动登录一次（这个静默重登也救不了）
  if (isCaptchaOrBan(response)) {
    throw new Error("教务系统需要手动验证，请用浏览器打开 https://jwxt.hbut.edu.cn 登录一次后再试");
  }

  return response;
}
