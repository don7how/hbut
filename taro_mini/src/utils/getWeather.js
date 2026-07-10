// 和风天气数据源（专属 API Host + JWT）。
// 返回值保持原 Open-Meteo 的形状（current/hourly/daily 同字段名），上层无需感知数据源切换：
//   weather_code 存和风 icon code（映射表在 weatherInfo.js），weather_text 为接口原生中文描述。
import { API_BASE } from "../config/api";
import createRequest from "./request";
import { getQweatherToken } from "./qweatherAuth";
import runtimeLogger from "./runtimeLogger";

const num = (v) => {
	const n = Number(v);
	return Number.isNaN(n) ? null : n;
};

async function qwGet(path, token) {
	const res = await createRequest.get(`${API_BASE.qweather}${path}`, {
		headers: { Authorization: `Bearer ${token}` },
	});
	if (res.status !== 200 || !res.data || res.data.code !== "200") {
		throw new Error(`和风接口异常: http=${res.status} code=${res.data?.code}`);
	}
	return res.data;
}

async function fetchAll(latitude, longitude, token) {
	// 和风要求 location=经度,纬度，小数最多两位
	const loc = `${Number(longitude).toFixed(2)},${Number(latitude).toFixed(2)}`;
	const [nowData, hourlyData, dailyData] = await Promise.all([
		qwGet(`/v7/weather/now?location=${loc}&lang=zh`, token),
		qwGet(`/v7/weather/24h?location=${loc}&lang=zh`, token),
		qwGet(`/v7/weather/7d?location=${loc}&lang=zh`, token),
	]);

	const now = nowData.now || {};
	const hourly = Array.isArray(hourlyData.hourly) ? hourlyData.hourly : [];
	const daily = Array.isArray(dailyData.daily) ? dailyData.daily : [];

	return {
		current: {
			time: now.obsTime,
			temperature_2m: num(now.temp),
			relative_humidity_2m: num(now.humidity),
			weather_code: num(now.icon),
			weather_text: now.text || "",
			cloud_cover: num(now.cloud),
			wind_speed_10m: num(now.windSpeed),
			wind_direction_10m: num(now.wind360),
			precipitation: num(now.precip),
			pressure_msl: num(now.pressure),
		},
		hourly: {
			time: hourly.map((h) => h.fxTime),
			temperature_2m: hourly.map((h) => num(h.temp)),
			weather_code: hourly.map((h) => num(h.icon)),
			weather_text: hourly.map((h) => h.text || ""),
			precipitation_probability: hourly.map((h) => num(h.pop)),
		},
		daily: {
			time: daily.map((d) => d.fxDate),
			weather_code: daily.map((d) => num(d.iconDay)),
			weather_text: daily.map((d) => d.textDay || ""),
			temperature_2m_max: daily.map((d) => num(d.tempMax)),
			temperature_2m_min: daily.map((d) => num(d.tempMin)),
		},
	};
}

export default async function getWeather(latitude, longitude) {
	try {
		const token = await getQweatherToken();
		try {
			return await fetchAll(latitude, longitude, token);
		} catch (firstErr) {
			// token 失效/被拒等一律强刷凭证重试一次，再失败才对外抛错
			const fresh = await getQweatherToken(true);
			return await fetchAll(latitude, longitude, fresh);
		}
	} catch (error) {
		runtimeLogger.error("getWeather", "获取和风天气数据失败", error);
		throw new Error(`获取天气数据失败: ${error.message}`);
	}
}
