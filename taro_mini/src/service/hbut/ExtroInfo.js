//https://jwxt.hbut.edu.cn/admin/api/getZclistByXnxq
// 获取实践信息
import { hbutRequest } from "../../utils/request";
import cacheManager from "../../utils/memoryCache";
import { AutoRetry } from "./autoRetry";
import { extractPracticeInfo } from "../../utils/hbut/extroInfoHelper";
import { getXhid } from "./GetXhid";
import runtimeLogger from "../../utils/runtimeLogger";
import { isMockMode, mockExtroInfo } from "./mock";

const CACHE_KEY = "v2_ExtroInfoData_"; // 定义缓存key

export async function getExtroInfo(semester, forceRefresh = false) {
	if (isMockMode()) return mockExtroInfo();
    if (!forceRefresh) {
        const cached = cacheManager.get(CACHE_KEY + semester);
        if (cached) return cached;
    }
	const fetchExtroInfo = async () => {
		const loginConfig = {
			headers: {
				"Content-Type":
					"application/x-www-form-urlencoded; charset=UTF-8",
				Referer: "https://jwxt.hbut.edu.cn",
				Origin: "https://jwxt.hbut.edu.cn",
			},
			withCredentials: true,
		};
		const xhid = await getXhid();
		const params = new URLSearchParams();

		params.append("xnxq", semester);
		params.append("userId", xhid);

		const response = await hbutRequest.post(
			"admin/api/getZclistByXnxq",
			params,
			loginConfig,
		);
		return response;
	};

	try {
		const response = await AutoRetry(fetchExtroInfo, { maxRetry: 1 });
		if (response.status !== 200 || response.data?.ret !== 0 || !response.data.data) {
			throw new Error(response.data?.msg || "备注数据获取失败");
		}
		const practice = extractPracticeInfo(response.data.data.bpkkc);
		cacheManager.set(CACHE_KEY + semester, practice);
		return practice;
	} catch (error) {
		if (!error.cancelled && !error.sessionExpired && !error.accessDenied) {
			runtimeLogger.warn("ExtroInfo", "获取实践信息失败", error.message);
		}
		throw error;
	}
}
