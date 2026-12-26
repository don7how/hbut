// components/CourseInfoModal.jsx
// 课程详情：底部毛玻璃弹层（与添加课程弹层同一设计语言）。
// 课程色体现在左侧圆角徽标和标签底色上，取自 app.css 的 .course-tone-N 色板。
import { View, Text, ScrollView } from "@tarojs/components";
import { MaterialCommunityIcons } from "taro-icons";
import { COURSE_TONE_COUNT } from "../utils/getHashCode";
import "./CourseInfoModal.css";

const WEEKDAY_CN = ["", "一", "二", "三", "四", "五", "六", "日"];

function weekdayLabel(weekDay) {
	const n = Number(weekDay);
	if (n >= 1 && n <= 7) return `星期${WEEKDAY_CN[n]}`;
	return weekDay ? `星期${weekDay}` : "";
}

function val(v) {
	return v && v !== "undefined" ? v : "未知";
}

export default function CourseInfoModal({ visible, course, onClose }) {
	if (!visible || !course) return null;

	const tone =
		Number.isInteger(course.tone) && course.tone >= 0 && course.tone < COURSE_TONE_COUNT
			? course.tone
			: 0;
	const tags = [weekdayLabel(course.weekDay)];
	if (course.periods) tags.push(`第 ${course.periods} 节`);

	const rows = [
		{ icon: "account-outline", label: "教师", value: course.teacher },
		{ icon: "map-marker-outline", label: "教室", value: course.room },
		{ icon: "calendar-range", label: "周次", value: course.weeks },
		{ icon: "bookmark-outline", label: "课程性质", value: course.kcxz },
		{ icon: "star-outline", label: "学分", value: course.xf },
		{ icon: "account-group-outline", label: "教学班", value: course.jxbzc },
	];

	return (
		<View className="ci-mask" onClick={onClose}>
			<View
				className={`ci-sheet course-tone-${tone}`}
				onClick={(e) => e.stopPropagation()}
			>
				<View className="ci-handle" />
				<View className="ci-head">
					<View className="ci-badge">
						<MaterialCommunityIcons
							name="book-open-variant"
							size={20}
							color="#ffffff"
						/>
					</View>
					<View className="ci-head-main">
						<Text className="ci-name">{val(course.name)}</Text>
						<View className="ci-tags">
							{tags.map((t) => (
								<Text className="ci-tag" key={t}>
									{t}
								</Text>
							))}
						</View>
					</View>
					<View className="ci-close" onClick={onClose}>
						<MaterialCommunityIcons
							name="close"
							size={18}
							color="#8899aa"
						/>
					</View>
				</View>

				<ScrollView scrollY className="ci-body">
					<View className="ci-content">
						{rows.map((row) => (
							<View className="ci-row" key={row.label}>
								<View className="ci-row-icon">
									<MaterialCommunityIcons
										name={row.icon}
										size={18}
										color="#47a5fd"
									/>
								</View>
								<Text className="ci-row-label">{row.label}</Text>
								<Text className="ci-row-value">
									{val(row.value)}
								</Text>
							</View>
						))}
					</View>
				</ScrollView>
			</View>
		</View>
	);
}
