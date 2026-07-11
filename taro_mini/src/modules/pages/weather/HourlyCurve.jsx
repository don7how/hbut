// 24 小时温度曲线：每列自上而下为 温度 → 折线 → 天气图标 → 风力 → 时间。
// 折线用纯 View 线段绘制（无 canvas：canvas 在 scroll-view 中同层渲染不稳，会脱离文档流）。
import { View, Text, ScrollView } from "@tarojs/components";
import WxIcon from "../../../components/WxIcon";
import "./HourlyCurve.scss";

const COL = 100; // 列宽 rpx（与 scss 对齐）
const CHART_H = 110; // 曲线区高 rpx
const PAD = 16; // 曲线上下留白 rpx

function formatHour(dateStr, currentHour) {
	const hour = new Date(dateStr).getHours();
	return hour === currentHour ? "现在" : `${hour}时`;
}

export default function HourlyCurve({ hourly = [], currentHour }) {
	if (!hourly.length) return null;

	const temps = hourly.map((h) => h.temperature).filter((t) => t != null);
	const min = Math.min(...temps);
	const max = Math.max(...temps);
	const range = Math.max(max - min, 1);
	// 每点在曲线区内的 y（rpx）
	const ys = hourly.map((h) => {
		const t = h.temperature ?? min;
		return PAD + (1 - (t - min) / range) * (CHART_H - PAD * 2);
	});

	return (
		<ScrollView scrollX enhanced showScrollbar={false} className="hc-scroll">
			<View className="hc-wrap" style={{ width: `${hourly.length * COL}rpx` }}>
				{/* 温度行 */}
				<View className="hc-row">
					{hourly.map((item, i) => (
						<Text className="hc-temp" key={`t${i}`}>
							{item.temperature != null ? `${Math.round(item.temperature)}°` : "--"}
						</Text>
					))}
				</View>

				{/* 折线区：每列一个数据点 + 一条连向下一点的线段 */}
				<View className="hc-chart" style={{ height: `${CHART_H}rpx` }}>
					{hourly.map((item, i) => {
						const y = ys[i];
						const segs = [];
						if (i < hourly.length - 1) {
							const dy = ys[i + 1] - y;
							const len = Math.sqrt(COL * COL + dy * dy);
							const ang = (Math.atan2(dy, COL) * 180) / Math.PI;
							segs.push(
								<View
									key={`s${i}`}
									className="hc-seg"
									style={{
										left: `${i * COL + COL / 2}rpx`,
										top: `${y}rpx`,
										width: `${len}rpx`,
										transform: `rotate(${ang}deg)`,
									}}
								/>,
							);
						}
						const isNow = formatHour(item.time, currentHour) === "现在";
						return [
							...segs,
							<View
								key={`d${i}`}
								className={`hc-dot ${isNow ? "is-now" : ""}`}
								style={{
									left: `${i * COL + COL / 2}rpx`,
									top: `${y}rpx`,
								}}
							/>,
						];
					})}
				</View>

				{/* 图标 / 风力 / 时间 */}
				<View className="hc-row">
					{hourly.map((item, i) => (
						<View className="hc-col" key={`b${i}`}>
							<WxIcon code={item.weatherCode} className="hc-icon" />
							<Text className="hc-wind">
								{item.windScale ? `${item.windScale}级` : "--"}
							</Text>
							<Text className="hc-time">{formatHour(item.time, currentHour)}</Text>
						</View>
					))}
				</View>
			</View>
		</ScrollView>
	);
}
