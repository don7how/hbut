// utils/request.weapp.js
import Taro from '@tarojs/taro'
import { runTask, currentPage, REQUEST_TIMEOUT } from './requestControl'
import { API_BASE, CLOUD } from '../config/api'
import CookiesManager from './cookies'
import runtimeLogger from './runtimeLogger'
import { notifySessionExpired, SessionExpiredError } from './sessionGuard'

// 被 302 弹向这些地址 = jwxt 会话已失效（统一身份认证登录页）
const CAS_LOGIN_RE = /authserver|auth\.hbut\.edu\.cn/i

/**
 * 拼接完整 URL
 */
function resolveUrl(base, relative) {
  if (relative.startsWith('http')) return relative
  const baseClean = base.replace(/\/$/, '')
  const relClean = relative.replace(/^\//, '')
  return `${baseClean}/${relClean}`
}

/**
 * 核心请求函数（带手动重定向和 Cookie 自动管理）
 * @param {CookiesManager} cookieManager Cookie管理器实例
 * @param {{ guardSession?: boolean }} options guardSession=true 时，被弹回 CAS 登录页/跳转死循环会判定为掉线
 */
async function requestCore(url, method, data, headers, baseURL, cookieManager, options = {}, redirectCount = 0) {
  const fullUrl = resolveUrl(baseURL, url)

  // 每次请求使用独立的请求头，避免把上一轮的 Cookie 写回共享配置。
  headers = { ...headers }
  const cookieString = cookieManager.toString()
  if (cookieString) {
    headers['Cookie'] = cookieString
  }


  // 处理 form-urlencoded 数据
  let requestData = data
  const contentType = headers['Content-Type'] || ''
  if (contentType.indexOf('application/x-www-form-urlencoded') !== -1 && data && typeof data !== 'string') {
    if (typeof URLSearchParams !== 'undefined' && data instanceof URLSearchParams) {
      requestData = data.toString()
    } else if (typeof data === 'object') {
      requestData = Object.entries(data)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&')
    }
  }

  const res = await runTask(() => Taro.request({
    timeout: REQUEST_TIMEOUT,
    url: fullUrl,
    method,
    data: requestData,
    header: headers,
    redirect: 'manual',
  }))

  // 部分教务接口拒绝访问时，其他接口仍可用，保留原有会话。
  if (options.guardSession && typeof res.data === 'string' && res.data.trim() === 'Student Access Denied') {
    const error = new Error('学校教务系统拒绝访问此功能')
    error.accessDenied = true
    throw error
  }

  // 保存 Set-Cookie
  const setCookieHeader = res.header['Set-Cookie'] || res.header['set-cookie']
  if (setCookieHeader) {
    const cookieHeaders = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader]
    cookieHeaders.forEach(header => {
      cookieManager.parseAndMerge(header)
    })
  }

  // 手动处理重定向（仅 GET 请求跟随，POST 的 302 返回给调用方处理）
  const isRedirect = res.statusCode >= 300 && res.statusCode < 400 && res.statusCode !== 304
  const location = isRedirect ? (res.header.Location || res.header.location) : ''

  // 守卫实例(hbut/auth)：被 302 弹到统一身份认证登录页 = jwxt 会话已失效。
  // 立即停手——既不空跳 10 次，也阻止各页面继续打注定失败的请求，直接跳回登录页。
  if (options.guardSession && location && CAS_LOGIN_RE.test(location)) {
    cookieManager.clear()
    // 课表页保留本地旧表，由页面提示重新登录；其他页面仍统一跳登录。
    if (currentPage()?.route !== 'pages/course/index') notifySessionExpired()
    throw new SessionExpiredError()
  }

  if (isRedirect && method === 'GET') {
    if (location && redirectCount < 10) {
      const redirectUrl = resolveUrl(fullUrl, location)
      return requestCore(redirectUrl, 'GET', null, {}, baseURL, cookieManager, options, redirectCount + 1)
    } else if (redirectCount >= 10) {
      // 兜底：非典型的跳转死循环也当作会话问题处理，避免无意义地反复重试。
      if (options.guardSession) {
        cookieManager.clear()
        // 课表页保留本地旧表，由页面提示重新登录；其他页面仍统一跳登录。
        if (currentPage()?.route !== 'pages/course/index') notifySessionExpired()
        throw new SessionExpiredError('重定向次数过多')
      }
      throw new Error('重定向次数过多')
    }
  }

  return {
    data: res.data,
    status: res.statusCode,
    statusText: res.errMsg,
    headers: res.header,
    config: { url, method, data, headers, baseURL },
  }
}

