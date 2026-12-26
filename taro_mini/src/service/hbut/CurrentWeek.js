// 获取当前周数
// 每次调用都请求网络获取最新周数，成功后更新缓存；网络失败时回退到缓存
import { hbutRequest } from "../../utils/request";
import cacheManager from "../../utils/memoryCache";
import { AutoRetry } from "./autoRetry";
import runtimeLogger from "../../utils/runtimeLogger";
import { isMockMode, mockCurrentWeek } from "./mock";

const CACHE_KEY = "CurrentWeek";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export async function getCurrentWeek() {
	if (isMockMode()) return mockCurrentWeek();
	try {
		const response = await AutoRetry(() => hbutRequest.post(
			"/admin/api/getXlzc",
			null,
			{ headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } },
		));
		const currentWeek = response.data?.data?.xlzc;
		if (response.status !== 200 || response.data?.ret !== 0 || currentWeek == null) {
			throw new Error("暂无当前周次信息");
		}
		cacheManager.set(CACHE_KEY, currentWeek, WEEK_MS);
		return currentWeek;
	} catch (error) {
		if (error.cancelled || error.sessionExpired || error.accessDenied) throw error;
		const cached = cacheManager.get(CACHE_KEY);
		if (cached != null) return cached;
		runtimeLogger.warn("CurrentWeek", "获取当前周次失败", error.message);
		throw error;
	}
}
