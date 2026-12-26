// 获取「学生成绩排名(个人)」
// 数据流：
//   1. POST admin/cjgl/xscjbbdy/printdgxscj  body: xsxh=<学号>  → 拿到 xh + sznj(所在年级)
//   2. GET  admin/cjgl/xscjbbdy/getXscjpm?xh=&sznj=&xnxq=       → 排名 HTML
//   3. 解析 HTML 得到绩点/平均分 + 各维度名次
import { hbutRequest } from "../../utils/request";
import cacheManager from "../../utils/memoryCache";
import { AutoRetry } from "./autoRetry";
import { extractRanking } from "../../utils/hbut/rankingHelper";
import userManager from "../userInfo";
import runtimeLogger from "../../utils/runtimeLogger";
import { isMockMode, mockRanking } from "./mock";

const CACHE_KEY_PREFIX = "v1_Ranking_";

const loginConfig = {
	headers: {
		"Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
		Referer: "https://jwxt.hbut.edu.cn",
		Origin: "https://jwxt.hbut.edu.cn",
	},
	withCredentials: true,
};

// 解析学生身份（xh + sznj）。教务用 学号 反查，返回自己的一条记录。
async function resolveStudent(stuId) {
	const res = await AutoRetry(
		() =>
			hbutRequest.post(
				"admin/cjgl/xscjbbdy/printdgxscj",
				{ xsxh: stuId },
				loginConfig,
			),
		{ maxRetry: 1 },
	);
	if (res.status !== 200) throw new Error("获取排名所需的学生信息失败");
	const records = res?.data?.data?.records;
	if (res?.data?.ret === 0 && Array.isArray(records) && records.length > 0) {
		return { xh: records[0].xh, sznj: records[0].sznj };
	}
	return null;
}

/**
 * 获取成绩排名
 * @param {string[]|string} semesters 学期数组（如 ["2025-2026-2"]）；空 = 总排名
 * @param {boolean} forceRefresh 是否强制刷新
 */
export async function getRanking(semesters = [], forceRefresh = false) {
	if (isMockMode()) return mockRanking();
	const xnxq = Array.isArray(semesters)
		? semesters.join(",")
		: semesters || "";
	const cacheKey = CACHE_KEY_PREFIX + (xnxq || "ALL");

	const cached = cacheManager.get(cacheKey);
	if (cached && !forceRefresh) {
		console.log("[getRanking] 从缓存获取排名");
		return cached;
	}

	const info = userManager.getUserInfoSync();
	const stuId = info?.stuId;
	if (!stuId) throw new Error("未获取到学号，请先登录");

	try {
		// 1. 解析 xh + sznj；失败则回退用 学号 + 入学年级
		let ident = await resolveStudent(stuId);
		if (!ident) {
			ident = { xh: stuId, sznj: String(info?.grade || "") };
		}

		// 2. 拉排名 HTML（xh/sznj 为数字、xnxq 只含 - 与逗号，无需额外编码）
		const url = `admin/cjgl/xscjbbdy/getXscjpm?xh=${ident.xh}&sznj=${ident.sznj}&xnxq=${xnxq}`;
		const res = await AutoRetry(() => hbutRequest.get(url, loginConfig), {
			maxRetry: 1,
		});

		if (res.status !== 200) {
			throw new Error(`网络请求失败, status=${res.status}`);
		}

		// 3. 解析
		const result = extractRanking(res.data);
		cacheManager.set(cacheKey, result);
		console.log("[getRanking] 已缓存排名");
		return result;
	} catch (error) {
		if (error.cancelled || error.sessionExpired || error.accessDenied) throw error;
		runtimeLogger.error("Ranking", "获取成绩排名失败", error);
		if (error instanceof Error) throw error;
		throw new Error(String(error));
	}
}
