import cacheManager from "../utils/cache";
import getLocation from "../utils/getLocation";
import getArea from "../utils/getArea";
import getWeather from "../utils/getWeather";
import runtimeLogger from "../utils/runtimeLogger";

// GCJ-02 校园坐标，来源：https://ditu.amap.com/place/B001B16FKI
export const DEFAULT_LOCATION = {
  latitude: 30.478627, longitude: 114.308911,
  province: "湖北省", city: "武汉市", locality: "湖北工业大学",
};

// 和风天气 icon code → [中文描述(兜底), Material Design Icon]
// 描述优先用接口返回的 weather_text，此表主要负责图标；未收录的 code 走百位段兜底。
const QW_CODE_MAP = {
	100: ["晴", "weather-sunny"],
	101: ["多云", "weather-partly-cloudy"],
	102: ["少云", "weather-partly-cloudy"],
	103: ["晴间多云", "weather-partly-cloudy"],
	104: ["阴", "weather-cloudy"],
	150: ["晴", "weather-night"],
	151: ["多云", "weather-night-partly-cloudy"],
	152: ["少云", "weather-night-partly-cloudy"],
	153: ["晴间多云", "weather-night-partly-cloudy"],
	300: ["阵雨", "weather-rainy"],
	301: ["强阵雨", "weather-pouring"],
	302: ["雷阵雨", "weather-lightning-rainy"],
	303: ["强雷阵雨", "weather-lightning-rainy"],
	304: ["雷阵雨伴冰雹", "weather-hail"],
	305: ["小雨", "weather-rainy"],
	306: ["中雨", "weather-rainy"],
	307: ["大雨", "weather-pouring"],
	308: ["极端降雨", "weather-pouring"],
	309: ["毛毛雨", "weather-rainy"],
	310: ["暴雨", "weather-pouring"],
	311: ["大暴雨", "weather-pouring"],
	312: ["特大暴雨", "weather-pouring"],
	313: ["冻雨", "weather-snowy-rainy"],
	314: ["小到中雨", "weather-rainy"],
	315: ["中到大雨", "weather-pouring"],
	316: ["大到暴雨", "weather-pouring"],
	317: ["暴雨到大暴雨", "weather-pouring"],
	318: ["大暴雨到特大暴雨", "weather-pouring"],
	350: ["阵雨", "weather-rainy"],
	351: ["强阵雨", "weather-pouring"],
	399: ["雨", "weather-rainy"],
	400: ["小雪", "weather-snowy"],
	401: ["中雪", "weather-snowy"],
	402: ["大雪", "weather-snowy-heavy"],
	403: ["暴雪", "weather-snowy-heavy"],
	404: ["雨夹雪", "weather-snowy-rainy"],
	405: ["雨雪天气", "weather-snowy-rainy"],
	406: ["阵雨夹雪", "weather-snowy-rainy"],
	407: ["阵雪", "weather-snowy"],
	408: ["小到中雪", "weather-snowy"],
	409: ["中到大雪", "weather-snowy-heavy"],
	410: ["大到暴雪", "weather-snowy-heavy"],
	456: ["阵雨夹雪", "weather-snowy-rainy"],
	457: ["阵雪", "weather-snowy"],
	499: ["雪", "weather-snowy"],
	500: ["薄雾", "weather-fog"],
	501: ["雾", "weather-fog"],
	502: ["霾", "weather-hazy"],
	503: ["扬沙", "weather-windy"],
	504: ["浮尘", "weather-windy"],
	507: ["沙尘暴", "weather-windy"],
	508: ["强沙尘暴", "weather-windy"],
	509: ["浓雾", "weather-fog"],
	510: ["强浓雾", "weather-fog"],
	511: ["中度霾", "weather-hazy"],
	512: ["重度霾", "weather-hazy"],
	513: ["严重霾", "weather-hazy"],
	514: ["大雾", "weather-fog"],
	515: ["特强浓雾", "weather-fog"],
	900: ["热", "weather-sunny-alert"],
	901: ["冷", "weather-snowy-heavy"],
	999: ["未知", "weather-cloudy-alert"],
};

// 未收录 code 按百位段兜底
function qwFallback(code) {
	const seg = Math.floor(Number(code) / 100);
	if (seg === 1) return ["多云", "weather-partly-cloudy"];
	if (seg === 3) return ["雨", "weather-rainy"];
	if (seg === 4) return ["雪", "weather-snowy"];
	if (seg === 5) return ["雾", "weather-fog"];
	return ["未知", "weather-cloudy-alert"];
}

class WeatherManager {
	constructor() {
		this.latitude = null;
		this.longitude = null;
		this.city = "-";
		this.locality = "-";
		this.province = "-";
		this.weatherData = null;
		this.fetchTime = null;
		this.cacheKey = "weatherInfo";
		// 被动场景（首页 chip）的缓存有效期；进天气页/下拉刷新始终强制实时拉取
		this.CACHE_TTL = 60 * 60 * 1000; // 60 minutes
	}