/**
 * 创建请求实例
 * @param {string} baseURL 基础URL
 * @param {CookiesManager} cookieManager Cookie管理器实例
 * @param {{ guardSession?: boolean }} options guardSession=true 时启用会话失效自动跳登录页
 */
function createRequest(baseURL, cookieManager, options = {}) {

  const instance = {
    baseURL,
    async request(config) {
      const { url, method = 'GET', data, headers = {} } = config
      try {
        return await requestCore(url, method, data, headers, baseURL, cookieManager, options)
      } catch (error) {
        // 掉线错误已由 sessionGuard 统一提示 + 跳转，这里不再重复刷屏，仅记一条精简日志。
        if (error?.cancelled || error?.accessDenied) throw error
        if (error && error.sessionExpired) {
          runtimeLogger.warn('Request', `${method} ${url} 会话已失效，跳转登录`)
        } else {
          runtimeLogger.error('Request', `${method} ${url} 失败`, error)
        }
        throw error
      }
    },
    get(url, config = {}) {
      return this.request({ ...config, url, method: 'GET' })
    },
    post(url, data, config = {}) {
      return this.request({ ...config, url, method: 'POST', data })
    },
    put(url, data, config = {}) {
      return this.request({ ...config, url, method: 'PUT', data })
    },
    delete(url, config = {}) {
      return this.request({ ...config, url, method: 'DELETE' })
    },
  }
  return instance
}

/**
 * 微信云托管请求实例：通过 wx.cloud.callContainer 调用容器。
 * 走微信内部通道，免备案、免配置 request 合法域名。接口形状与 createRequest 对齐，
 * 这样上层 backendRequest.get/post 调用完全不用改。
 */
function createCloudContainerRequest(env, service) {
  async function call(url, method, data, headers = {}) {
    const res = await runTask(() => Taro.cloud.callContainer({
      config: { env },
      path: url.startsWith('/') ? url : `/${url}`,
      method,
      header: { 'X-WX-SERVICE': service, 'content-type': 'application/json', ...headers },
      data,
    }))
    return {
      data: res.data,
      status: res.statusCode,
      statusText: res.errMsg,
      headers: res.header,
      config: { url, method, data, headers },
    }
  }
  return {
    request(config) {
      const { url, method = 'GET', data, headers = {} } = config
      return call(url, method, data, headers)
    },
    get(url, config = {}) { return call(url, 'GET', undefined, config.headers) },
    post(url, data, config = {}) { return call(url, 'POST', data, config.headers) },
    put(url, data, config = {}) { return call(url, 'PUT', data, config.headers) },
    delete(url, config = {}) { return call(url, 'DELETE', undefined, config.headers) },
  }
}

// 为不同后端创建独立的 Cookie 管理器实例（模块级，可供外部清除）
export const hbutCookies = new CookiesManager('hbut')
export const backendCookies = new CookiesManager('backend')
const defaultCookies = new CookiesManager('')

// 为 hbut 后端创建实例，使用 'hbut' 前缀。guardSession：查询被弹回登录页 = 掉线 → 自动跳登录。
export const hbutRequest = createRequest(API_BASE.hbut, hbutCookies, { guardSession: true })
// 我们自己的 CAS 登录中转后端（绕过微信UA限制）
// 填了云托管 env 则走 callContainer；否则直连 API_BASE.backend。
export const backendRequest = (CLOUD && CLOUD.env)
  ? createCloudContainerRequest(CLOUD.env, CLOUD.service)
  : createRequest(API_BASE.backend, backendCookies)
export default createRequest('', defaultCookies)
