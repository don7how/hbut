import { getSemesterList as buildSemesterList } from "../../utils/semesterHelper";
import { getGrade } from "../userInfo";
import { hbutRequest } from "../../utils/request";
import cacheManager from "../../utils/memoryCache";
import { AutoRetry } from "./autoRetry";
import runtimeLogger from "../../utils/runtimeLogger";
import { isMockMode, mockSemesterList } from "./mock";

const CACHE_KEY = "SemesterList"; // 定义缓存key

export async function getSemesterList(forceRefresh = false) {
	if (isMockMode()) return mockSemesterList();
	// 1. 优先从缓存获取（和第一段一致）
	const cached = cacheManager.get(CACHE_KEY);
	if (cached && !forceRefresh) {
		console.log("[getSemesterList] 从缓存获取当前学期");
		return cached;
	}
	const fetchCurrentSemester = async () => {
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
			"/admin/xsd/xsdcjcx/getCurrentXnxq",
			loginConfig,
		);
		return response; // 返回完整响应对象
	};
	try {
		const response = await AutoRetry(fetchCurrentSemester, { maxRetry: 1 });

		if (response.status !== 200 || response.data?.ret !== 0) {
			throw new Error(response.data?.msg || "获取学期失败");
		}

		const CurrentSemesterData = response.data.data;
		const OriginYear = getGrade();
		if (OriginYear === "0") {
			console.log("[getSemesterList] 未获取到年级信息，请先登录");
			console.warn("获取当前学期失败：未获取到年级信息，请先登录");
		}
		const SemesterList = buildSemesterList(OriginYear, CurrentSemesterData);

		// 3. 存入缓存（永不过期，和第一段一致）
		cacheManager.set(CACHE_KEY, SemesterList);
		console.log("[getSemesterList] 已缓存当前学期");

		return SemesterList;
	} catch (error) {
		if (error.cancelled || error.sessionExpired || error.accessDenied) throw error;
		runtimeLogger.error("CurrentSemester", "获取学期列表失败", error);
		throw error;
	}
}