	// 持久化到缓存
	saveToCache() {
		const data = {
			latitude: this.latitude,
			longitude: this.longitude,
			city: this.city,
			locality: this.locality,
			province: this.province,
			weatherData: this.weatherData,
			fetchTime: this.fetchTime,
		};
		cacheManager.set(this.cacheKey, data);
	}

	// 从缓存加载
	loadFromCache() {
		const cached = cacheManager.get(this.cacheKey);
		if (cached) {
			this.latitude = cached.latitude ?? null;
			this.longitude = cached.longitude ?? null;
			this.city = cached.city || "-";
			this.locality = cached.locality || "-";
			this.province = cached.province || "-";
			this.weatherData = cached.weatherData ?? null;
			this.fetchTime = cached.fetchTime ?? null;
			return true;
		}
		return false;
	}

	// 缓存是否在有效期内
	isCacheValid() {
		if (!this.fetchTime) return false;
		return Date.now() - this.fetchTime < this.CACHE_TTL;
	}

	// 根据和风 icon code 获取天气描述
	static getWeatherDescription(code) {
		return (QW_CODE_MAP[code] || qwFallback(code))[0];
	}

	// 根据和风 icon code 获取天气图标
	static getWeatherIcon(code) {
		return (QW_CODE_MAP[code] || qwFallback(code))[1];
	}

	// 根据和风 icon code 获取完整天气信息（描述 + 图标）
	static getWeatherInfo(code) {
		const entry = QW_CODE_MAP[code] || qwFallback(code);
		return { description: entry[0], icon: entry[1] };
	}

	// 获取当前所有值
	getValues() {
		return {
			latitude: this.latitude,
			longitude: this.longitude,
			city: this.city,
			locality: this.locality,
			province: this.province,
			weatherData: this.weatherData,
			fetchTime: this.fetchTime,
		};
	}

	/**
	 * 初始化 / 刷新天气数据
	 * @param {boolean} forceRefresh 是否强制刷新（忽略缓存）
	 * @returns {Promise<Object>} 天气数据
	 */
	async init(forceRefresh = false) {
		// 非强制刷新时，先尝试从缓存加载
		if (!forceRefresh) {
			this.loadFromCache();
			if (this.isCacheValid()) {
				console.log("[WeatherManager] 缓存有效，跳过请求");
				return this.getValues();
			}
		}

		const previous = this.getValues();
		try {
			// Step 1: 获取定位
			console.log("[WeatherManager] 获取定位...");
			let location;
            let useDefaultLocation = false;
            try {
                location = await getLocation();
            } catch (error) {
                if (error.cancelled) throw error;
                location = DEFAULT_LOCATION;
                useDefaultLocation = true;
            }
            this.province = location.province || "-";
            this.city = location.city || "-";
            this.locality = location.locality || "-";
			this.latitude = location.latitude;
			this.longitude = location.longitude;
			console.log("[WeatherManager] 定位成功");

			// Step 2: 并行获取位置信息和天气
			console.log("[WeatherManager] 获取位置信息和天气...");
			const [areaResult, weatherResult] = await Promise.allSettled([
				useDefaultLocation ? Promise.resolve({ principalSubdivision: DEFAULT_LOCATION.province, ...DEFAULT_LOCATION }) : getArea(this.latitude, this.longitude),
				getWeather(this.latitude, this.longitude),
			]);

			for (const result of [areaResult, weatherResult]) {
				if (result.status === "rejected" && result.reason?.cancelled) throw result.reason;
			}

			if (weatherResult.status === "rejected") {
				if (weatherResult.reason?.weatherUnavailable) throw weatherResult.reason;
				throw new Error("天气数据获取失败");
			}

			// 处理位置信息
			if (areaResult.status === "fulfilled") {
				const area = areaResult.value;
				this.province = area.principalSubdivision || "-";
				this.city = area.city || "-";
				this.locality = area.locality || "-";
				console.log(`[WeatherManager] 位置解析成功: ${this.province} ${this.city} ${this.locality}`);
			} else {
				runtimeLogger.error("WeatherManager", "获取位置信息失败", areaResult.reason);
				// 保留旧缓存中的位置信息或默认值
			}

			// 处理天气数据
			this.weatherData = weatherResult.value;
			this.fetchTime = Date.now();
			console.log("[WeatherManager] 天气数据获取成功");

			// 持久化
			this.saveToCache();
			return this.getValues();
		} catch (error) {
			Object.assign(this, previous);
			if (error.cancelled) throw error;
			if (previous.weatherData?.current) return this.getValues();
			if (!error.weatherUnavailable) runtimeLogger.error("WeatherManager", "初始化天气数据失败", error);
			throw error;
		}
	}

	/** 强制刷新天气数据 */
	async update() {
		return this.init(true);
	}

