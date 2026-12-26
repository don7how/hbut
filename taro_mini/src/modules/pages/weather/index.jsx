import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { View, Text, ScrollView, Swiper, SwiperItem } from "@tarojs/components";
import Taro, { useDidShow, usePullDownRefresh } from "@tarojs/taro";
import { AtIcon } from "taro-ui";
import { MaterialCommunityIcons } from "taro-icons";
import SafeAreaView from "../../../components/SafeAreaView";
import { getSafeArea } from "../../../service/safeArea";
import Loading from "../../../components/Loading";
import HeadStatus from "../../../components/HeadStatus";
import weatherManager from "../../../service/weatherInfo";
import { useTheme } from "../../../utils/theme";
import HourlyCurve from "./HourlyCurve";
import MetricArt from "./MetricArt";
import WeatherFX, { isHeavyRain, isHaze } from "./WeatherFX";
import WxIcon from "../../../components/WxIcon";
import useShare from "../../../utils/useShare";
import "./index.scss";

const WEEKDAY_NAMES = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** "M/D" */
function formatDate(dateStr) {
	const d = new Date(dateStr);
	return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** "今天" / "明天" / 星期名 */
function getDayLabel(dateStr) {
	const d = new Date(dateStr);
	const today = new Date();
	const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
	const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const diff = (target - base) / (1000 * 60 * 60 * 24);
	if (diff === 0) return "今天";
	if (diff === 1) return "明天";
	return WEEKDAY_NAMES[d.getDay()];
}

/** 时间戳 → "HH:MM" */
function formatTime(timestamp) {
	if (!timestamp) return "--";
	const d = new Date(timestamp);
	return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 时刻显示："05:30"（和风 15d 原生格式）或 "2026-07-10T05:30+08:00"（ISO）→ "05:30"。
 *  迁移和风后接口给纯 HH:mm，旧版只认 ISO 导致日出日落一直显示 "--"；高纬极昼极夜字段可能为空 → "--" */
function clockOf(s) {
	if (!s) return "--";
	const str = String(s);
	const iso = str.match(/T(\d{2}:\d{2})/);
	if (iso) return iso[1];
	const plain = str.match(/^(\d{1,2}):(\d{2})$/);
	if (plain) return `${plain[1].padStart(2, "0")}:${plain[2]}`;
	return "--";
}

/** 时刻字符串（"HH:mm" 或 ISO "…T05:30+08:00"）→ 当日分钟数；无法解析（空 / 极昼极夜 / 异常格式）→ null。
 *  与 clockOf 同源解析：早先各场景函数内联的 toMin 只认 "HH:mm"，一旦接口回退到 ISO/带秒会算出 NaN，
 *  使所有比较恒 false → skyPeriod 全程误判 night（白天也显示夜景），且极隐蔽（日出日落时刻照常显示）。 */
function toMinutes(s) {
	const hm = clockOf(s);
	if (hm === "--") return null;
	const [h, m] = hm.split(":").map(Number);
	return h * 60 + m;
}

/** 紫外线指数 → 等级文字 */
function uvLevelText(uv) {
	if (uv == null) return "--";
	if (uv <= 2) return "最弱";
	if (uv <= 4) return "弱";
	if (uv <= 6) return "中等";
	if (uv <= 9) return "强";
	return "很强";
}

/** 温度 → 语义色（仪表环用，数字有冗余表达） */
function tempColor(t) {
	if (t == null) return "#47a5fd";
	if (t <= 0) return "#2e7fd6";
	if (t <= 15) return "#47a5fd";
	if (t <= 28) return "#12b76a";
	if (t <= 35) return "#f5a623";
	return "#f04438";
}

/** 紫外线 → WHO 等级色 */
function uvColor(uv) {
	if (uv == null) return "#47a5fd";
	if (uv <= 2) return "#12b76a";
	if (uv <= 5) return "#f5a623";
	if (uv <= 7) return "#f79009";
	if (uv <= 10) return "#f04438";
	return "#a855f7";
}

/** 太阳是否已落山（日出前/日落后）——实时紫外线夜间归零用 */
function isSunDown(sunrise, sunset) {
	const sr = toMinutes(sunrise);
	const ss = toMinutes(sunset);
	if (sr == null || ss == null) return false;
	const now = new Date();
	const cur = now.getHours() * 60 + now.getMinutes();
	return cur < sr || cur > ss;
}

/** 是否在太阳正午（日出日落中点）之前——瓦片上午显示日出、之后显示日落 */
function isBeforeSolarNoon(sunrise, sunset) {
	const sr = toMinutes(sunrise);
	const ss = toMinutes(sunset);
	if (sr == null || ss == null) return new Date().getHours() < 12;
	const now = new Date();
	return now.getHours() * 60 + now.getMinutes() < (sr + ss) / 2;
}

/** 当前时间在日出("HH:mm")~日落区间的进度 0~1（夜间钳到端点） */
function sunProgress(sunrise, sunset) {
	const a = toMinutes(sunrise);
	const b = toMinutes(sunset);
	if (a == null || b == null || !(b > a)) return 0;
	const now = new Date();
	const cur = now.getHours() * 60 + now.getMinutes();
	return Math.max(0, Math.min(1, (cur - a) / (b - a)));
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** 当前时段：dawn(晨昏·晨) / day / dusk(晨昏·昏) / night。
 *  晨昏窗口按武汉(≈30°N)真实光象取值：民用曙暮光(civil twilight)≈30min、金光(golden hour)≈40min。
 *  暖光只发生在"太阳位于地平线之上"一侧，故 dawn 偏日出后、dusk 偏日落前，各自对事件镜像：
 *    dawn = 日出前 30min(曙光暗蓝) ~ 日出后 40min(金光)
 *    dusk = 日落前 40min(金光) ~ 日落后 30min(霞光转蓝调；30min 后天基本全黑 → night) */
function skyPeriod(sunrise, sunset) {
	const now = new Date();
	const cur = now.getHours() * 60 + now.getMinutes();
	const sr = toMinutes(sunrise);
	const ss = toMinutes(sunset);
	// 缺日出日落（高纬极昼极夜 / 接口空字段 / 异常格式）：按时钟粗判昼夜晨昏，避免半夜误显白天场景
	if (sr == null || ss == null) {
		const h = now.getHours();
		if (h >= 6 && h < 8) return "dawn";
		if (h >= 8 && h < 18) return "day";
		if (h >= 18 && h < 20) return "dusk";
		return "night";
	}
	if (cur >= sr - 30 && cur <= sr + 40) return "dawn";
	if (cur >= ss - 40 && cur <= ss + 30) return "dusk";
	if (cur > sr + 40 && cur < ss - 40) return "day";
	return "night";
}

/** 天气大类（背景与特效共用口径）。多云=蓝天白云，阴(104)=灰天，霾/沙尘=土黄，各自分开 */
function skyKind(code) {
	const c = Number(code);
	if (!c) return "clear";
	if (c === 100 || c === 150) return "clear";
	if (c === 104) return "overcast";
	if ((c >= 101 && c <= 103) || (c >= 151 && c <= 153)) return "cloud";
	if ((c >= 300 && c <= 399) || c === 404 || c === 405 || c === 406 || c === 456) return "rain";
	if (c >= 400 && c <= 499) return "snow";
	if (c >= 500 && c <= 515) return isHaze(c) ? "haze" : "fog";
	return "clear";
}

/** 天气大类/时段 → 景深云景变色档（挂 hc-* 类走 --dm 滤镜）；null=无云景（晴天/晴夜）。
 *  口径与 skyClass 严格对齐：霞光(twilight 金)只给晴/多云的晨昏；雨雪雾霾阴的晨昏压暗灰(twilightdim，不染金)；
 *  暴雨/雷任何时段都压顶乌云(白天 storm，晨昏 stormtwilight 云缝透残阳，夜里更黑 nightstorm)。 */
function getCloudMood(kind, period, stormy) {
	if (kind === "clear") return null; // 晴：无云景（仅天空 + 暖阳/星月）
	if (stormy)
		return period === "night" ? "nightstorm" : period === "dusk" || period === "dawn" ? "stormtwilight" : "storm"; // 大雨/雷：压顶乌云；晨昏乌云缝透暗暖残阳，夜里最黑
	if (period === "night") return "nightdim"; // 夜间有云：暗蓝夜云
	if (period === "dusk" || period === "dawn") return kind === "cloud" ? "twilight" : "twilightdim"; // 多云=逆光金边云；雨雪雾霾阴=压暗灰云（不染金）
	return kind; // cloud/overcast/rain/snow/fog/haze
}

/* ===== 开发预览：强制天气场景（仅 dev 构建生效，生产构建恒为 null）=====
   用法：填 { code, period } 保存即可预览，看完置回 null。只换天空背景与特效层，页面数据仍是真实天气。
   period: "dawn"晨 | "day"昼 | "dusk"昏 | "night"夜 —— 夜/晨昏自动切深色内容与云体调色；
   晴+night 有星空，光晕昼=暖黄、昏晨=橙、夜=冷蓝月晕。

   和风 icon 场景代号 → 特效（150/151/152/153/350/351/456/457 为对应场景的夜间码，效果同其日间码）：
   晴     100（夜 150）                                   → 阳光光晕，无云
   少云   102 少云、103 晴间多云（夜 152/153）             → 两层稀疏白云
   多云   101（夜 151）                                    → 四层视差白云（蓝天）
   阴     104                                             → 淡灰云群 + 顶部云幕（灰天）
   小雨   300 阵雨（夜 350）、305 小雨、306 中雨、309 毛毛雨、313 冻雨、314 小到中雨、399 雨
                                                          → 乌云 + 稀疏雨丝
   大雨   301 强阵雨（夜 351）、307 大雨、308 极端降雨、310 暴雨、311 大暴雨、312 特大暴雨、
          315~318 中到大雨…大暴雨到特大暴雨                 → 乌云压顶 + 密集雨丝，白天天色也暗如傍晚
   雷暴   302 雷阵雨、303 强雷阵雨、304 雷阵雨伴冰雹        → 大雨效果 + 闪电（天幕泛光 + 闪电束）
   雨夹雪 404 雨夹雪、405 雨雪、406 阵雨夹雪（夜 456）      → 按雨处理
   雪     400 小雪、401 中雪、402 大雪、403 暴雪、407 阵雪（夜 457）、408 小到中雪、409 中到大雪、
          410 大到暴雪、499 雪                             → 淡灰压顶云 + 飘雪
   雾     500 薄雾、501 雾、509 浓雾、510 强浓雾、514 大雾、515 特强浓雾
                                                          → 蓝灰平流雾带
   霾/尘  502 霾、503 扬沙、504 浮尘、507 沙尘暴、508 强沙尘暴、511 中度霾、512 重度霾、513 严重霾
                                                          → 土黄天空 + 暖黄雾带
   无特效 900 热、901 冷、999 未知                          → 仅天空背景

   物理规则：霞光(twilight)只出现在 晴/多云 的晨昏；雨雪雾霾阴的晨昏为压暗灰(twilight-dim)。
   rainDemo: true 时用演示数据强制显示"分钟级降水"柱状卡（真实无雨时预览 UI 用）。 */
const FX_PREVIEW = process.env.NODE_ENV === "development" && null;

/* 分钟级降水演示数据（rainDemo 用）：20 分钟后起雨、40 分钟处峰值、约 100 分钟处停 */
const RAIN_DEMO = {
	summary: "预计 20 分钟后开始下雨，1 小时后雨势渐止",
	hasRain: true,
	bars: [0, 0, 0, 0.05, 0.12, 0.2, 0.35, 0.5, 0.68, 0.8, 0.85, 0.8, 0.66, 0.5, 0.38, 0.28, 0.2, 0.12, 0.06, 0.02, 0, 0, 0, 0, 0].map(
		(p) => ({ precip: p, type: "rain" }),
	),
};

/** 5 分钟降水量(mm) → 柱高%：开方感知缩放，微量起显 10%、1.2mm 顶格 */
function rainBarH(p) {
	if (!p || p <= 0) return 0;
	return Math.max(10, Math.min(100, Math.round(Math.sqrt(p / 1.2) * 100)));
}

/** 和风预警等级色(severityColor 国标蓝黄橙红) → 展示色。
 *  等级色用于左色条 / 图标 / 顶部色晕与「X色预警」标签；标题正文走玻璃卡已验证深色，保证对比度。
 *  icon 浅色版加深到 on 白玻璃 ≥3:1，深色版提亮到 on #232740 ≥6:1（数值见 scss 注释）。 */
function warnPalette(sc) {
	switch (String(sc || "").toLowerCase()) {
		case "red":
			return { key: "red", cn: "红色", bar: "#e5484d", iconL: "#d92d20", iconD: "#ff8a8f", tagL: "#d92d20", tagD: "#ff8a8f" };
		case "orange":
			return { key: "orange", cn: "橙色", bar: "#f5820a", iconL: "#c96b06", iconD: "#ffa24d", tagL: "#c15f00", tagD: "#ffa24d" };
		case "yellow":
			return { key: "yellow", cn: "黄色", bar: "#e0a300", iconL: "#a67c00", iconD: "#f5c73e", tagL: "#8f6a00", tagD: "#f5c73e" };
		case "blue":
			return { key: "blue", cn: "蓝色", bar: "#2f80d9", iconL: "#2f74c0", iconD: "#7cbfff", tagL: "#2a68ad", tagD: "#7cbfff" };
		case "green":
			return { key: "green", cn: "绿色", bar: "#12b76a", iconL: "#0e9257", iconD: "#4fd99b", tagL: "#0e9257", tagD: "#4fd99b" };
		case "white":
		case "black":
		default:
			return { key: "gray", cn: "", bar: "#64748b", iconL: "#505b6d", iconD: "#a6b0c4", tagL: "#505b6d", tagD: "#a6b0c4" };
	}
}

/* 开发预览：强制注入天气预警（仅 dev，生产恒为 null）。
   预览四级配色 + 多条滑动用，把下方 WARN_PREVIEW 改成 WARN_DEMO 保存即可预览，看完置回 null。 */
// eslint-disable-next-line no-unused-vars
const WARN_DEMO = [
	{ id: "d1", severityColor: "Red", typeName: "暴雨", title: "中央气象台发布暴雨红色预警[Ⅰ级/特别严重]", text: "预计未来3小时武汉市大部有50毫米以上降雨，局地伴有雷暴大风，请注意防范山洪与城市内涝。", sender: "中央气象台", pubTime: "2026-07-11T14:35+08:00" },
	{ id: "d2", severityColor: "Orange", typeName: "雷电", title: "武汉中心气象台发布雷电橙色预警[Ⅱ级/严重]", text: "6小时内可能发生雷电活动，伴有短时强降水和8级以上大风，请做好防护，避免户外活动。", sender: "武汉中心气象台", pubTime: "2026-07-11T13:50+08:00" },
	{ id: "d3", severityColor: "Yellow", typeName: "大风", title: "武汉中心气象台发布大风黄色预警[Ⅲ级/较重]", text: "预计未来12小时内平均风力可达6级以上，阵风8级，请加固易被吹动的搭建物。", sender: "武汉中心气象台", pubTime: "2026-07-11T12:10+08:00" },
	{ id: "d4", severityColor: "Blue", typeName: "高温", title: "武汉中心气象台发布高温蓝色预警[Ⅳ级/一般]", text: "预计今日最高气温将升至35℃以上，请注意防暑降温，避免长时间户外作业。", sender: "武汉中心气象台", pubTime: "2026-07-11T10:00+08:00" },
];
const WARN_PREVIEW = process.env.NODE_ENV === "development" && null;

export default function Weather() {
	const { darkMode } = useTheme();
	const safeArea = getSafeArea();
	useShare({ title: "湖工天气 · 实时天气与灾害预警" });
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(false);
	const [area, setArea] = useState({ province: "--", city: "--", locality: "--" });
	const [current, setCurrent] = useState(null);
	const [hourly, setHourly] = useState([]);
	const [daily, setDaily] = useState([]);
	const [minutely, setMinutely] = useState(null);
	const [indices, setIndices] = useState(null);
	const [air, setAir] = useState(null);
	const [warnings, setWarnings] = useState(null);
	const [warnIdx, setWarnIdx] = useState(0); // 多条预警横向 Swiper 的当前页
	const [currentHour, setCurrentHour] = useState(new Date().getHours());
	const [updateTime, setUpdateTime] = useState(null);
	const firstLoadDone = useRef(false);

	// 每分钟自驱一次渲染：太阳轨迹点、日出/日落切换、紫外线夜间归零、天空时段都随真实时间走
	const [, setMinuteTick] = useState(new Date().getMinutes());
	useEffect(() => {
		const timer = setInterval(() => {
			setMinuteTick(new Date().getMinutes());
			setCurrentHour(new Date().getHours());
		}, 30000);
		return () => clearInterval(timer);
	}, []);

	// 天空背景：时段（日出日落）× 天气大类；黄昏/夜间在用户浅色模式下也强制深色内容配色
	const todayForSky = daily[0] || {};
	const period = FX_PREVIEW?.period || skyPeriod(todayForSky.sunrise, todayForSky.sunset);
	const fxCode = FX_PREVIEW?.code ?? current?.weatherCode;
	const kind = skyKind(fxCode);
	// 物理口径：霞光只在晴/多云的晨昏可见，雨雪雾阴的晨昏直接压暗；
	// 大雨级白天天色也暗如傍晚（stormy → 深色风暴天空 + 内容进深色氛围）
	const stormy = kind === "rain" && isHeavyRain(fxCode);
	let skyClass = "";
	// 暴雨/雷：任何时段天昏地暗（优先于时段判断）；晨昏取暮色乌云(storm-twilight，云缝透残阳)，夜里最黑
	if (stormy)
		skyClass =
			period === "night" ? "night-storm" : period === "dusk" || period === "dawn" ? "storm-twilight" : "day-storm";
	else if (period === "dusk" || period === "dawn")
		skyClass = kind === "clear" || kind === "cloud" ? "twilight" : "twilight-dim";
	else if (period === "night") skyClass = kind === "clear" ? "night-clear" : "night-dim";
	else if (kind === "overcast") skyClass = "day-overcast"; // 阴 → 灰蓝景深天空
	else if (kind === "rain") skyClass = "day-wet";
	else if (kind === "fog") skyClass = "day-fog"; // 雾从 day-wet 拆出（更灰更亮）
	else if (kind === "haze") skyClass = "day-haze";
	else if (kind === "cloud") skyClass = "day-cloud";
	else if (kind === "snow") skyClass = "day-snow";
	else skyClass = "day-clear"; // 晴 → 深蓝景深天空（原用全局渐变）
	const forceDark = !darkMode && (period !== "day" || stormy);
	const uiDark = darkMode || forceDark;
	// ===== 全场景景深化（复刻 MIUI 参考，用户要求所有天气）=====
	// 沉浸式布局(内容延伸到状态栏后方 + header 悬浮) + 冷白细字，对所有天气生效。
	// 有云的天气渲染 hero 内绑定云景(随数字一起滚动)，按天气大类/时段变色变暗(cloudMood 挂 hc-* 类)；晴/晴夜无云景。
	const heroImmersive = true;
	const cloudMood = getCloudMood(kind, period, stormy); // null | cloud/overcast/rain/storm/snow/fog/haze/twilight/nightdim

	// 晴夜星空（稳定伪随机，避免重渲染跳变）
	const stars = useMemo(() => {
		if (skyClass !== "night-clear") return [];
		const pr = (s) => {
			const x = Math.sin(s * 7919) * 10000;
			return x - Math.floor(x);
		};
		return Array.from({ length: 18 }, (_, i) => ({
			key: i,
			style: {
				left: `${pr(i + 1) * 96 + 2}%`,
				top: `${pr(i + 21) * 38 + 2}%`,
				width: `${3 + pr(i + 41) * 4}rpx`,
				height: `${3 + pr(i + 41) * 4}rpx`,
				animationDelay: `${pr(i + 61) * 4}s`,
				animationDuration: `${2.6 + pr(i + 81) * 3}s`,
			},
		}));
	}, [skyClass]);

	// 功能性小图标随主题的颜色（对比度已验证：浅 #55677a on #fff 5.8 / 深 #8890b0 on #232740 4.6）
	const labelIconColor = uiDark ? "#8890b0" : "#55677a";

	const pullStates = () => {
		setArea(weatherManager.getCurrentArea());
		setCurrent(weatherManager.getCurrentWeather());
		setHourly(weatherManager.get24HourForecast());
		setDaily(weatherManager.getDailyForecast());
		setMinutely(weatherManager.getMinutely());
		setIndices(weatherManager.getIndices());
		setAir(weatherManager.getAirQuality());
		setWarnings(weatherManager.getWarnings());
		setCurrentHour(new Date().getHours());
		setUpdateTime(weatherManager.getCachedTime());
	};

	// 进页面与下拉刷新都强制实时拉取；缓存只用于失败回退与首页 chip
	const fetchData = useCallback(async (showLoading) => {
		try {
			setError(false);
			if (showLoading) setLoading(true);
			const previousTime = weatherManager.getCachedTime();
			await weatherManager.init(true);
			pullStates();
			if (previousTime && previousTime === weatherManager.getCachedTime()) {
				Taro.showToast({ title: "刷新失败，展示缓存数据", icon: "none" });
			}
			setLoading(false);
		} catch (err) {
			if (err.cancelled) {
				setLoading(false);
				if (weatherManager.getCurrentWeather()) pullStates();
				else setError(true);
				return;
			}
			if (weatherManager.getCurrentWeather()) {
				pullStates();
				setLoading(false);
				Taro.showToast({ title: "刷新失败，展示缓存数据", icon: "none" });
			} else {
				setLoading(false);
				setError(err.weatherUnavailable ? err.message : "天气加载失败");
			}
		}
	}, []);

	useEffect(() => {
		fetchData(true).finally(() => {
			firstLoadDone.current = true;
		});
	}, [fetchData]);

	useDidShow(() => {
		// 返回本页时若缓存已过期则静默刷新（首次 onShow 与 useEffect 重叠，跳过）
		if (firstLoadDone.current && !weatherManager.isCacheValid()) {
			fetchData(false);
		}
	});

	usePullDownRefresh(() => {
		fetchData(false).finally(() => Taro.stopPullDownRefresh());
	});

	const showIndexDetail = (item) => {
		Taro.showModal({
			title: `${item.name} · ${item.category}`,
			content: item.text || "暂无建议",
			showCancel: false,
			confirmText: "知道了",
		});
	};

	// ====== Loading / Error ======
	if (loading || error) {
		return (
			<SafeAreaView>
				<View className="uniform-page-header">
					<AtIcon
						value="arrow-left"
						color="#ffffff"
						onClick={() => Taro.switchTab({ url: "/pages/index/index" })}
					/>
					<HeadStatus text="天气" />
				</View>
				{loading ? (
					<Loading />
				) : (
					<View className="error-view">
						<Text className="error-text">{error || "加载失败"}</Text>
						<View className="retry-btn" onClick={() => fetchData(true)}>
							<Text>重试</Text>
						</View>
					</View>
				)}
			</SafeAreaView>
		);
	}

	// ====== 派生数据 ======
	const locationText = [area.city, area.locality]
		.filter((s) => s && s !== "-")
		.join(" · ");
	const today = daily[0] || {};
	// 紫外线：15d 接口给的是全天（白天）峰值；日落后实时值按物理事实归零，峰值挪进副文案
	const sunDown = isSunDown(today.sunrise, today.sunset);
	const uvNow = sunDown ? 0 : today.uvIndex;
	// 日出日落瓦片：太阳正午前主显日出，之后主显日落
	const beforeNoon = isBeforeSolarNoon(today.sunrise, today.sunset);
	// 分钟级降水：rainDemo 预览走演示数据；将有降水时以柱状卡替代英雄区胶囊
	const minutelyView = FX_PREVIEW?.rainDemo ? RAIN_DEMO : minutely;
	const rainChart = !!(minutelyView?.hasRain && minutelyView.bars?.length > 0);
	// 首页只展示近 3 日，完整 15 日在子页面；温度带按展示范围归一化
	const daily3 = daily.slice(0, 3);
	const weekMin = Math.min(...daily3.map((d) => d.tempMin ?? Infinity));
	const weekMax = Math.max(...daily3.map((d) => d.tempMax ?? -Infinity));
	const weekRange = Math.max(weekMax - weekMin, 1);
	// 风向罗盘：箭头指向风的去向（气象风向为来向，+180°）
	const windRotate =
		current?.windDirection != null ? (current.windDirection + 180) % 360 : 0;
	// 天气灾害预警（dev 预览优先），置于英雄区正下方——最醒目
	const displayWarnings = WARN_PREVIEW || warnings;

	return (
		<SafeAreaView className={forceDark ? "is-dark" : ""} immersiveTop={heroImmersive} edgeToEdge={heroImmersive}>
			{/* 时段天空背景（晴/晴夜/多云/阴/雨/暴雨/雪/雾/霾/晨昏），全场景景深化后各天空已压深顶部托冷白字 */}
			{skyClass !== "" && (
				<View className={`wx-sky wx-sky-${skyClass}`}>
					{stars.map((s) => (
						<View key={s.key} className="wx-star" style={s.style} />
					))}
				</View>
			)}

			{/* 沉浸式：header 悬浮覆盖在英雄区云景之上、避开系统状态栏（内容延伸到屏顶） */}
			<View
				className="uniform-page-header"
				style={
					heroImmersive
						? { position: "fixed", top: `${safeArea.top}px`, left: 0, right: 0, zIndex: 20, padding: "0 12px" }
						: undefined
				}
			>
				<AtIcon
					value="arrow-left"
					color="#ffffff"
					onClick={() => Taro.switchTab({ url: "/pages/index/index" })}
				/>
				<HeadStatus text="天气" />
			</View>

			{/* 天气氛围层：有云的天气用 hero 内绑定云景，WeatherFX 只出降水/闪电/雾带/晕光(noClouds)；
			    多云/阴无降水故不渲染 WeatherFX（避免双云）；晴天 WeatherFX 出暖阳晕、晴夜出星（星见 wx-star） */}
			{kind !== "cloud" && kind !== "overcast" && (
				<WeatherFX code={fxCode} period={period} noClouds={!!cloudMood} />
			)}

			{/* enableFlex：webview 模式下让 .weather-page 的 flex 布局显式生效（消 devtools 告警） */}
			<ScrollView scrollY enableFlex className="weather-page">
				{/* ===== 英雄区：无容器，直接落在渐变上 ===== */}
				<View
						className={`wx-hero wx-anim-0${heroImmersive ? " wx-hero-depth" : ""}${
							cloudMood ? ` hc-${cloudMood}` : ""
						}`}
						style={heroImmersive ? { paddingTop: `${safeArea.top + 40}px` } : undefined}
				>
						{/* 景深云景：背景云容器(z0，数字后)——与数字同在 hero 内、随页面滚动一起上移(绑定温度)；按 cloudMood 变色 */}
						{cloudMood && (
							<View className="wx-hc-bg">
								<View className="wx-hc wx-hc-top1" />
								<View className="wx-hc wx-hc-top2" />
								<View className="wx-hc wx-hc-midl" />
								<View className="wx-hc wx-hc-midr" />
								<View className="wx-hc wx-hc-midc" />
								<View className="wx-hc wx-hc-low" />
							</View>
						)}
					<Text className="wx-hero-location">{locationText || "--"}</Text>
					<View className="wx-hero-temp-wrap">
						{/* 景深场景(白天多云/阴)云都在上方两个固定层(背景+前景遮挡)，数字盒只放数字；
						    其余天气沿用原英雄云：后云 / 前云(遮下缘) / 云缕 */}
						{/* 云在上方 hero 内绑定容器，数字盒只放数字 */}
						<Text className="wx-hero-temp">
							{current?.temperature != null ? Math.round(current.temperature) : "--"}
							<Text className="wx-hero-deg">°</Text>
						</Text>
						{false && (
							<>
								<View className="wx-temp-cloud" />
								<View className="wx-temp-wisp" />
							</>
						)}
					</View>
					{/* 景深云景：前景遮挡云容器(z2，数字前)——厚云半透明掠过数字上/中下部形成前后遮挡，随数字一起滚动 */}
						{cloudMood && (
							<View className="wx-hc-front">
								<View className="wx-hc wx-hc-dmain" />
								<View className="wx-hc wx-hc-dtop" />
							</View>
						)}
						<View className="wx-hero-meta">
						<Text className="wx-hero-desc">{current?.weatherDescription || "--"}</Text>
						<Text className="wx-hero-hilo">
							最高 {today.tempMax != null ? Math.round(today.tempMax) : "--"}° 最低{" "}
							{today.tempMin != null ? Math.round(today.tempMin) : "--"}°
						</Text>
					</View>
					{minutelyView?.summary && !rainChart ? (
						<View className={`wx-minutely ${minutelyView.hasRain ? "has-rain" : ""}`}>
							{minutelyView.hasRain && (
								<MaterialCommunityIcons name="weather-pouring" size={16} color={uiDark ? "#7cbfff" : "#2a6dbd"} />
							)}
							<Text className="wx-minutely-text">{minutelyView.summary}</Text>
						</View>
					) : null}
				</View>

				{/* ===== 天气灾害预警（英雄区正下方，最醒目；毛玻璃高卡，多条横向滑动） ===== */}
				{displayWarnings && displayWarnings.length > 0 && (
					<View className="wx-warnings wx-anim-0">
						<Swiper
							className="wx-warn-swiper"
							current={warnIdx}
							circular={displayWarnings.length > 1}
							onChange={(e) => setWarnIdx(e.detail.current)}
						>
							{displayWarnings.map((w) => {
								const p = warnPalette(w.severityColor);
								const iconColor = uiDark ? p.iconD : p.iconL;
								const tagColor = uiDark ? p.tagD : p.tagL;
								const src = [w.sender, w.pubTime ? `${clockOf(w.pubTime)} 发布` : ""]
									.filter(Boolean)
									.join(" · ");
								return (
									<SwiperItem key={w.id}>
										<View className="wx-warn wx-card">
											<View className="wx-warn-bar" style={{ background: p.bar }} />
											<View className="wx-warn-head">
												<MaterialCommunityIcons name="alert" size={30} color={iconColor} />
												<Text className="wx-warn-type">
													{w.typeName ? `${w.typeName}预警` : w.title}
												</Text>
												{p.cn ? (
													<Text className="wx-warn-tag" style={{ color: tagColor, borderColor: tagColor }}>
														{p.cn}
													</Text>
												) : null}
											</View>
											<Text className="wx-warn-text">{w.text || w.title}</Text>
											{src ? <Text className="wx-warn-src">{src}</Text> : null}
										</View>
									</SwiperItem>
								);
							})}
						</Swiper>
						{displayWarnings.length > 1 && (
							<View className="wx-warn-dots">
								{displayWarnings.map((w, i) => (
									<View
										key={w.id}
										className={`wx-warn-dot ${i === warnIdx ? "is-active" : ""}`}
									/>
								))}
							</View>
						)}
					</View>
				)}

				{/* ===== 分钟级降水（未来 2 小时 / 5 分钟一柱，仅将有降水时出现） ===== */}
				{rainChart && (
					<View className="wx-card wx-anim-1">
						<View className="wx-card-title-row">
							<MaterialCommunityIcons name="weather-pouring" size={16} color={labelIconColor} />
							<Text className="wx-card-title">分钟级降水</Text>
						</View>
						<Text className="wx-mr-summary">{minutelyView.summary}</Text>
						<View className="wx-mr-chart">
							{minutelyView.bars.map((b, i) => (
								<View key={i} className="wx-mr-slot">
									{b.precip > 0 && (
										<View className="wx-mr-bar" style={{ height: `${rainBarH(b.precip)}%` }} />
									)}
								</View>
							))}
						</View>
						<View className="wx-mr-axis">
							<Text className="wx-mr-tick">现在</Text>
							<Text className="wx-mr-tick">1 小时</Text>
							<Text className="wx-mr-tick">2 小时</Text>
						</View>
					</View>
				)}

				{/* ===== 近 3 日预报（完整 15 日在子页面） ===== */}
				{daily3.length > 0 && (
					<View className="wx-card wx-anim-1">
						<View className="wx-card-title-row">
							<MaterialCommunityIcons name="calendar-blank-outline" size={16} color={labelIconColor} />
							<Text className="wx-card-title">3 日预报</Text>
						</View>
						{daily3.map((item, idx) => {
							const left = item.tempMin != null ? ((item.tempMin - weekMin) / weekRange) * 100 : 0;
							const width =
								item.tempMin != null && item.tempMax != null
									? Math.max(((item.tempMax - item.tempMin) / weekRange) * 100, 4)
									: 0;
							return (
								<View className={`wx-day-row ${idx === 0 ? "is-first" : ""}`} key={item.time || idx}>
									<View className="wx-day-date">
										<Text className="wx-day-label">{getDayLabel(item.time)}</Text>
										<Text className="wx-day-sub">{formatDate(item.time)}</Text>
									</View>
									<WxIcon code={item.weatherCode} className="wx-day-icon" />
									<Text className="wx-day-min">
										{item.tempMin != null ? `${Math.round(item.tempMin)}°` : "--"}
									</Text>
									<View className="wx-day-track">
										<View
											className="wx-day-fill"
											style={{ left: `${left}%`, width: `${width}%` }}
										/>
									</View>
									<Text className="wx-day-max">
										{item.tempMax != null ? `${Math.round(item.tempMax)}°` : "--"}
									</Text>
								</View>
							);
						})}
						{/* 第四行：查看 15 日完整预报（卡内玻璃按钮） */}
						{daily.length > 3 && (
							<View
								className="wx-inline-more"
								onClick={() =>
									Taro.navigateTo({
										url: "/modules/pages/weather/forecast/index",
										fail: (err) => {
											console.error("跳转 15 日预报失败", err);
											Taro.showToast({ title: "打开失败，请重新编译后再试", icon: "none" });
										},
									})
								}
							>
								<Text className="wx-inline-more-text">查看近 15 日天气</Text>
							</View>
						)}
					</View>
				)}

				{/* ===== 24 小时温度曲线 ===== */}
				{hourly.length > 0 && (
					<View className="wx-card wx-anim-2">
						<View className="wx-card-title-row">
							<MaterialCommunityIcons name="clock-outline" size={16} color={labelIconColor} />
							<Text className="wx-card-title">24 小时预报</Text>
						</View>
						<HourlyCurve hourly={hourly} currentHour={currentHour} darkMode={darkMode} />
					</View>
				)}

				{/* ===== 空气质量 ===== */}
				{air && (
					<View className="wx-card wx-anim-3">
						<View className="wx-card-title-row">
							<MaterialCommunityIcons name="leaf" size={16} color={labelIconColor} />
							<Text className="wx-card-title">空气质量</Text>
						</View>
						<View className="wx-air-main">
							<Text className="wx-air-value">{air.aqiDisplay}</Text>
							<View className="wx-air-info">
								<Text className="wx-air-category">
									{air.category}
									{air.primary ? ` · 主要污染物 ${air.primary}` : ""}
								</Text>
								<View className="wx-air-track">
									<View
										className="wx-air-fill"
										style={{
											width: `${Math.min(((air.aqi ?? 0) / 300) * 100, 100)}%`,
											background: air.color || "#47a5fd",
										}}
									/>
								</View>
							</View>
						</View>
						{air.effect ? <Text className="wx-air-effect">{air.effect}</Text> : null}
					</View>
				)}

				{/* ===== 详情小卡网格（右侧示意图标） ===== */}
				{current && (
					<View className="wx-grid wx-anim-3">
						<View className="wx-tile">
							<View className="wx-tile-main">
								<Text className="wx-tile-label">体感温度</Text>
								<Text className="wx-tile-value">
									{current.feelsLike != null ? `${Math.round(current.feelsLike)}°` : "--"}
								</Text>
								<Text className="wx-tile-sub">实际 {Math.round(current.temperature)}°</Text>
							</View>
							<View className="wx-tile-art">
								<MetricArt
									type="thermo"
									value={clamp01(((current.feelsLike ?? 20) + 20) / 60)}
									color={tempColor(current.feelsLike)}
								/>
							</View>
						</View>
						<View className="wx-tile">
							<View className="wx-tile-main">
								<Text className="wx-tile-label">湿度</Text>
								<Text className="wx-tile-value">
									{current.humidity != null ? `${current.humidity}%` : "--"}
								</Text>
								<Text className="wx-tile-sub">
									露点 {current.dewPoint != null ? `${Math.round(current.dewPoint)}°` : "--"}
								</Text>
							</View>
							<View className="wx-tile-art">
								<MetricArt
									type="drop"
									value={clamp01((current.humidity ?? 0) / 100)}
									centerText={current.humidity != null ? `${current.humidity}` : ""}
								/>
							</View>
						</View>
						<View className="wx-tile">
							<View className="wx-tile-main">
								<Text className="wx-tile-label">{current.windDirText || "风向"}</Text>
								<Text className="wx-tile-value">
									{current.windScale ? `${current.windScale} 级` : "--"}
								</Text>
								<Text className="wx-tile-sub">
									{current.windSpeed != null ? `${current.windSpeed} km/h` : "--"}
								</Text>
							</View>
							<View className="wx-tile-art wx-compass">
								<Text className="wx-compass-n">N</Text>
								<View
									className="wx-compass-needle"
									style={{ transform: `rotate(${windRotate}deg)` }}
								>
									<View className="wx-compass-arrow" />
								</View>
							</View>
						</View>
						<View className="wx-tile">
							<View className="wx-tile-main">
								<Text className="wx-tile-label">紫外线</Text>
								<Text className="wx-tile-value">{uvLevelText(uvNow)}</Text>
								<Text className="wx-tile-sub">
									{sunDown
										? today.uvIndex != null
											? `白天最高 ${today.uvIndex}`
											: "夜间"
										: `指数 ${today.uvIndex ?? "--"}`}
								</Text>
							</View>
							<View className="wx-tile-art">
								<MetricArt
									type="uvdots"
									value={clamp01((uvNow ?? 0) / 11)}
									color={uvColor(uvNow)}
									centerText={uvNow != null ? String(uvNow) : "--"}
									centerSub="UV"
								/>
							</View>
						</View>
						<View className="wx-tile">
							<View className="wx-tile-main">
								<Text className="wx-tile-label">{beforeNoon ? "日出" : "日落"}</Text>
								<Text className="wx-tile-value">
									{clockOf(beforeNoon ? today.sunrise : today.sunset)}
								</Text>
							</View>
							<View className="wx-tile-art">
								{/* 太阳轨迹弧：点=当前太阳实际位置（每分钟自刷）；地平线下左右角标=日出/日落 */}
								<MetricArt
									type="sunarc"
									value={sunProgress(today.sunrise, today.sunset)}
									footLeft={clockOf(today.sunrise)}
									footRight={clockOf(today.sunset)}
								/>
							</View>
						</View>
						<View className="wx-tile">
							<View className="wx-tile-main">
								<Text className="wx-tile-label">气压</Text>
								<Text className="wx-tile-value">
									{current.pressure != null ? current.pressure : "--"}
								</Text>
								<Text className="wx-tile-sub">hPa</Text>
							</View>
							<View className="wx-tile-art">
								{/* 表盘指针 = 气压在常见海平面区间 960~1040 hPa 中的位置 */}
								<MetricArt
									type="dial"
									value={clamp01(((current.pressure ?? 1000) - 960) / 80)}
									centerSub="hPa"
								/>
							</View>
						</View>
						<View className="wx-tile">
							<View className="wx-tile-main">
								<Text className="wx-tile-label">能见度</Text>
								<Text className="wx-tile-value">
									{current.visibility != null ? `${current.visibility}` : "--"}
								</Text>
								<Text className="wx-tile-sub">km</Text>
							</View>
							<View className="wx-tile-art">
								{/* 山峦显隐 = 能见度（30km 视为通透） */}
								<MetricArt type="mountains" value={clamp01((current.visibility ?? 0) / 30)} />
							</View>
						</View>
						<View className="wx-tile">
							<View className="wx-tile-main">
								<Text className="wx-tile-label">降水量</Text>
								<Text className="wx-tile-value">
									{current.precipitation != null ? `${current.precipitation}` : "--"}
								</Text>
								<Text className="wx-tile-sub">mm · 云量 {current.cloudCover ?? "--"}%</Text>
							</View>
							<View className="wx-tile-art">
								{/* 量筒水位 = 当前雨强（10mm/h 视为满格） */}
								<MetricArt
									type="cylinder"
									value={clamp01((current.precipitation ?? 0) / 10)}
									centerText="mm"
								/>
							</View>
						</View>
					</View>
				)}

				{/* ===== 生活指数 ===== */}
				{indices && indices.length > 0 && (
					<View className="wx-card wx-anim-4">
						<View className="wx-card-title-row">
							<MaterialCommunityIcons name="lightbulb-outline" size={16} color={labelIconColor} />
							<Text className="wx-card-title">生活指数</Text>
						</View>
						<View className="wx-indices">
							{indices.map((item) => (
								<View
									className="wx-index-item"
									key={item.type}
									onClick={() => showIndexDetail(item)}
								>
									<Text className="wx-index-name">{item.name.replace("指数", "")}</Text>
									<Text className="wx-index-category">{item.category}</Text>
								</View>
							))}
						</View>
					</View>
				)}

				{/* ===== 署名 ===== */}
				<View className="wx-footer">
					<Text className="wx-footer-text">
						天气数据由和风天气提供{updateTime ? ` · 更新于 ${formatTime(updateTime)}` : ""}
					</Text>
				</View>
			</ScrollView>
		</SafeAreaView>
	);
}
