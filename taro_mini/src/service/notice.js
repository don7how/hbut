// notice.js —— 后端公告
// 后端改 notice.json 即生效（无需发版）；返回 null 表示无公告。
import { backendRequest } from "../utils/request";
import runtimeLogger from "../utils/runtimeLogger";

export async function getNotice() {
	try {
		const res = await backendRequest.get("/api/notice");
		const data = res && res.data;
		if (!data) return null;
		const parsed = typeof data === "string" ? JSON.parse(data) : data;
		if (parsed && parsed.ok && parsed.notice) return parsed.notice;
		return null;
	} catch (e) {
		runtimeLogger.warn("Notice", "获取公告失败", e);
		return null;
	}
}
