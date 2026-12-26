// src/utils/userManager.js
import Taro from "@tarojs/taro";
import cacheManager from "../utils/cache";
import memoryCache from "../utils/memoryCache";
import { hbutCookies } from "../utils/request";
import { registerSessionExpiredHandler } from "../utils/sessionGuard";
import { peekRawCredentials, restoreRawCredentials } from "../utils/credentialStore";

/** 手写 Base64 解码，兼容微信小程序（没有 atob） */
function base64Decode(str) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
  let output = "";
  let i = 0;
  str = str.replace(/[^A-Za-z0-9\+\/\=]/g, "");
  while (i < str.length) {
    const a = chars.indexOf(str.charAt(i++));
    const b = chars.indexOf(str.charAt(i++));
    const c = chars.indexOf(str.charAt(i++));
    const d = chars.indexOf(str.charAt(i++));
    output += String.fromCharCode((a << 2) | (b >> 4));
    if (c !== 64) output += String.fromCharCode(((b & 15) << 4) | (c >> 2));
    if (d !== 64) output += String.fromCharCode(((c & 3) << 6) | d);
  }
  return output;
}

class UserManager {
	constructor() {
		// 用户信息字段
		this.university = "?"; // 大学
		this.realName = "帅哥"; // 真实姓名
		this.stuId = ""; // 学号
		this.password = ""; // 密码
		this.encryptedPassword = ""; // 加密后的密码（缓存复用，避免重复加密）
		this.grade = "0"; // 入学年份
		this.majority = ""; // 专业
		this.class = "?"; // 班级
		this.college = "?"; // 学院
		this.schoolId = ""; // 学校代码 (用于服务器注册)
		this.serverToken = ""; // 服务器 JWT token

		this.isLoggedIn = false; // 登录状态
		this.isMock = false; // Mock 模式（审核测试账号登录时为 true）
		this.cacheKey = "userInfo"; // 缓存 key
		this._syncCache = null; // 同步缓存
	}

	// 保存到缓存（永不过期）
	saveToCache() {
		const userData = {
			university: this.university,
			realName: this.realName,
			stuId: this.stuId,
			// password 不存入缓存，仅保留在内存中
			encryptedPassword: this.encryptedPassword,
			grade: this.grade,
			majority: this.majority,
			class: this.class,
			college: this.college,
			schoolId: this.schoolId,
			serverToken: this.serverToken,
			isLoggedIn: this.isLoggedIn,
			isMock: this.isMock,
		};
		cacheManager.set(this.cacheKey, userData, null);
	}

	// 从缓存读取
	getFromCache() {
		return cacheManager.get(this.cacheKey);
	}

	// 同步获取用户信息（优先内存，其次缓存）
	getUserInfoSync() {
		if (this._syncCache) {
			return this._syncCache;
		}
		const cached = cacheManager.get(this.cacheKey);
		if (cached && typeof cached === "object") {
			this.applyValues(cached);
			this._syncCache = this.getValues();
			return this._syncCache;
		}
		return this.getValues();
	}

	// 应用数值到实例属性
	applyValues(values) {
		this.university = values.university || "";
		this.realName = values.realName || "帅哥";
		this.stuId = values.stuId || "";
		this.password = values.password || "";
		this.encryptedPassword = values.encryptedPassword || "";
		this.grade = values.grade || 0;
		this.majority = values.majority || "";
		this.class = values.class || "";
		this.college = values.college || "";
		this.schoolId = values.schoolId || "";
		this.serverToken = values.serverToken || "";
		this.isLoggedIn = values.isLoggedIn || false;
		this.isMock = values.isMock || false;
	}

	// 获取当前所有值的副本
	getValues() {
		return {
			university: this.university,
			realName: this.realName,
			stuId: this.stuId,
			grade: this.grade,
			majority: this.majority,
			college: this.college,
			class: this.class,
			schoolId: this.schoolId,
			isLoggedIn: this.isLoggedIn,
			isMock: this.isMock,
		};
	}

	// 获取/设置服务器 token
	getServerToken() {
		return this.serverToken;
	}
	setServerToken(token) {
		this.serverToken = token;
		this.saveToCache();
		this._syncCache = this.getValues();
	}

	// 从 JWT 中解析服务器用户 ID
	getServerUserId() {
		try {
			const token = this.serverToken;
			if (!token) return 0;
			const payload = token.split(".")[1];
			const decoded = JSON.parse(base64Decode(payload));
			return decoded.userId || decoded.user_id || decoded.id || 0;
		} catch {
			return 0;
		}
	}

	// 获取/设置加密后的密码（缓存复用，避免重复加密）
	getEncryptedPassword() {
		return this.encryptedPassword;
	}
	setEncryptedPassword(encryptedPwd) {
		this.encryptedPassword = encryptedPwd;
		this.saveToCache();
		this._syncCache = this.getValues();
	}

