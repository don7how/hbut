// 根据经纬度逆地理编码（和风 GeoAPI，与天气同一专属 Host / JWT）
import { API_BASE } from "../config/api";
import createRequest from "./request";
import { getQweatherToken } from "./qweatherAuth";

async function lookup(latitude, longitude, token) {
	const loc = `${Number(longitude).toFixed(2)},${Number(latitude).toFixed(2)}`;
	const res = await createRequest.get(
		`${API_BASE.qweather}/geo/v2/city/lookup?location=${loc}&lang=zh`,
		{ headers: { Authorization: `Bearer ${token}` } },
	);
	if (res.status !== 200 || res.data?.code !== "200" || !res.data?.location?.length) {
		const error = new Error(`GeoAPI 异常: http=${res.status} code=${res.data?.code}`);
		error.authFailed = [401, 403].includes(res.status) || ["401", "403"].includes(res.data?.code);
		throw error;
	}
	return res.data.location[0];
}

/**
 * @returns {Promise<{city: string, locality: string, principalSubdivision: string}>}
 */
export default async function getArea(latitude, longitude) {
	let area;
	try {
		area = await lookup(latitude, longitude, await getQweatherToken());
	} catch (firstErr) {
		if (!firstErr.authFailed) throw firstErr;
		area = await lookup(latitude, longitude, await getQweatherToken(true));
	}
	return {
		city: area.adm2 || "-",
		locality: area.name || "-",
		principalSubdivision: area.adm1 || "-",
	};
}
