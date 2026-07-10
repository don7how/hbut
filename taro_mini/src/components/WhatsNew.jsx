// 更新公告弹层：新版本首次打开时展示更新内容，点「我知道了」后本版本不再弹出。
// 需渲染在 SafeAreaView 内（深色模式 .is-dark token 覆盖依赖祖先链）。
import { useState, useEffect } from "react";
import { View, Text } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { CHANGELOG, LATEST_VERSION } from "../config/changelog";
import "./WhatsNew.css";

const SEEN_KEY = "whatsnew_seen_version";

export default function WhatsNew() {
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		try {
			if (Taro.getStorageSync(SEEN_KEY) !== LATEST_VERSION) {
				setVisible(true);
			}
		} catch (e) {
			// 存储不可用时宁可不弹，也不反复打扰
		}
	}, []);

	const close = () => {
		setVisible(false);
		try {
			Taro.setStorageSync(SEEN_KEY, LATEST_VERSION);
		} catch (e) {
			/* 记录失败下次会再弹一次，可接受 */
		}
	};

	if (!visible) return null;

	const { version, date, items } = CHANGELOG[0];

	return (
		<View className="wn-mask" onClick={close} catchMove>
			<View className="wn-card" onClick={(e) => e.stopPropagation()}>
				<View className="wn-head">
					<Text className="wn-title">更新啦</Text>
					<Text className="wn-version">
						v{version} · {date}
					</Text>
				</View>

				<View className="wn-list">
					{items.map((item, i) => (
						<View className="wn-item" key={i}>
							<View className="wn-item-dot" />
							<Text className="wn-item-text">{item}</Text>
						</View>
					))}
				</View>

				<View className="wn-btn" onClick={close}>
					<Text className="wn-btn-text">我知道了</Text>
				</View>
			</View>
		</View>
	);
}
