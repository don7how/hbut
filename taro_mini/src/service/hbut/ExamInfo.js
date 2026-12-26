// 获取考试信息
// https://jwxt.hbut.edu.cn/admin/xsd/kwglXsdKscx/ajaxXsksList
import { hbutRequest } from "../../utils/request";
import cacheManager from "../../utils/memoryCache";
import { AutoRetry } from "./autoRetry";
import { extractExamInfo } from "../../utils/hbut/examHelper";
import runtimeLogger from "../../utils/runtimeLogger";
import { isMockMode, mockExamInfo } from "./mock";

const CACHE_KEY = "v2_ExamInfoData_"; // 定义缓存key

export async function getExamInfo(semester, forceRefresh = false) {
	if (isMockMode()) return mockExamInfo();
	// 1. 优先从缓存获取
	console.log("传入的" + semester);
	const cached = cacheManager.get(CACHE_KEY + semester);
	if (cached && !forceRefresh) {
		console.log("[getExamInfo] 从缓存获取考试信息");
		return cached;
	}
	const fetchExamInfo = async () => {
		const loginConfig = {
			headers: {
				"Content-Type":
					"application/x-www-form-urlencoded; charset=UTF-8",
				Referer: "https://jwxt.hbut.edu.cn",
				Origin: "https://jwxt.hbut.edu.cn",
			},
			withCredentials: true,
		};
		const response = await hbutRequest.get(
			"admin/xsd/kwglXsdKscx/ajaxXsksList?xnxq=" + semester,
			loginConfig,
		);
		return response;
	};

	try {
		const response = await AutoRetry(fetchExamInfo);
		if (response.status !== 200 || response.data?.ret !== 0 || !Array.isArray(response.data.results)) {
			throw new Error(response.data?.msg || "考试信息获取失败");
		}
		const examResults = extractExamInfo(response.data);
		cacheManager.set(CACHE_KEY + semester, examResults);
		return examResults;
	} catch (error) {
		if (!error.cancelled && !error.sessionExpired && !error.accessDenied) {
			runtimeLogger.error("ExamInfo", "获取考试信息失败", error);
		}
		throw error;
	}
}
