import { View } from "@tarojs/components";
import { getSafeArea } from "../service/safeArea";
import { useState, useEffect, useRef } from "react";
import Taro, { useDidHide } from "@tarojs/taro";
import { currentPage, cancelPageRequests } from "../utils/requestControl";
import TabBar from "./TabBar";
import { useTheme } from "../utils/theme";

export default function SafeAreaView({ children, currentPath, className, immersiveTop, edgeToEdge }) {
	const owner = useRef(currentPage());
	useDidHide(() => cancelPageRequests(owner.current));
	useEffect(() => () => cancelPageRequests(owner.current), []);
	const [tabBarHeight, setTabBarHeight] = useState(50);
	const safeArea = getSafeArea();
	const { darkMode } = useTheme();

	const getTabBarHeight = () => {
		const query = Taro.createSelectorQuery();
		query.select(".tab-bar").boundingClientRect();
		query.exec((res) => {
			if (res[0]?.height) {
				setTabBarHeight(res[0].height);
			}
		});
	};

	useEffect(() => {
		setTimeout(getTabBarHeight, 100);
		Taro.eventCenter.on("resize", getTabBarHeight);
		return () => {
			Taro.eventCenter.off("resize", getTabBarHeight);
		};
	}, []);

	const bgLight = "linear-gradient(to bottom, #47a5fd 0%, #cce5ff 28%, #f2f5f9 100%)";
	const bgDark = "linear-gradient(to bottom, rgb(26,29,46) 0%, rgb(35,39,64) 100%)";

	return (
		<>
			<View
				className={`${className || ""} safe-area-view${darkMode ? " is-dark" : ""}`}
				style={{
					width: "100%",
					//height: "100%",
					minHeight: "100vh",
					display: "flex",
					flexDirection: "column",
					paddingTop: immersiveTop ? 0 : `${safeArea.top}px`,
					paddingBottom: currentPath
						? `${tabBarHeight}px`
						: `${safeArea.bottom || 0}px`,
					paddingLeft: edgeToEdge ? 0 : "8px",
					paddingRight: edgeToEdge ? 0 : "8px",
					background: darkMode ? bgDark : bgLight,
					boxSizing: "border-box",
				}}
			>
				{children}
				{/* TabBar 必须放在主题容器内：.is-dark 的 token 覆盖靠祖先链生效，
				    放在外面会导致深色模式下 TabBar 始终是浅色（fixed 定位不受 DOM 位置影响布局） */}
				<TabBar currentPath={currentPath} />
			</View>
		</>
	);
}
