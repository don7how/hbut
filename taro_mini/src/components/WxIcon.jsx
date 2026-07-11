// 官方 qweather-icons 双层叠色天气图标：底层 -fill 填充形 + 顶层线性形精确叠合，
// 按天气语义类别配色（晴=琥珀/雨=蓝/雪=冰青/雷=紫/云雾=蓝灰/风=青绿），
// 深浅主题各一套，线条层对四个最坏背景均 ≥3:1（配色表见 app.css，数值已脚本验证）。
// 尺寸由外部 className 的 font-size 控制，两层 Text 继承同一字号自然对齐。
import { View, Text } from "@tarojs/components";

/** 天气 code → 配色类别 */
function catOf(code) {
	const c = Number(code);
	if (c === 150) return "wxi-moon";
	if (c === 100 || c === 900) return "wxi-sun";
	if (c >= 302 && c <= 304) return "wxi-thunder";
	if ((c >= 300 && c <= 399) || c === 404 || c === 405 || c === 406 || c === 456) return "wxi-rain";
	if ((c >= 400 && c <= 499) || c === 457 || c === 901) return "wxi-snow";
	if (c >= 500 && c <= 515) return "wxi-fog";
	if (c >= 200 && c <= 299) return "wxi-wind";
	return "wxi-cloud"; // 101-104/151-153 及未知码兜底
}

export default function WxIcon({ code, className = "" }) {
	if (!code) return null;
	return (
		<View className={`wxi ${catOf(code)} ${className}`}>
			<Text className={`qi qi-${code}-fill wxi-f`} />
			<Text className={`qi qi-${code} wxi-l`} />
		</View>
	);
}
