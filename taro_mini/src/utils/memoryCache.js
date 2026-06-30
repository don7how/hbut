// 纯内存缓存（不落盘）
//
// 与 utils/cache.js 接口完全一致，可直接替换 import。区别只有一点：
// 数据只存在当前运行的内存里（一个 Map），关闭/重启小程序即清空，绝不写入 Taro.Storage。
//
// 为什么要它：本项目是“帮同学查成绩”的工具，用户明确要求成绩等数据【不落本地】。
// 原基座把成绩/课表全部永久写进本地存储且永不过期，导致：
//   1) 别人的成绩留在了设备磁盘上（违背“不落本地”）；
//   2) 第一次抓到后永远读旧缓存，数据再也不刷新。
// 换成内存缓存后：重启即新；配合页面“进入即刷新”和退出登录时 clear()，彻底解决上面两点。
//
// 登录/学号等需要跨重启保留的信息仍走 utils/cache.js（持久化），互不影响。

class MemoryCache {
  constructor(prefix = '') {
    this.prefix = prefix
    this.store = new Map()
  }

  getKey(key) {
    return `${this.prefix}${key}`
  }

  // 设置缓存。expireTime 为毫秒级有效期；不传则在本次运行内长期有效（重启即清）。
  set(key, value, expireTime = null) {
    try {
      this.store.set(this.getKey(key), {
        data: value,
        timestamp: Date.now(),
        expireTime,
      })
      return true
    } catch (error) {
      console.error('设置内存缓存失败:', error)
      return false
    }
  }

  get(key) {
    try {
      const cacheData = this.store.get(this.getKey(key))
      if (!cacheData) return null

      if (cacheData.expireTime) {
        if (Date.now() - cacheData.timestamp > cacheData.expireTime) {
          this.remove(key)
          return null
        }
      }
      return cacheData.data
    } catch (error) {
      console.error('获取内存缓存失败:', error)
      return null
    }
  }

  // 异步变体（保持与 cache.js 同名 API，便于互换）
  async setAsync(key, value, expireTime = null) {
    return this.set(key, value, expireTime)
  }

  async getAsync(key) {
    return this.get(key)
  }

  remove(key) {
    try {
      this.store.delete(this.getKey(key))
      return true
    } catch (error) {
      console.error('删除内存缓存失败:', error)
      return false
    }
  }

  async removeAsync(key) {
    return this.remove(key)
  }

  // 清空全部内存缓存（退出登录/切换账号时调用，防止串号）
  clear() {
    try {
      this.store.clear()
      return true
    } catch (error) {
      console.error('清空内存缓存失败:', error)
      return false
    }
  }
}

export default new MemoryCache()
