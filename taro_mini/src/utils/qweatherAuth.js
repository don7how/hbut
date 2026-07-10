// 和风天气 JWT 凭证：向自建后端(/api/weather/jwt)获取，本地缓存复用。
// 私钥只在后端，前端拿到的是 24 小时内有效的短期 token；天气请求仍由设备直连和风。
import Taro from "@tarojs/taro";
import { backendRequest } from "./request";
import runtimeLogger from "./runtimeLogger";

const STORAGE_KEY = "qweather_jwt";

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

	runtimeLogger.error("QweatherAuth", "获取天气凭证失败", data?.message || res?.status);
	throw new Error("获取天气凭证失败");
}
