// components/AddCourseModal.jsx
// 添加自定义课程：底部毛玻璃弹层。
// 星期 / 节次 / 周次全部为多选 chip：单点切换，手指划过可连续勾选（涂抹式）。
// 智能默认：星期=今天、节次=最早两节、周次=整学期，常见情况只需填课程名。
// 确认时输出「课程对象数组」：每个星期 × 每段连续节次 = 一条课，周次可以不连续。
import { View, Input, ScrollView, Text } from "@tarojs/components";
import { useState, useEffect, useRef } from "react";
import Taro from "@tarojs/taro";
import { MaterialCommunityIcons } from "taro-icons";
import { getTimeTable, getAllWeek } from "../service";
import "./AddCourseModal.css";

const DAY_NAMES = ["一", "二", "三", "四", "五", "六", "日"];
const DAY_VALUES = [1, 2, 3, 4, 5, 6, 7];

/** 今天是周几（1=周一 … 7=周日） */
function todayWeekDay() {
	const d = new Date().getDay();
	return d === 0 ? 7 : d;
}

/** 把升序数组切成若干连续段：[1,2,5,6] → [[1,2],[5,6]] */
function splitRuns(sorted) {
	const runs = [];
	let cur = [];
	for (const v of sorted) {
		if (cur.length && v !== cur[cur.length - 1] + 1) {
			runs.push(cur);
			cur = [];
		}
		cur.push(v);
	}
	if (cur.length) runs.push(cur);
	return runs;
}

