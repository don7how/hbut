// 15 日天气预报子页面：完整列表（星期/日期、图标、天气与风力、温度带）
import { useState, useEffect } from "react";
import { View, Text, ScrollView } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { AtIcon } from "taro-ui";
import SafeAreaView from "../../../../components/SafeAreaView";
import useShare from "../../../../utils/useShare";
import Loading from "../../../../components/Loading";
import HeadStatus from "../../../../components/HeadStatus";
import weatherManager from "../../../../service/weatherInfo";
import WxIcon from "../../../../components/WxIcon";
import "./index.scss";

const WEEKDAY_NAMES = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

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

function formatDate(dateStr) {
	const d = new Date(dateStr);
	return `${d.getMonth() + 1}/${d.getDate()}`;
}

export default function Forecast() {
	useShare({ title: "湖工天气 · 15 日预报" });
	const [daily, setDaily] = useState(() => weatherManager.getDailyForecast());
	const [loading, setLoading] = useState(daily.length === 0);
	const [error, setError] = useState("");

	useEffect(() => {
		// 正常从天气页进入时内存已有数据；直接冷进（如转发）才拉取
		if (daily.length === 0) {
			weatherManager
				.init(false)
				.then(() => setDaily(weatherManager.getDailyForecast()))
				.catch((err) => setError(err.weatherUnavailable ? err.message : "预报加载失败"))
				.finally(() => setLoading(false));
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const min = Math.min(...daily.map((d) => d.tempMin ?? Infinity));
	const max = Math.max(...daily.map((d) => d.tempMax ?? -Infinity));
	const range = Math.max(max - min, 1);

	return (
		<SafeAreaView>
			<View className="uniform-page-header">
				<AtIcon value="arrow-left" color="#ffffff" onClick={() => Taro.navigateBack()} />
				<HeadStatus text="15 日预报" />
			</View>

			{loading ? (
				<Loading />
			) : daily.length === 0 ? (
				<View className="fc-empty">
					<Text className="fc-empty-text">{error || "暂无预报数据"}</Text>
				</View>
			) : (
				<ScrollView scrollY className="fc-page">
					<View className="fc-card">
						{daily.map((item, idx) => {
							const left = item.tempMin != null ? ((item.tempMin - min) / range) * 100 : 0;
							const width =
								item.tempMin != null && item.tempMax != null
									? Math.max(((item.tempMax - item.tempMin) / range) * 100, 4)
									: 0;
							const descWind = [
								item.weatherDescription,
								item.windScale ? `${item.windScale}级` : "",
							]
								.filter(Boolean)
								.join(" · ");
							return (
								<View className={`fc-row ${idx === 0 ? "is-first" : ""}`} key={item.time || idx}>
									<View className="fc-date">
										<Text className="fc-day">{getDayLabel(item.time)}</Text>
										<Text className="fc-sub">{formatDate(item.time)}</Text>
									</View>
									<WxIcon code={item.weatherCode} className="fc-icon" />
									<Text className="fc-desc">{descWind || "--"}</Text>
									<Text className="fc-min">
										{item.tempMin != null ? `${Math.round(item.tempMin)}°` : "--"}
									</Text>
									<View className="fc-track">
										<View className="fc-fill" style={{ left: `${left}%`, width: `${width}%` }} />
									</View>
									<Text className="fc-max">
										{item.tempMax != null ? `${Math.round(item.tempMax)}°` : "--"}
									</Text>
								</View>
							);
						})}
					</View>
					<View className="fc-footer">
						<Text className="fc-footer-text">天气数据由和风天气提供</Text>
					</View>
				</ScrollView>
			)}
		</SafeAreaView>
	);
}
