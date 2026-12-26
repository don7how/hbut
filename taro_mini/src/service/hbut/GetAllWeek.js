// 获取排课周次（所有周次信息）
import { hbutRequest } from "../../utils/request";
import cacheManager from "../../utils/memoryCache";
import { extractZc } from "../../utils/hbut/weekHelper";
import { AutoRetry } from "./autoRetry";
import { isMockMode, mockAllWeek } from "./mock";

const pending = new Map();

// 同一学期的周次和节次由同一份教务响应提供。
export function getSemesterCalendar(semester, forceRefresh = false) {
	const key = "calendar_" + semester;
	const cached = cacheManager.get(key);
	if (!forceRefresh && cached) return Promise.resolve(cached);
	if (pending.has(key)) return pending.get(key);

	const request = AutoRetry(() => hbutRequest.get(
		`/admin/api/getZclistByXnxq?xnxq=${encodeURIComponent(semester)}&role=&userId=&xqid=1`,
		{ headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } },
	)).then((response) => {
		if (response.status !== 200 || response.data?.ret !== 0) {
			throw new Error(response.data?.msg || "获取教学日历失败");
		}
		const data = response.data;
		if (data.data?.zclist?.length && data.data?.jcsjszList?.length) {
			cacheManager.set(key, data);
		}
		return data;
	}).finally(() => pending.delete(key));
	pending.set(key, request);
	return request;
}

export async function getAllWeek(semester, forceRefresh = false) {
	if (isMockMode()) return mockAllWeek();
	const weeks = extractZc(await getSemesterCalendar(semester, forceRefresh));
	if (!weeks.length) throw new Error("本学期暂无周次信息");
	return weeks;
}
