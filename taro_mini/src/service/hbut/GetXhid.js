// src/service/hbut/GetXhid.js
import cacheManager from "../../utils/memoryCache";
import { hbutRequest } from "../../utils/request";
import { AutoRetry } from "./autoRetry";

const CACHE_KEY = "xhid";
let pending;

export async function getXhid() {
	// 1. 优先从缓存获取
	const cached = cacheManager.get(CACHE_KEY);
	if (cached) {
		return cached;
	}

	if (!pending) pending = fetchStudentId().finally(() => { pending = null; });
	return pending;
}

async function fetchStudentId() {
	const fetchXhid = async () => {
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
			"/admin/xsd/xyjc/getXsjbxx",
			loginConfig,
		);
		return response;
	};
	const response = await AutoRetry(fetchXhid, { maxRetry: 1 });
	const xhid = response.data?.data?.id;
	if (response.status !== 200 || response.data?.ret !== 0 || !xhid) {
		throw new Error("获取学生信息失败，请稍后重试");
	}
	cacheManager.set(CACHE_KEY, xhid);
	return xhid;
}
