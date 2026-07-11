// 详情小卡的数据微件（纯 View 实现，随文档流滚动；canvas 在 scroll-view 内同层渲染不稳已弃用）。
// 每种数据用各自贴切的形态，位置/高度/角度/颜色全部由实时数据驱动：
//   thermo   体感温度计（液柱高度+冷暖色）      drop     湿度水滴（液面高度）
//   uvdots   紫外线点弧（270°，亮点数+环心指数） sunarc   太阳轨迹（点=当前太阳位置）
//   dial     气压表盘（指针角度）               mountains 能见度山峦（远山随能见度显隐）
//   cylinder 降水量筒（水位高度）
import { View, Text } from "@tarojs/components";
import "./MetricArt.scss";

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/* 点弧几何：容器 92rpx，圆心(46,46)，半径 36rpx，缺口朝下的 270° 弧 */
const UV_STEPS = 12;
const uvPoints = (() => {
	const pts = [];
	const start = (135 * Math.PI) / 180; // 左下
	const sweep = (270 * Math.PI) / 180;
	for (let i = 0; i < UV_STEPS; i++) {
		const a = start + (sweep * i) / (UV_STEPS - 1);
		pts.push({
			left: 46 + 36 * Math.cos(a),
			top: 46 + 36 * Math.sin(a),
		});
	}
	return pts;
})();

/* 太阳轨迹：半径 36rpx，地平线 y=64rpx，弧为上半圆 180°~360° */
function sunPos(value) {
	const a = Math.PI + Math.PI * clamp01(value);
	return { left: 46 + 36 * Math.cos(a), top: 64 + 36 * Math.sin(a) };
}

export default function MetricArt({
	type,
	value = 0,
	color = "#47a5fd",
	centerText = "",
	centerSub = "",
	footLeft = "",
	footRight = "",
}) {
	const v = clamp01(value);

	if (type === "thermo") {
		return (
			<View className="ma ma-thermo">
				<View className="ma-thermo-tube">
					<View
						className="ma-thermo-fill"
						style={{ height: `${Math.max(v * 100, 8)}%`, background: color }}
					/>
				</View>
				<View className="ma-thermo-bulb" style={{ background: color }} />
				<View className="ma-thermo-tick t1" />
				<View className="ma-thermo-tick t2" />
			</View>
		);
	}

	if (type === "drop") {
		return (
			<View className="ma ma-drop">
				<View className="ma-drop-tip" />
				<View className="ma-drop-body">
					<View className="ma-drop-fill" style={{ height: `${v * 100}%` }} />
				</View>
				<Text className="ma-drop-text">{centerText}</Text>
			</View>
		);
	}

	if (type === "uvdots") {
		const lit = Math.round(v * (UV_STEPS - 1));
		return (
			<View className="ma ma-uv">
				{uvPoints.map((p, i) => {
					const active = i <= lit && v > 0;
					const isCursor = i === lit && v > 0;
					return (
						<View
							key={i}
							className={`ma-uv-dot ${isCursor ? "is-cursor" : ""}`}
							style={{
								left: `${p.left}rpx`,
								top: `${p.top}rpx`,
								background: active ? color : "",
							}}
						/>
					);
				})}
				<View className="ma-uv-center">
					<Text className="ma-uv-value">{centerText}</Text>
					{centerSub !== "" && <Text className="ma-uv-sub">{centerSub}</Text>}
				</View>
			</View>
		);
	}

	if (type === "sunarc") {
		const p = sunPos(v);
		const daytime = v > 0 && v < 1;
		return (
			<View className="ma ma-sun">
				<View className="ma-sun-arc-clip">
					<View className="ma-sun-arc" />
				</View>
				<View className="ma-sun-horizon" />
				<View
					className={`ma-sun-dot ${daytime ? "" : "is-set"}`}
					style={{ left: `${p.left}rpx`, top: `${p.top}rpx` }}
				/>
				{/* 地平线下左=日出、右=日落 */}
				{footLeft !== "" && <Text className="ma-sun-foot fl">{footLeft}</Text>}
				{footRight !== "" && <Text className="ma-sun-foot fr">{footRight}</Text>}
			</View>
		);
	}

	if (type === "dial") {
		// 指针 -90°(低) ~ +90°(高)
		const deg = -90 + v * 180;
		return (
			<View className="ma ma-dial">
				<View className="ma-sun-arc-clip">
					<View className="ma-dial-arc" />
				</View>
				<View className="ma-dial-tick tk-l" />
				<View className="ma-dial-tick tk-m" />
				<View className="ma-dial-tick tk-r" />
				<View className="ma-dial-needle" style={{ transform: `rotate(${deg}deg)` }} />
				<View className="ma-dial-hub" />
				<Text className="ma-dial-sub">{centerSub}</Text>
			</View>
		);
	}

	if (type === "mountains") {
		// 能见度越低，远处的山越先隐没
		return (
			<View className="ma ma-mtn">
				<View className="ma-mtn-hill far" style={{ opacity: 0.15 + 0.85 * clamp01((v - 0.5) * 2) }} />
				<View className="ma-mtn-hill mid" style={{ opacity: 0.2 + 0.8 * clamp01(v * 2) }} />
				<View className="ma-mtn-hill near" />
			</View>
		);
	}

	if (type === "cylinder") {
		return (
			<View className="ma ma-cyl">
				<View className="ma-cyl-tube">
					<View className="ma-cyl-fill" style={{ height: `${v * 100}%` }} />
					<View className="ma-cyl-tick t1" />
					<View className="ma-cyl-tick t2" />
				</View>
				<Text className="ma-cyl-text">{centerText}</Text>
			</View>
		);
	}

	return null;
}