	/** 获取当前天气 */
	getCurrentWeather() {
		if (!this.weatherData?.current) return null;
		const { current } = this.weatherData;
		const info = WeatherManager.getWeatherInfo(current.weather_code);
		return {
			temperature: current.temperature_2m,
			feelsLike: current.feels_like ?? null,
			humidity: current.relative_humidity_2m,
			weatherCode: current.weather_code,
			weatherDescription: current.weather_text || info.description,
			weatherIcon: info.icon,
			cloudCover: current.cloud_cover,
			windSpeed: current.wind_speed_10m,
			windDirection: current.wind_direction_10m,
			windDirText: current.wind_dir_text || "",
			windScale: current.wind_scale || "",
			precipitation: current.precipitation,
			pressure: current.pressure_msl,
			visibility: current.visibility ?? null,
			dewPoint: current.dew_point ?? null,
			time: current.time,
		};
	}

	/** 分钟级降水摘要（可能为 null） */
	getMinutely() {
		return this.weatherData?.minutely ?? null;
	}

	/** 生活指数列表（可能为 null） */
	getIndices() {
		return this.weatherData?.indices ?? null;
	}

	/** 空气质量（可能为 null） */
	getAirQuality() {
		return this.weatherData?.air ?? null;
	}

	/** 天气灾害预警列表（按严重度降序，可能为 null） */
	getWarnings() {
		return this.weatherData?.warnings ?? null;
	}

	/** 获取当前温度 */
	getCurrentTemperature() {
		return this.weatherData?.current?.temperature_2m ?? null;
	}

	/** 获取位置信息 */
	getCurrentArea() {
		return {
			city: this.city,
			locality: this.locality,
			province: this.province,
		};
	}

	/**
	 * 获取未来 24 小时天气预报
	 * @returns {Array<{time: string, temperature: number, weatherCode: number, weatherDescription: string, precipitationProbability: number}>}
	 */
	get24HourForecast() {
		if (!this.weatherData?.hourly) return [];

		const { time, temperature_2m, weather_code, weather_text, precipitation_probability, wind_scale } = this.weatherData.hourly;
		if (!time || !Array.isArray(time) || time.length === 0) return [];

		// 接口只提供未来整点：列表以「现在」（实况数据）开头，其后为未来时段
		const forecast = [];
		const cur = this.weatherData?.current;
		if (cur && cur.temperature_2m != null) {
			const info = WeatherManager.getWeatherInfo(cur.weather_code);
			forecast.push({
				time: cur.time || new Date().toISOString(),
				temperature: cur.temperature_2m,
				weatherCode: cur.weather_code,
				weatherDescription: cur.weather_text || info.description,
				weatherIcon: info.icon,
				precipitationProbability: null,
				windScale: cur.wind_scale || "",
			});
		}

		const now = Date.now();
		for (let i = 0; i < time.length && forecast.length < 24; i++) {
			if (new Date(time[i]).getTime() <= now) continue; // 已过去的整点不显示
			const info = WeatherManager.getWeatherInfo(weather_code?.[i]);
			forecast.push({
				time: time[i],
				temperature: temperature_2m?.[i] ?? null,
				weatherCode: weather_code?.[i] ?? null,
				weatherDescription: weather_text?.[i] || info.description,
				weatherIcon: info.icon,
				precipitationProbability: precipitation_probability?.[i] ?? null,
				windScale: wind_scale?.[i] || "",
			});
		}

		return forecast;
	}

	/**
	 * 获取每日天气预报（昨天 + 今天 + 未来几天）
	 * @returns {Array<{time: string, weatherCode: number, weatherDescription: string, tempMax: number, tempMin: number}>}
	 */
	getDailyForecast() {
		if (!this.weatherData?.daily) return [];

		const { time, weather_code, weather_text, temperature_2m_max, temperature_2m_min, sunrise, sunset, uv_index, wind_scale_day, wind_dir_day } = this.weatherData.daily;
		if (!time || !Array.isArray(time) || time.length === 0) return [];

		const forecast = [];
		for (let i = 0; i < time.length; i++) {
			const info = WeatherManager.getWeatherInfo(weather_code?.[i]);
			forecast.push({
				time: time[i],
				weatherCode: weather_code?.[i] ?? null,
				weatherDescription: weather_text?.[i] || info.description,
				weatherIcon: info.icon,
				tempMax: temperature_2m_max?.[i] ?? null,
				tempMin: temperature_2m_min?.[i] ?? null,
				sunrise: sunrise?.[i] || "",
				sunset: sunset?.[i] || "",
				uvIndex: uv_index?.[i] ?? null,
				windScale: wind_scale_day?.[i] || "",
				windDir: wind_dir_day?.[i] || "",
			});
		}

		return forecast;
	}

	/** 获取缓存时间戳 */
	getCachedTime() {
		return this.fetchTime;
	}

	/** 获取完整原始天气数据 */
	getWeatherData() {
		return this.weatherData;
	}
}

const weatherManager = new WeatherManager();
// 初始化时从缓存加载已有数据
weatherManager.loadFromCache();

export default weatherManager;