	// 获取/设置学校代码
	getSchoolId() {
		return this.schoolId;
	}
	setSchoolId(id) {
		this.schoolId = id;
		this.saveToCache();
		this._syncCache = this.getValues();
	}

	// 修改单个字段
	setField(key, value) {
		if (this.hasOwnProperty(key)) {
			this[key] = value;
			this.saveToCache();
			this._syncCache = this.getValues();
		} else {
			console.warn(`用户信息中不存在字段: ${key}`);
		}
	}

	// 批量修改字段
	setFields(fields) {
		Object.keys(fields).forEach((key) => {
			if (this.hasOwnProperty(key)) {
				this[key] = fields[key];
			}
		});
		this.saveToCache();
		this._syncCache = this.getValues();
	}

	// 从缓存加载用户信息（应用启动时调用）
	async loadFromCache() {
		const cached = this.getFromCache();
		if (cached && cached.isLoggedIn) {
			this.applyValues(cached);
			this._syncCache = this.getValues();
			this.isLoggedIn = true;
			console.log("从缓存加载用户信息成功");
			return true;
		}
		console.log("无有效用户缓存");
		return false;
	}

	// 注销，清空所有状态
	// @param {{ forgetCredentials?: boolean }} options
	//   forgetCredentials=true 时连「记住密码」一起清除（仅用于用户主动「退出登录」）；
	//   默认 false —— 登录起手/登录失败重来时保留记住的账号密码，避免输错验证码就丢密码。
	logout(options = {}) {
		const { forgetCredentials = false, preserveCourseCache = false } = options;
        const courseSnapshots = [];
        if (preserveCourseCache) {
            try {
                for (const key of Taro.getStorageInfoSync().keys) {
                    if (key.startsWith("courseSnapshot_v1_")) courseSnapshots.push([key, Taro.getStorageSync(key)]);
                }
            } catch (_) { /* 无缓存时继续登录 */ }
        }

		this.university = "";
		this.realName = "帅哥";
		this.stuId = "";
		this.grade = 0;
		this.majority = "";
		this.college = "";
		this.schoolId = "";
		this.serverToken = "";
		this.isLoggedIn = false;
		this.isMock = false;
		this.password = "";
		this.encryptedPassword = "";
		this.class = "";
		this._syncCache = null;

		// 清除内存中的 Cookie 状态（防止注销后请求仍携带旧会话）
		hbutCookies.clear();

		// 记住密码：清空 Storage 前先备份，之后写回（除非显式要求遗忘）。
		const preservedCreds = forgetCredentials ? null : peekRawCredentials();

		// 清除持久化缓存。全部用同步清除，避免异步 clearStorage 与下面的凭据写回产生竞态。
		cacheManager.remove(this.cacheKey);
		cacheManager.clear();
		Taro.clearStorageSync();
		// 清除内存中的学业数据缓存（成绩/课表/考试等），防止切换账号时串号
		memoryCache.clear();
		for (const [key, value] of courseSnapshots) {
			try { Taro.setStorageSync(key, value); } catch (_) { /* 缓存失败不影响登录 */ }
		}

		// 把记住的账号密码写回（forgetCredentials 时 preservedCreds 为 null，不写回）
		if (preservedCreds) restoreRawCredentials(preservedCreds);
		console.log("用户已注销，所有信息已清空");
	}

	// 检查是否登录
	checkLogin() {
		return this.isLoggedIn;
	}

	// 获取当前大学
	getUniversity() {
		return this.university;
	}

	getGrade() {
		return this.grade;
	}

	// 获取学号和密码
	getAccount() {
		return { stuId: this.stuId, password: this.password };
	}
}

// 导出全局唯一实例
const userManager = new UserManager();

// 会话失效（jwxt 掉线）时的本地状态清理：清 Cookie + 置未登录并落盘，
// 使 reLaunch 到登录页后、以及下次冷启动都表现为「需重新登录」。
// 注：不清 memoryCache/账号信息，保留已缓存的成绩/课表，重新登录后体验更顺。
registerSessionExpiredHandler(() => {
	hbutCookies.clear();
	userManager.isLoggedIn = false;
	userManager.saveToCache();
});

// 初始化：从缓存加载用户信息
userManager.loadFromCache();

export default userManager;
export const getUserInfo = () => userManager.getUserInfoSync();
export const setUserField = (key, value) => userManager.setField(key, value);
export const setUserFields = (fields) => userManager.setFields(fields);
export const isLoggedIn = () => userManager.checkLogin();
export const getGrade = () => userManager.getGrade();
export const getServerToken = () => userManager.getServerToken();
export const setServerToken = (token) => userManager.setServerToken(token);
export const getSchoolId = () => userManager.getSchoolId();
