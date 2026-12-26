// 和风天气数据源（专属 API Host + JWT）。
// 实况、24 小时和 15 天预报为必需数据，其他接口失败时仅隐藏对应内容。
// 返回值保持 Open-Meteo 式的 current/hourly/daily 形状（上层零感知），weather_code 存和风 icon code。
import { API_BASE } from "../config/api";
import createRequest from "./request";
import { getQweatherToken } from "./qweatherAuth";

// 生活指数类型：穿衣/运动/感冒/紫外线/舒适度/晾晒（学生高频场景）
const INDICES_TYPES = "3,1,9,5,8,14";

// 和风预警严重度排序（多条预警时最紧要的排最前）
const SEVERITY_RANK = {
	extreme: 4,
	severe: 3,
	moderate: 2,
	minor: 1,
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
		const error = new Error(`和风接口异常: http=${res.status}`);
		error.authFailed = [401, 403].includes(res.status);
		throw error;
	}
	return res.data;
}

/** v7 系接口成功码是字符串 "200"；airquality v1 成功时无 code 字段 */
function assertV7(data, name) {
	if (data.code !== "200") {
		const error = new Error(`${name} code=${data.code}`);
		error.authFailed = ["401", "403"].includes(data.code);
		throw error;
	}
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
		qwGet(`/weatheralert/v1/current/${lat}/${lon}?lang=zh&localTime=true`, token),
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

	// 新版预警会同时返回更新、解除消息和被替代的旧预警。
	let warnings = null;
	if (warningR.status === "fulfilled" && Array.isArray(warningR.value.alerts)) {
		const list = warningR.value.alerts;
		const replaced = new Set(list.flatMap((w) => w?.messageType?.supersedes || []));
		const cleaned = list
			.filter((w) => w && w.messageType?.code !== "cancel" && !replaced.has(w.id))
			.map((w) => ({
				id: w.id,
				title: w.headline || "",
				text: w.description || "",
				typeName: w.eventType?.name || "",
				severity: w.severity || "",
				severityColor: w.color?.code || "",
				sender: w.senderName || "",
				pubTime: w.issuedTime || "",
				startTime: w.onsetTime || w.effectiveTime || "",
				endTime: w.expireTime || "",
			}))
			.sort((a, b) => (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0));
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
			if (!firstErr.authFailed) throw firstErr;
			const fresh = await getQweatherToken(true);
			return await fetchAll(latitude, longitude, fresh);
		}
	} catch (error) {
		if (error.cancelled || error.timeout || error.weatherUnavailable) throw error;
		throw new Error(`获取天气数据失败: ${error.message}`);
	}
}
