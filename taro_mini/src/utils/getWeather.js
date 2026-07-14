// 和风天气数据源（专属 API Host + JWT）。
// 一次刷新并行 6 个接口：实况 / 24小时 / 7天（主体，失败即抛错）+ 分钟级降水 / 生活指数 / 空气质量（辅助，失败置 null 静默降级）。
// 返回值保持 Open-Meteo 式的 current/hourly/daily 形状（上层零感知），weather_code 存和风 icon code。
import { API_BASE } from "../config/api";
import createRequest from "./request";
import { getQweatherToken } from "./qweatherAuth";
import runtimeLogger from "./runtimeLogger";

// 生活指数类型：穿衣/运动/感冒/紫外线/舒适度/晾晒（学生高频场景）
const INDICES_TYPES = "3,1,9,5,8,14";

// 和风预警严重度排序（多条预警时最紧要的排最前）
const SEVERITY_RANK = {
	Extreme: 5,
	Severe: 4,
	Moderate: 3,
	Minor: 2,
	Standard: 1,
	Unknown: 0,
	None: 0,
};

const num = (v) => {
	const n = Number(v);
	return Number.isNaN(n) ? null : n;
};

async function qwGet(path, token) {
	const res = await createRequest.get(`${API_BASE.qweather}${path}`, {
		headers: { Authorization: `Bearer ${token}` },
	});
	if (res.status !== 200 || !res.data) {
		throw new Error(`和风接口异常: http=${res.status}`);
	}
	return res.data;
}

/** v7 系接口成功码是字符串 "200"；airquality v1 成功时无 code 字段 */
function assertV7(data, name) {
	if (data.code !== "200") throw new Error(`${name} code=${data.code}`);
	return data;
}

async function fetchAll(latitude, longitude, token) {
	// 和风 v7 要求 location=经度,纬度，小数最多两位；airquality v1 路径为 /{纬度}/{经度}
	const lat = Number(latitude).toFixed(2);
	const lon = Number(longitude).toFixed(2);
	const loc = `${lon},${lat}`;

	const [nowR, hourlyR, dailyR, minutelyR, indicesR, airR, warningR] = await Promise.allSettled([
		qwGet(`/v7/weather/now?location=${loc}&lang=zh`, token),
		qwGet(`/v7/weather/24h?location=${loc}&lang=zh`, token),
		qwGet(`/v7/weather/15d?location=${loc}&lang=zh`, token),
		qwGet(`/v7/minutely/5m?location=${loc}&lang=zh`, token),
		qwGet(`/v7/indices/1d?type=${INDICES_TYPES}&location=${loc}&lang=zh`, token),
		qwGet(`/airquality/v1/current/${lat}/${lon}?lang=zh`, token),
		qwGet(`/v7/warning/now?location=${loc}&lang=zh`, token),
	]);

	// 主体三项必须成功
	if (nowR.status !== "fulfilled") throw nowR.reason;
	if (hourlyR.status !== "fulfilled") throw hourlyR.reason;
	if (dailyR.status !== "fulfilled") throw dailyR.reason;
	const now = assertV7(nowR.value, "now").now || {};
	const hourly = assertV7(hourlyR.value, "24h").hourly || [];
	const daily = assertV7(dailyR.value, "15d").daily || [];

	// 辅助数据：失败置 null
	let minutely = null;
	if (minutelyR.status === "fulfilled" && minutelyR.value.code === "200") {
		const list = minutelyR.value.minutely || [];
		minutely = {
			summary: minutelyR.value.summary || "",
			hasRain: list.some((m) => Number(m.precip) > 0),
			// 未来 2 小时每 5 分钟降水量(mm)与类型（rain/snow），降水柱状图用
			bars: list.map((m) => ({ precip: Number(m.precip) || 0, type: m.type || "rain" })),
		};
	}

	let indices = null;
	if (indicesR.status === "fulfilled" && indicesR.value.code === "200") {
		indices = (indicesR.value.daily || []).map((d) => ({
			type: d.type,
			name: d.name,
			level: d.level,
			category: d.category,
			text: d.text,
		}));
	}

	let air = null;
	if (airR.status === "fulfilled" && Array.isArray(airR.value.indexes)) {
		// 取中国标准 AQI（cn-mee），无则取第一个
		const idx =
			airR.value.indexes.find((i) => i.code === "cn-mee") || airR.value.indexes[0];
		if (idx) {
			const c = idx.color || {};
			air = {
				aqi: idx.aqi ?? null,
				aqiDisplay: idx.aqiDisplay || String(idx.aqi ?? "--"),
				level: idx.level ?? null,
				category: idx.category || "",
				color:
					c.red != null ? `rgb(${c.red}, ${c.green}, ${c.blue})` : null,
				primary: idx.primaryPollutant?.name || null,
				effect: idx.health?.effect || "",
				advice: idx.health?.advice?.generalPopulation || "",
			};
		}
	}

	// 天气灾害预警：正式生效(active/update)的才展示，已解除(cancel)的丢弃；
	// 按严重度降序，最紧要的排最前。severityColor 是国标预警色(Blue/Yellow/Orange/Red…)。
	let warnings = null;
	if (warningR.status === "fulfilled" && warningR.value.code === "200") {
		const list = Array.isArray(warningR.value.warning) ? warningR.value.warning : [];
		const cleaned = list
			.filter((w) => w && String(w.status || "").toLowerCase() !== "cancel")
			.map((w) => ({
				id: w.id,
				title: w.title || "",
				text: w.text || "",
				typeName: w.typeName || "",
				severity: w.severity || "",
				severityColor: w.severityColor || "",
				sender: w.sender || "",
				pubTime: w.pubTime || "",
				startTime: w.startTime || "",
				endTime: w.endTime || "",
			}))
			.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
		if (cleaned.length) warnings = cleaned;
	}

	return {
		current: {
			time: now.obsTime,
			temperature_2m: num(now.temp),
			feels_like: num(now.feelsLike),
			relative_humidity_2m: num(now.humidity),
			weather_code: num(now.icon),
			weather_text: now.text || "",
			cloud_cover: num(now.cloud),
			wind_speed_10m: num(now.windSpeed),
			wind_direction_10m: num(now.wind360),
			wind_dir_text: now.windDir || "",
			wind_scale: now.windScale || "",
			precipitation: num(now.precip),
			pressure_msl: num(now.pressure),
			visibility: num(now.vis),
			dew_point: num(now.dew),
		},
		hourly: {
			time: hourly.map((h) => h.fxTime),
			temperature_2m: hourly.map((h) => num(h.temp)),
			weather_code: hourly.map((h) => num(h.icon)),
			weather_text: hourly.map((h) => h.text || ""),
			precipitation_probability: hourly.map((h) => num(h.pop)),
			wind_scale: hourly.map((h) => h.windScale || ""),
		},
		daily: {
			time: daily.map((d) => d.fxDate),
			weather_code: daily.map((d) => num(d.iconDay)),
			weather_text: daily.map((d) => d.textDay || ""),
			temperature_2m_max: daily.map((d) => num(d.tempMax)),
			temperature_2m_min: daily.map((d) => num(d.tempMin)),
			sunrise: daily.map((d) => d.sunrise || ""),
			sunset: daily.map((d) => d.sunset || ""),
			uv_index: daily.map((d) => num(d.uvIndex)),
			wind_scale_day: daily.map((d) => d.windScaleDay || ""),
			wind_dir_day: daily.map((d) => d.windDirDay || ""),
		},
		minutely,
		indices,
		air,
		warnings,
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
