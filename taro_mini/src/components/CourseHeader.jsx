// components/CourseHeader.jsx
import { View, Text, ScrollView } from "@tarojs/components";
import { useState } from "react";
import { AtIcon } from "taro-ui";
import { MaterialCommunityIcons } from "taro-icons";
import AddCourseModal from "./AddCourseModal";
import Dropdown from "./Dropdown";
import { useTheme } from "../utils/theme";
import "./CourseHeader.css";

// 周次 chip 迷你预览的空占位（7天×5段）
const EMPTY_PREVIEW = new Array(35).fill(false);

// 数字周次 → 中文（1→一 … 21→二十一），周次条上显示「第X周」
const CN_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
function weekCn(n) {
	const num = Number(n);
	if (!Number.isInteger(num) || num <= 0 || num >= 100) return String(n);
	if (num < 10) return CN_DIGITS[num];
	const tens = Math.floor(num / 10);
	const ones = num % 10;
	return `${tens > 1 ? CN_DIGITS[tens] : ""}十${ones ? CN_DIGITS[ones] : ""}`;
}

export default function CourseHeader({
	currentSemester,
	currentWeek,
	actualWeek,
	weekList = [],
	weekDataList = [],
	weekPreviews = {}, // {周次: 25格布尔数组}，见 course/index.jsx
	onWeekChange,
	onRefresh,
	onAddCourseConfirm, // 添加课程确认回调，接收 schedule 对象，返回 Promise
	semesterList = [], // 学期列表
	onSemesterChange, // 学期切换回调
}) {
	const [weekOpen, setWeekOpen] = useState(false);
	const [showFunctionMenu, setShowFunctionMenu] = useState(false);
	const [showAddModal, setShowAddModal] = useState(false);
	const { darkMode } = useTheme();
	// 无容器：图标/箭头直接在渐变上。浅色按渐变最深处 #47a5fd 验证：
	// 文字/图标 #22303f = 5.2:1，箭头 #364a5e = 3.5:1；深色 #e4e6f0 / #8890b0 ≥ 4.6:1
	const inkColor = darkMode ? "#e4e6f0" : "#22303f";
	const arrowColor = darkMode ? "#8890b0" : "#364a5e";

	const handleSelectWeek = (week) => {
		setWeekOpen(false);
		onWeekChange?.(week);
	};

	const handleFunctionClick = (funcName) => {
		if (funcName === "刷新课表") onRefresh?.();
		else if (funcName === "添加课程") setShowAddModal(true);
		setShowFunctionMenu(false);
	};

	const handleAddCourse = async (schedule) => {
		if (onAddCourseConfirm) {
			// 失败会抛错（弹窗保持打开供修改），成功才走到关闭
			await onAddCourseConfirm(schedule);
		}
		setShowAddModal(false);
	};


	return (
		<>
			<View className="course-header">
				{/* 功能菜单入口 */}
				<View
					className="ch-icon-btn"
					onClick={() => setShowFunctionMenu(true)}
				>
					<MaterialCommunityIcons name="menu" size={22} color={inkColor} />
				</View>

				{/* 学期选择：复用统一底部弹层 */}
				<Dropdown
					options={semesterList}
					value={semesterList.indexOf(currentSemester)}
					title="选择学期"
					onChange={(idx) => onSemesterChange?.(semesterList[idx])}
				>
					<View className="ch-pill ch-semester">
						<Text className="ch-pill-text">
							{currentSemester ?? "选择学期"}
						</Text>
						<AtIcon value="chevron-down" size={14} color={arrowColor} />
					</View>
				</Dropdown>

				{/* 周次切换：点击下展横向选择条 */}
				<View
					className={`ch-pill ch-week ${weekOpen ? "is-open" : ""}`}
					onClick={() => setWeekOpen((o) => !o)}
				>
					<Text className="ch-pill-text">第 {currentWeek ?? "?"} 周</Text>
					<AtIcon
						value="chevron-down"
						size={14}
						color={arrowColor}
						className="ch-week-arrow"
					/>
				</View>
			</View>

			{/* 横向滑动的周次选择条 */}
			{weekOpen && weekList.length > 0 && (
				<View className="week-strip">
					<ScrollView
						scrollX
						enhanced
						showScrollbar={false}
						className="week-strip-scroll"
						scrollIntoView={`wkchip-${currentWeek}`}
					>
						<View className="week-strip-inner">
							{weekList.map((week) => {
								const active =
									Number(week) === Number(currentWeek);
								const isNow =
									actualWeek &&
									Number(week) === Number(actualWeek);
								const cells =
									weekPreviews[week] || EMPTY_PREVIEW;
								return (
									<View
										key={week}
										id={`wkchip-${week}`}
										className={`week-chip ${active ? "is-active" : ""}`}
										onClick={() => handleSelectWeek(week)}
									>
										{isNow && !active && (
											<View className="week-chip-dot" />
										)}
										<View className="week-mini-grid">
											{cells.map((on, i) => (
												<View
													key={i}
													className={`week-mini-cell ${on ? "has-class" : ""}`}
												/>
											))}
										</View>
										<Text className="week-chip-label">
											第{weekCn(week)}周
										</Text>
									</View>
								);
							})}
						</View>
					</ScrollView>
				</View>
			)}

			{/* 功能菜单 */}
			{showFunctionMenu && (
				<View
					className="menu-mask"
					onClick={() => setShowFunctionMenu(false)}
				>
					<View
						className="menu-popup"
						onClick={(e) => e.stopPropagation()}
					>
						{[
							{ func: "刷新课表", icon: "refresh" },
							{ func: "添加课程", icon: "plus-circle-outline" },
						].map((item, index) => (
							<View
								key={index}
								className="menu-item"
								onClick={() => handleFunctionClick(item.func)}
							>
								<View className="menu-item-icon">
									<MaterialCommunityIcons
										name={item.icon}
										size={20}
										color="#47a5fd"
									/>
								</View>
								<Text className="menu-text">{item.func}</Text>
							</View>
						))}
					</View>
				</View>
			)}

			{/* 添加课程弹窗 */}
			<AddCourseModal
				visible={showAddModal}
				onClose={() => setShowAddModal(false)}
				onConfirm={handleAddCourse}
				semester={currentSemester}
			/>
		</>
	);
}