export default function AddCourseModal({
	visible,
	onClose,
	onConfirm,
	semester,
}) {
	const [form, setForm] = useState({ kcmc: "", teacher: "", classroom: "" });
	const [days, setDays] = useState([todayWeekDay()]);
	const [jcSel, setJcSel] = useState([]);
	const [weekSel, setWeekSel] = useState([]);
	const [nameError, setNameError] = useState(false);
	const [weekList, setWeekList] = useState([]);
	const [jcOptions, setJcOptions] = useState([]);
	const [submitting, setSubmitting] = useState(false);
	// 涂抹手势状态：不进 state（touchmove 高频触发，走 ref 避免闭包过期）
	const paintRef = useRef(null);

	// 打开时拉取节次/周次（页面已加载过，基本是缓存直出），并给出默认选择
	useEffect(() => {
		if (visible && semester) {
			Promise.all([getAllWeek(semester), getTimeTable(semester)])
				.then(([weeks, timeTable]) => {
					const wl = weeks.map((item) => Number(item.zc));
					const jc = timeTable.map((item) => Number(item.jc));
					setWeekList(wl);
					setJcOptions(jc);
					setJcSel(jc.slice(0, 2));
					setWeekSel([...wl]);
				})
				.catch((err) => {
					console.error("获取弹窗数据失败", err);
				});
		}
	}, [visible, semester]);

	// 每次打开时重置表单
	useEffect(() => {
		if (visible) {
			setForm({ kcmc: "", teacher: "", classroom: "" });
			setDays([todayWeekDay()]);
			setJcSel([]);
			setWeekSel([]);
			setNameError(false);
			setSubmitting(false);
			paintRef.current = null;
		}
	}, [visible]);

	const handleField = (field, value) => {
		setForm((prev) => ({ ...prev, [field]: value }));
		if (field === "kcmc" && nameError) setNameError(false);
	};

	const setterOf = (field) =>
		field === "day" ? setDays : field === "jc" ? setJcSel : setWeekSel;

	const applyChip = (field, value, target) => {
		setterOf(field)((prev) => {
			const has = prev.includes(value);
			if (target && !has) return [...prev, value];
			if (!target && has) return prev.filter((v) => v !== value);
			return prev;
		});
	};

	// —— 涂抹式多选 ——
	// 按下：先切换按下的格子，并以它的新状态作为整次滑动的目标状态；
	// 同时异步量取本组所有格子的位置（滑动期间弹层不滚动，位置不会失效）。
	const startPaint = (field, values, selected, index) => {
		const target = !selected.includes(values[index]);
		applyChip(field, values[index], target);
		paintRef.current = { field, values, target, last: index, rects: null };
		Taro.createSelectorQuery()
			.selectAll(`.acm-grid-${field} .acm-chip`)
			.boundingClientRect()
			.exec((res) => {
				const rects = res && res[0];
				const p = paintRef.current;
				if (
					p &&
					p.field === field &&
					rects &&
					rects.length === values.length
				) {
					p.rects = rects;
				}
			});
	};

	// 滑动：找到手指所在格子，把上次位置到当前位置之间的格子一并刷成目标状态
	// （快速滑动时 touchmove 会跳格，按区间补齐才不会漏）
	const movePaint = (e) => {
		const p = paintRef.current;
		if (!p || !p.rects) return;
		const t =
			(e.touches && e.touches[0]) ||
			(e.changedTouches && e.changedTouches[0]);
		if (!t) return;
		let idx = -1;
		for (let i = 0; i < p.rects.length; i++) {
			const r = p.rects[i];
			if (
				t.clientX >= r.left &&
				t.clientX <= r.right &&
				t.clientY >= r.top &&
				t.clientY <= r.bottom
			) {
				idx = i;
				break;
			}
		}
		if (idx === -1 || idx === p.last) return;
		const from = Math.min(p.last, idx);
		const to = Math.max(p.last, idx);
		for (let i = from; i <= to; i++) applyChip(p.field, p.values[i], p.target);
		p.last = idx;
	};

	const endPaint = () => {
		paintRef.current = null;
	};

	// catchMove：手指在格子区滑动时不让底下的 ScrollView 跟着滚
	const renderChips = (field, values, selected, cols, labelOf) => (
		<View
			className={`acm-chips acm-cols-${cols} acm-grid-${field}`}
			catchMove
			onTouchMove={movePaint}
			onTouchEnd={endPaint}
			onTouchCancel={endPaint}
		>
			{values.map((v, i) => (
				<View
					key={v}
					className={`acm-chip ${selected.includes(v) ? "is-active" : ""}`}
					onTouchStart={() => startPaint(field, values, selected, i)}
				>
					<Text className="acm-chip-text">
						{labelOf ? labelOf(v) : v}
					</Text>
				</View>
			))}
		</View>
	);

	const handleConfirm = async () => {
		const name = form.kcmc.trim();
		if (!name) {
			setNameError(true);
			Taro.showToast({ title: "请填写课程名称", icon: "none" });
			return;
		}
		if (!days.length) {
			Taro.showToast({ title: "请选择星期", icon: "none" });
			return;
		}
		if (!jcSel.length) {
			Taro.showToast({ title: "请选择节次", icon: "none" });
			return;
		}
		if (!weekSel.length) {
			Taro.showToast({ title: "请选择周次", icon: "none" });
			return;
		}
		if (submitting) return;
		setSubmitting(true);
		try {
			const weeks = [...weekSel].sort((a, b) => a - b);
			const jcRuns = splitRuns([...jcSel].sort((a, b) => a - b));
			const schedules = [];
			for (const day of [...days].sort((a, b) => a - b)) {
				for (const run of jcRuns) {
					schedules.push({
						kcmc: name,
						tmc: form.teacher.trim(),
						croommc: form.classroom.trim(),
						kcxz: "自定义",
						xingqi: day,
						djc: run,
						zcstr: weeks,
					});
				}
			}
			await onConfirm(schedules);
		} catch (err) {
			// 添加失败：父组件已提示，弹窗保持打开供修改
		} finally {
			setSubmitting(false);
		}
	};

	if (!visible) return null;

	return (
		<View className="acm-mask" onClick={onClose}>
			<View className="acm-sheet" onClick={(e) => e.stopPropagation()}>
				<View className="acm-handle" />
				<View className="acm-head">
					<Text className="acm-title">添加课程</Text>
					<View className="acm-close" onClick={onClose}>
						<MaterialCommunityIcons
							name="close"
							size={18}
							color="#8899aa"
						/>
					</View>
				</View>

				<ScrollView scrollY className="acm-body">
					<View className="acm-content">
						<View className="acm-field">
							<Text className="acm-label">
								课程名称<Text className="acm-required"> *</Text>
							</Text>
							<View
								className={`acm-input-box ${nameError ? "is-error" : ""}`}
							>
								<MaterialCommunityIcons
									name="book-open-variant"
									size={17}
									color="#47a5fd"
								/>
								<Input
									className="acm-input"
									placeholder="如：高等数学A"
									placeholderClass="acm-placeholder"
									value={form.kcmc}
									onInput={(e) =>
										handleField("kcmc", e.detail.value)
									}
								/>
							</View>
						</View>

						<View className="acm-field-row">
							<View className="acm-field acm-field-half">
								<Text className="acm-label">教师</Text>
								<View className="acm-input-box">
									<MaterialCommunityIcons
										name="account"
										size={17}
										color="#47a5fd"
									/>
									<Input
										className="acm-input"
										placeholder="选填"
										placeholderClass="acm-placeholder"
										value={form.teacher}
										onInput={(e) =>
											handleField("teacher", e.detail.value)
										}
									/>
								</View>
							</View>
							<View className="acm-field acm-field-half">
								<Text className="acm-label">教室</Text>
								<View className="acm-input-box">
									<MaterialCommunityIcons
										name="map-marker"
										size={17}
										color="#47a5fd"
									/>
									<Input
										className="acm-input"
										placeholder="选填"
										placeholderClass="acm-placeholder"
										value={form.classroom}
										onInput={(e) =>
											handleField("classroom", e.detail.value)
										}
									/>
								</View>
							</View>
						</View>

						<View className="acm-field">
							<Text className="acm-label">星期（可多选）</Text>
							{renderChips(
								"day",
								DAY_VALUES,
								days,
								7,
								(v) => DAY_NAMES[v - 1],
							)}
						</View>

						<View className="acm-field">
							<Text className="acm-label">节次（可多选）</Text>
							{renderChips("jc", jcOptions, jcSel, 6)}
						</View>

						<View className="acm-field">
							<View className="acm-label-row">
								<Text className="acm-label">周次（可多选）</Text>
								<View className="acm-presets">
									<Text
										className="acm-preset"
										onClick={() => setWeekSel([...weekList])}
									>
										全选
									</Text>
									<Text
										className="acm-preset"
										onClick={() =>
											setWeekSel(
												weekList.filter((w) => w % 2 === 1),
											)
										}
									>
										单周
									</Text>
									<Text
										className="acm-preset"
										onClick={() =>
											setWeekSel(
												weekList.filter((w) => w % 2 === 0),
											)
										}
									>
										双周
									</Text>
								</View>
							</View>
							{renderChips("week", weekList, weekSel, 6)}
						</View>

						<View className="acm-hint">
							<MaterialCommunityIcons
								name="gesture-swipe-horizontal"
								size={12}
								color="#b0bec5"
							/>
							<Text className="acm-hint-text">
								点按或滑动均可多选 · 课程仅保存在本机
							</Text>
						</View>
					</View>
				</ScrollView>

				<View className="acm-footer">
					<View
						className={`acm-submit ${submitting ? "is-loading" : ""}`}
						onClick={handleConfirm}
					>
						<Text>{submitting ? "添加中…" : "添加课程"}</Text>
					</View>
				</View>
			</View>
		</View>
	);
}
