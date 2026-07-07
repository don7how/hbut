// src/components/TabBar/index.jsx
import { View, Text } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { AtIcon } from "taro-ui";
import "./TabBar.css";

const TAB_LIST = [
	{
		pagePath: "/pages/index/index",
		text: "首页",
		iconClass: "home",
	},
	{ pagePath: "/pages/course/index", text: "课程", iconClass: "calendar" },
	{ pagePath: "/pages/user/index", text: "我的", iconClass: "user" },
];

export default function TabBar({ currentPath }) {
	if (!currentPath) {
		//判断是否有传入currentPath
		return null;
	}
	// 根据外部传入的 currentPath 计算高亮索引
	const selectedIndex = TAB_LIST.findIndex(
		(item) => item.pagePath === currentPath,
	);

	const switchTab = (index, pagePath) => {
		if (selectedIndex === index) return;
		Taro.switchTab({ url: pagePath });
	};

	return (
		<View className="tab-bar">
			{TAB_LIST.map((item, index) => (
				<View
					key={index}
					className="tab-bar-item"
					onClick={() => switchTab(index, item.pagePath)}
				>
					<AtIcon
						value={item.iconClass}
						className="tab-bar-icon"
						color={
							selectedIndex === index
								? "var(--tab-active, #47a5fd)"
								: "var(--tab-inactive, #2c3e50)"
						}
					/>
					{/* <View
						className={`${item.iconClass} tab-bar-icon`}
						style={{
							color:
								selectedIndex === index
									? "var(--tab-active, #47a5fd)"
									: "var(--tab-inactive, #2c3e50)",
						}}
					/> */}
					<Text
						className="tab-bar-text"
						style={{
							color:
								selectedIndex === index
									? "var(--tab-active, #47a5fd)"
									: "var(--tab-inactive, #2c3e50)",
						}}
					>
						{item.text}
					</Text>
				</View>
			))}
		</View>
	);
}
