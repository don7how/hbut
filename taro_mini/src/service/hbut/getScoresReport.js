// 教务首页成绩表（第二数据源）
// 学生端首页 GET admin/?loginType=1 是服务端渲染的 HTML，其中
// class="table_xfjc table_frozen11 cj" 的表格列出已出分课程
// （列：序号/学年学期/课程环节/课程性质/学分/综合成绩）。
// 新出的成绩有时先出现在这张表、晚于成绩查询接口（xsdQueryXscjList），
// 因此用它对「最新学期」做课程数比对，谁多用谁。
// 任何失败都返回 []，不影响原成绩正常展示。
import { hbutRequest } from "../../utils/request";
import cacheManager from "../../utils/memoryCache";
import { AutoRetry } from "./autoRetry";
import runtimeLogger from "../../utils/runtimeLogger";
import { extractXfjcScores } from "../../utils/hbut/scoresHelper";

const loginConfig = {
	headers: {
		"Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
		Referer: "https://jwxt.hbut.edu.cn",
		Origin: "https://jwxt.hbut.edu.cn",
	},
	withCredentials: true,
	dataType: "text", // 期望返回 HTML
};

/**
 * 获取教务首页成绩表课程列表
 * @returns {Promise<Array>} 解析后的课程数组；失败或无数据返回 []
 */
export async function getScoresReport() {
	// 教务明确拒绝访问首页成绩表时，本次登录内仅使用成绩查询接口。
	if (cacheManager.get("scoresReportDenied")) return [];
	try {
		const res = await AutoRetry(
			() => hbutRequest.get("admin/?loginType=1", loginConfig),
			{ maxRetry: 1 },
		);

		const html = typeof res.data === "string" ? res.data : "";
		// 诊断信息：定位「拿没拿到首页」「首页里有没有目标表格」
		runtimeLogger.info(
			"ScoresReport",
			`status=${res.status} type=${typeof res.data} len=${html.length}` +
				` hasXfjc=${/table_xfjc/.test(html)} hasCjTable=${/table_frozen11 cj/.test(html)}`,
		);

		if (res.status !== 200 || !html) {
			runtimeLogger.warn("ScoresReport", `首页成绩表返回异常 status=${res.status}`);
			return [];
		}

		const list = extractXfjcScores(html);
		runtimeLogger.info(
			"ScoresReport",
			`解析到 ${list.length} 门课程`,
		);
		return list;
	} catch (error) {
		if (error.cancelled || error.sessionExpired) throw error;
		if (error.accessDenied) {
			cacheManager.set("scoresReportDenied", true);
			runtimeLogger.warn("ScoresReport", "教务首页拒绝访问，使用成绩查询接口");
			return [];
		}
		// 失败不影响原成绩展示
		runtimeLogger.error("ScoresReport", "获取首页成绩表失败", error);
		return [];
	}
}
