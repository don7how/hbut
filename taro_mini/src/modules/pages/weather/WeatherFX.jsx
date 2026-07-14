// 全屏天气氛围特效：真实感云层 + 雨/雪/雾/晴光晕（纯 CSS 动画，固定视口、不拦截交互）。
// 云体做法参考 CSS-Tricks《Drawing Realistic Clouds with SVG and CSS》：椭圆簇经
// feTurbulence(fractalNoise) + feDisplacementMap 撕出蓬松碎边，整体打包为 data-URI 背景图
// （WXML 无 <svg> 标签，但 SVG-as-image 的内部滤镜由 WebView 正常渲染；失效时降级为软边椭圆簇）。
// 层次遵循大气透视：远层小/糊/淡/慢，近层大/清/亮/快；夜晚与晨昏由 CSS filter 统一调色。
import { useMemo } from "react";
import { View } from "@tarojs/components";
import "./WeatherFX.scss";

/* 场景物理口径（index.jsx 天空逻辑复用）：
   大雨级 → 白天也压暗天色；雷暴 → 闪电；霾/沙尘 → 土黄雾（真实霾天非蓝灰水汽） */
const HEAVY_RAIN = [301, 302, 303, 304, 307, 308, 310, 311, 312, 315, 316, 317, 318, 351];
const THUNDER = [302, 303, 304];
const HAZE = [502, 503, 504, 507, 508, 511, 512, 513];
export const isHeavyRain = (code) => HEAVY_RAIN.includes(Number(code));
export const isHaze = (code) => HAZE.includes(Number(code));

/** code → 特效类型；云天按云量分档（1 少云 / 2 多云 / 3 阴） */
function fxOf(code) {
	const c = Number(code);
	if (!c) return null;
	if (c === 100 || c === 150) return { kind: "sun" };
	if (c === 102 || c === 103 || c === 152 || c === 153) return { kind: "cloud", cover: 1 };
	if (c === 101 || c === 151) return { kind: "cloud", cover: 2 };
	if (c === 104) return { kind: "cloud", cover: 3 };
	if ((c >= 300 && c <= 399) || c === 404 || c === 405 || c === 406 || c === 456) {
		return { kind: "rain", heavy: HEAVY_RAIN.includes(c), thunder: THUNDER.includes(c) };
	}
	if (c >= 400 && c <= 499) return { kind: "snow" };
	if (c >= 500 && c <= 515) return { kind: "fog", haze: HAZE.includes(c) };
	return null;
}

/** 稳定伪随机（避免重渲染时粒子跳变） */
function prand(seed) {
	const x = Math.sin(seed * 9973) * 10000;
	return x - Math.floor(x);
}

/** 云层描述：img 云体贴图 | top 垂直位 | w 宽(rpx) | o 不透明度 | blur 景深模糊(px) | dur/delay 漂移(s) | breathe 形变呼吸(s) | flip 镜像 */
const L = (img, top, w, o, blur, dur, delay, breathe, flip = false) => ({ img, top, w, o, blur, dur, delay, breathe, flip });

/* 少云：一远一近 */
const SPARSE = [
	L("day-b", "7%", 340, 0.5, 3, 240, -110, 26),
	L("day-a", "30%", 640, 0.92, 0, 100, -30, 20),
];
/* 多云：四层视差（负 delay 相位经计算：首屏即有多朵云在画面内） */
const CLOUDY = [
	L("day-a", "3%", 280, 0.4, 4, 280, -154, 30, true),
	L("day-b", "16%", 480, 0.7, 1.5, 160, -48, 24, true),
	...SPARSE,
];
/* 阴：淡灰云 + 顶部云幕 */
const OVERCAST = [
	L("pale-a", "2%", 300, 0.45, 4, 280, -200, 30, true),
	L("pale-b", "10%", 500, 0.75, 2, 170, -60, 26),
	L("pale-a", "20%", 680, 0.9, 0.5, 120, -60, 22),
	L("pale-b", "34%", 420, 0.6, 3, 210, -100, 28, true),
];
/* 雨天乌云：压顶云堤 */
const STORM = [
	L("storm-a", "-3%", 720, 0.95, 0, 160, -60, 22),
	L("storm-b", "6%", 520, 0.8, 2, 230, -140, 26, true),
	L("storm-a", "0%", 400, 0.55, 4, 300, -240, 30, true),
];
/* 雪云：淡灰压顶 */
const SNOWY = [
	L("pale-a", "-2%", 680, 0.9, 0.5, 180, -50, 24),
	L("pale-b", "7%", 460, 0.65, 3, 260, -170, 28, true),
];

const CLOUD_RATIO = 340 / 520; // 云体贴图宽高比

