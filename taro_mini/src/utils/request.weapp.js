// utils/request.weapp.js
import Taro from '@tarojs/taro'
import { API_BASE, CLOUD } from '../config/api'
import CookiesManager from './cookies'
import runtimeLogger from './runtimeLogger'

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
 */
async function requestCore(url, method, data, headers, baseURL, cookieManager, redirectCount = 0) {
  const fullUrl = resolveUrl(baseURL, url)

  // 自动携带已保存的 Cookie
  const cookieString = cookieManager.toString()
  if (cookieString) {
    headers['Cookie'] = cookieString
  }


  // 处理 form-urlencoded 数据
  let requestData = data
  const contentType = headers['Content-Type'] || ''
  if (contentType.indexOf('application/x-www-form-urlencoded') !== -1 && data && typeof data !== 'string') {
    if (typeof data.toString === 'function' && data.toString !== Object.prototype.toString) {
      requestData = data.toString()
    } else if (typeof data === 'object') {
      requestData = Object.entries(data)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&')
    }
  }

  const res = await Taro.request({
    url: fullUrl,
    method,
    data: requestData,
    header: headers,
    redirect: 'manual',
  })

  // 保存 Set-Cookie
  const setCookieHeader = res.header['Set-Cookie'] || res.header['set-cookie']
  if (setCookieHeader) {
    const cookieHeaders = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader]
    cookieHeaders.forEach(header => {
      cookieManager.parseAndMerge(header)
    })
  }

  // 手动处理重定向（仅 GET 请求跟随，POST 的 302 返回给调用方处理）
  if (res.statusCode >= 300 && res.statusCode < 400 && res.statusCode !== 304 && method === 'GET') {
    const location = res.header.Location || res.header.location
    if (location && redirectCount < 10) {
      const redirectUrl = resolveUrl(fullUrl, location)
      return requestCore(redirectUrl, 'GET', null, {}, baseURL, cookieManager, redirectCount + 1)
    } else if (redirectCount >= 10) {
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
 */
function createRequest(baseURL, cookieManager) {

  const instance = {
    baseURL,
    async request(config) {
      const { url, method = 'GET', data, headers = {} } = config
      try {
        return await requestCore(url, method, data, headers, baseURL, cookieManager)
      } catch (error) {
        runtimeLogger.error('Request', `${method} ${url} 失败`, error)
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
    const res = await Taro.cloud.callContainer({
      config: { env },
      path: url.startsWith('/') ? url : `/${url}`,
      method,
      header: { 'X-WX-SERVICE': service, 'content-type': 'application/json', ...headers },
      data,
    })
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
export const opendiffCookies = new CookiesManager('opendiff')
export const giteeCookies = new CookiesManager('gitee')
export const backendCookies = new CookiesManager('backend')
const defaultCookies = new CookiesManager('')

// 为 hbut 后端创建实例，使用 'hbut' 前缀
export const hbutRequest = createRequest(API_BASE.hbut, hbutCookies)
// CAS 认证服务器实例：刻意复用 hbutCookies —— 这样跟随 ticket 跳回 jwxt 时，
// jwxt 下发的会话 Cookie 会落进同一个罐子，后续 hbutRequest 直接就是登录态。
export const authRequest = createRequest(API_BASE.auth, hbutCookies)
// 我们自己的 CAS 登录中转后端（weapp 走这里绕过微信UA限制）
// 填了云托管 env → 走 callContainer（免备案）；否则走 http(本地 localhost 调试)。
export const backendRequest = (CLOUD && CLOUD.env)
  ? createCloudContainerRequest(CLOUD.env, CLOUD.service)
  : createRequest(API_BASE.backend, backendCookies)
export const opendiffRequest = createRequest(API_BASE.opendiff, opendiffCookies)
export const giteeRequest = createRequest(API_BASE.gitee, giteeCookies)
export default createRequest('', defaultCookies)
