// 根据经纬度逆地理编码（和风 GeoAPI，与天气同一专属 Host / JWT）
import { API_BASE } from "../config/api";
import createRequest from "./request";
import { getQweatherToken } from "./qweatherAuth";
import runtimeLogger from "./runtimeLogger";

async function lookup(latitude, longitude, token) {
	const loc = `${Number(longitude).toFixed(2)},${Number(latitude).toFixed(2)}`;
	const res = await createRequest.get(
		`${API_BASE.qweather}/geo/v2/city/lookup?location=${loc}&lang=zh`,
		{ headers: { Authorization: `Bearer ${token}` } },
	);
	if (res.status !== 200 || res.data?.code !== "200" || !res.data?.location?.length) {
		throw new Error(`GeoAPI 异常: http=${res.status} code=${res.data?.code}`);
	}
	return res.data.location[0];
}

/**
 * @returns {Promise<{city: string, locality: string, principalSubdivision: string}>}
 */
export default async function getArea(latitude, longitude) {
	try {
		let area;
		try {
			area = await lookup(latitude, longitude, await getQweatherToken());
		} catch (firstErr) {
			area = await lookup(latitude, longitude, await getQweatherToken(true));
		}
		return {
			city: area.adm2 || "-", // 市（如 "武汉"）
			locality: area.name || "-", // 区县（如 "洪山"）
			principalSubdivision: area.adm1 || "-", // 省（如 "湖北省"）
		};
	} catch (error) {
		runtimeLogger.error("getArea", "逆地理编码失败", error.message);
		throw new Error(`获取地理位置失败: ${error.message}`);
	}
}