function Clouds({ layers }) {
	return layers.map((c, i) => (
		<View
			key={i}
			className="wfx-cloud-track"
			style={{ top: c.top, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}
		>
			<View
				className={`wfx-cloud${c.flip ? " is-flip" : ""}`}
				style={{
					width: `${c.w}rpx`,
					height: `${Math.round(c.w * CLOUD_RATIO)}rpx`,
					opacity: c.o,
					filter: c.blur ? `blur(${c.blur}px)` : undefined,
				}}
			>
				<View className={`wfx-cloud-body c-${c.img}`} style={{ animationDuration: `${c.breathe}s` }} />
			</View>
		</View>
	));
}

// noClouds：景深云景场景已自带绑定云景，这里只出降水/闪电/雾带/晕光等天气元素，跳过 WeatherFX 自己的云层与云幕，避免双云
export default function WeatherFX({ code, period = "day", noClouds = false }) {
	const fx = fxOf(code);

	const particles = useMemo(() => {
		if (!fx) return [];
		if (fx.kind === "rain") {
			// 深度相关性：近处雨丝 更长/更快/更亮/更宽，远处反之（比独立随机更有纵深）
			const n = fx.heavy ? 48 : 28;
			return Array.from({ length: n }, (_, i) => {
				const d = prand(i + 11); // 0 远 → 1 近
				return {
					key: i,
					style: {
						left: `${prand(i + 1) * 104 - 2}%`,
						// 负 delay：开屏即让每滴处于下落周期的随机相位，否则正 delay 会把所有雨滴按 from 关键帧停在屏顶排成一行、等 delay 过后才落
						animationDelay: `-${prand(i + 31) * 1.6}s`,
						animationDuration: `${(fx.heavy ? 1.05 : 1.4) - d * (fx.heavy ? 0.45 : 0.6)}s`,
						opacity: 0.26 + d * 0.5,
						height: `${24 + d * 46}rpx`,
						width: `${2 + Math.round(d * 2)}rpx`,
					},
				};
			});
		}
		if (fx.kind === "snow") {
			return Array.from({ length: 22 }, (_, i) => ({
				key: i,
				style: {
					left: `${prand(i + 7) * 100}%`,
					// 负 delay：开屏即分散在飘落中途，避免正 delay 让雪花先按起始帧堆在屏顶一排
					animationDelay: `-${prand(i + 37) * 4}s`,
					animationDuration: `${4.5 + prand(i + 67) * 3.5}s`,
					opacity: 0.5 + prand(i + 97) * 0.5,
					width: `${8 + prand(i + 127) * 8}rpx`,
					height: `${8 + prand(i + 127) * 8}rpx`,
				},
			}));
		}
		if (fx.kind === "fog") {
			// 4 条雾带纵向铺满（顶稀底浓的地面雾偏置），错速 + 相邻反向（scss nth-child）营造纵深
			const tops = [4, 28, 52, 76];
			const durs = [30, 24, 34, 26];
			const ops = [0.4, 0.5, 0.46, 0.44];
			return Array.from({ length: 4 }, (_, i) => ({
				key: i,
				style: {
					top: `${tops[i]}%`,
					animationDelay: `${i * -7}s`,
					animationDuration: `${durs[i]}s`,
					opacity: ops[i],
				},
			}));
		}
		return [];
	}, [fx?.kind, fx?.heavy]); // eslint-disable-line react-hooks/exhaustive-deps

	if (!fx) return null;

	const clouds =
		fx.kind === "cloud"
			? fx.cover === 3
				? OVERCAST
				: fx.cover === 2
					? CLOUDY
					: SPARSE
			: fx.kind === "rain"
				? STORM
				: fx.kind === "snow"
					? SNOWY
					: null;

	// kind 用 wfx-k- 前缀：曾因 wfx-cloud 撞上云朵元素类名,根容器被 position:relative 塌成 0 高裁掉全部云
	// 层序：云幕 > 泛光(云被照亮) > 云 > 闪电束(云底之下) > 降水粒子
	return (
		<View className={`wfx wfx-k-${fx.kind}${fx.haze ? " is-haze" : ""} tone-${period}`}>
			{fx.kind === "sun" && <View className="wfx-glow" />}
			{!noClouds && (fx.kind === "rain" || fx.cover === 3) && (
				<View className={`wfx-deck ${fx.kind === "rain" ? "is-storm" : "is-pale"}`} />
			)}
			{fx.thunder && <View className="wfx-flash f1" />}
			{fx.thunder && <View className="wfx-flash f2" />}
			{!noClouds && clouds && <Clouds layers={clouds} />}
			{fx.thunder && <View className="wfx-bolt b1" />}
			{fx.thunder && <View className="wfx-bolt b2" />}
			{particles.map((p) => (
				<View key={p.key} className="wfx-p" style={p.style} />
			))}
		</View>
	);
}
