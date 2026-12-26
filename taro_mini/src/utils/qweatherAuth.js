// 和风天气 JWT 凭证：向自建后端(/api/weather/jwt)获取，本地缓存复用。
// 私钥只在后端，前端拿到的是 24 小时内有效的短期 token；天气请求仍由设备直连和风。
import Taro from "@tarojs/taro";
import { backendRequest } from "./request";
import runtimeLogger from "./runtimeLogger";

const STORAGE_KEY = "qweather_jwt";
let pendingToken;

/**
 * 获取和风天气 Bearer token
 * @param {boolean} forceRefresh 强制向后端重取（token 被和风拒绝时用）
 * @returns {Promise<string>}
 */
export async function getQweatherToken(forceRefresh = false) {
	if (!forceRefresh) {
		try {
			const cached = Taro.getStorageSync(STORAGE_KEY);
			// 提前 10 分钟视为过期，避免边界请求失败
			if (cached?.token && Date.now() / 1000 < cached.exp - 600) {
				return cached.token;
			}
		} catch (e) {
			/* 读缓存失败则直接向后端取 */
		}
	}

	// 天气和逆地理编码并发启动时共同等待同一份凭证。
	if (!pendingToken) {
		pendingToken = requestToken().finally(() => { pendingToken = null; });
	}
	return pendingToken;
}

async function requestToken() {
	const res = await backendRequest.get("/api/weather/jwt");
	const data = res?.data;
	if (res?.status === 200 && data?.ok && data?.token) {
		try {
			Taro.setStorageSync(STORAGE_KEY, { token: data.token, exp: data.exp });
		} catch (e) {
			/* 缓存失败不影响本次使用 */
		}
		return data.token;
	}

	runtimeLogger.warn("QweatherAuth", "获取天气凭证失败", data?.message || res?.status);
	const error = new Error("天气服务暂不可用，请稍后重试");
	error.weatherUnavailable = true;
	throw error;
}
