import { useState, useEffect, useCallback, useRef } from "react";
import { View, Swiper, SwiperItem, ScrollView, Text } from "@tarojs/components";
import Taro, { useRouter, useDidShow, usePullDownRefresh } from "@tarojs/taro";
import SafeAreaView from "../../components/SafeAreaView";
import CourseHeader from "../../components/CourseHeader";
import WeekHeader from "../../components/WeekHeader";
import TimeColumn from "../../components/TimeColumn";
import CourseGrid from "../../components/CourseGrid";
import Loading from "../../components/Loading";
import CourseInfoModal from "../../components/CourseInfoModal";
import PracticeCard from "../../components/PracticeCard";
import {
	getCurrentWeek,
	getAllWeek,
	getAllSchedule,
	getTimeTable,
	getSemesterList,
	getExtroInfo,
} from "../../service";
import { getToneFromName } from "../../utils/getHashCode";
import { MaterialCommunityIcons } from "taro-icons";
import { addSchedule, getCustomCourses } from "../../service/AddSchedule";
import userManager from "../../service/userInfo";
import runtimeLogger from "../../utils/runtimeLogger";
import useShare from "../../utils/useShare";
import "./index.css";

export default function Index() {
	const router = useRouter();
	const currentPath = router.path.split("?")[0];
	useShare();

	const [isLoggedIn, setIsLoggedIn] = useState(null);
	const [semesterList, setSemesterList] = useState([]);
	const [currentSemester, setCurrentSemester] = useState(null);
	const [currentWeek, setCurrentWeek] = useState(null);
	const [actualWeek, setActualWeek] = useState(null);
	const [weekList, setWeekList] = useState([]);
	const [weekDataList, setWeekDataList] = useState([]);
	const [currentIndex, setCurrentIndex] = useState(0);
	const [timeTable, setTimeTable] = useState([]);
	const [courses, setCourses] = useState([]);
	const [loading, setLoading] = useState(true);
	const [weeksData, setWeeksData] = useState({});
	// 周次条迷你预览：{周次: 35格布尔数组}，7天(一~日)×5段(每2节一段，晚上算一段)
	const [weekPreviews, setWeekPreviews] = useState({});
	const [modalVisible, setModalVisible] = useState(false);
	const [currentCourse, setCurrentCourse] = useState(null);
	const [weeksDataReady, setWeeksDataReady] = useState(false);
	const [practiceData, setPracticeData] = useState([]);
	const [isTimeout, setIsTimeout] = useState(false);
	const [scheduleUnpublished, setScheduleUnpublished] = useState(false); // 教务尚未发布课表
	const timeoutRef = useRef(null);

	// 学期选择器显示控制

	// 打开课程详情弹窗
	const openModal = useCallback((course) => {
		setCurrentCourse(course);
		setModalVisible(true);
	}, []);

	// 关闭课程详情弹窗
	const closeModal = useCallback(() => {
		setModalVisible(false);
		setCurrentCourse(null);
		setPracticeData([]);
	}, []);

	const handleSemesterChange = useCallback(
		(selectedSemester) => {
			if (selectedSemester && selectedSemester !== currentSemester) {
				setCurrentSemester(selectedSemester);
			}
		},
		[currentSemester],
	);
	// 重置课程数据
	const resetCourseData = useCallback(() => {
		setCurrentSemester(null);
		setCurrentWeek(null);
		setActualWeek(null);
		setWeekList([]);
		setCurrentIndex(0);
		setTimeTable([]);
		setCourses([]);
		setLoading(true);
		setWeeksData({});
		setWeekPreviews({});
		setWeekDataList([]);
		setModalVisible(false);
		setCurrentCourse(null);
	}, []);

	// 刷新课表
	const refreshCourseData = useCallback(
		async (forceRefresh = false) => {
			if (!isLoggedIn || !currentSemester) {
				Taro.showToast({ title: "请先登录", icon: "none" });
				return;
			}
			setLoading(true);
			let hasError = false;
			try {
				const [scheduleResult, timeResult, extroResult] = await Promise.allSettled([
					getAllSchedule(forceRefresh, currentSemester),
					getTimeTable(currentSemester),
					getExtroInfo(currentSemester, forceRefresh),
				]);

				if (scheduleResult.status === "fulfilled") {
					setCourses([
						...(scheduleResult.value || []),
						...getCustomCourses(currentSemester),
					]);
				} else {
					runtimeLogger.error("Course", "刷新课表失败", scheduleResult.reason);
					hasError = true;
				}

				if (timeResult.status === "fulfilled") {
					setTimeTable(timeResult.value || []);
				} else {
					runtimeLogger.error("Course", "刷新时间表失败", timeResult.reason);
					hasError = true;
				}

				if (extroResult.status === "fulfilled") {
					setPracticeData(extroResult.value || []);
				} else {
					runtimeLogger.error("Course", "刷新备注信息失败", extroResult.reason);
					hasError = true;
				}

				if (hasError) {
					Taro.showToast({ title: "部分数据刷新失败", icon: "none" });
				}
			} catch (err) {
				runtimeLogger.error("Course", "刷新课表失败", err);
				Taro.showToast({ title: "刷新失败", icon: "none" });
			} finally {
				setLoading(false);
			}
			if (forceRefresh && !hasError) {
				// 等 React 重新渲染、Loading 组件消失后再弹出 toast
				await new Promise((resolve) => setTimeout(resolve, 300));
				Taro.showToast({
					title: "刷新成功",
					icon: "success",
					duration: 1000,
				});
			}
		},
		[isLoggedIn, currentSemester],
	);

	// 添加课程回调（传递给 CourseHeader）
	const handleAddCourseConfirm = useCallback(
		async (schedule) => {
			try {
				addSchedule(currentSemester, schedule);
				Taro.showToast({ title: "添加成功", icon: "success" });
				refreshCourseData(); // 添加后刷新课表
			} catch (err) {
				runtimeLogger.error("Course", "添加课程失败", err);
				Taro.showToast({ title: "添加失败", icon: "none" });
				throw err;
			}
		},
		[refreshCourseData, currentSemester],
	);

	// 检测登录状态
	const checkLoginStatus = useCallback(() => {
		try {
			const loggedIn = userManager.checkLogin();
			if (loggedIn && !isLoggedIn) {
				resetCourseData();
				setIsLoggedIn(true);
			} else if (!loggedIn && isLoggedIn === true) {
				resetCourseData();
				setIsLoggedIn(false);
			} else if (isLoggedIn === null) {
				setIsLoggedIn(loggedIn);
				if (!loggedIn) resetCourseData();
			}
		} catch (error) {
			runtimeLogger.error("Course", "获取登录状态失败", error);
			if (isLoggedIn === true) resetCourseData();
			setIsLoggedIn(false);
		}
	}, [isLoggedIn, resetCourseData]);

	useEffect(() => {
		checkLoginStatus();
	}, [checkLoginStatus]);

	useDidShow(() => {
		checkLoginStatus();
	});

	// 获取学期列表
	useEffect(() => {
		if (!isLoggedIn) return;
		getSemesterList()
			.then((list) => {
				setSemesterList(list);
				if (list && list.length) {
					setCurrentSemester(list[list.length - 1]);
				}
			})
			.catch((err) => {
				console.error("获取学期列表失败", err);
				Taro.showToast({ title: "获取学期失败", icon: "none" });
			});
	}, [isLoggedIn]);

	// 周数据就绪判断
	useEffect(() => {
		if (
			weekList.length &&
			Object.keys(weeksData).length === weekList.length
		) {
			setWeeksDataReady(true);
		} else {
			setWeeksDataReady(false);
		}
	}, [weekList, weeksData]);

	// 获取周次列表
	useEffect(() => {
		if (!isLoggedIn || !currentSemester) return;
		Promise.all([getCurrentWeek(), getAllWeek(currentSemester)])
			.then(([week, weeks]) => {
				// 从对象数组中提取 zc 数字
				const weeksNum = weeks.map((w) => parseInt(w.zc, 10));
				setWeekDataList(weeks);
				const weekNum = parseInt(week, 10);
				let validWeek = weekNum;
				if (!weeksNum.includes(weekNum)) {
					validWeek = weeksNum[0] || 1;
				}
				setWeekList(weeksNum);
				const isCurrentSemester = semesterList.length > 0 && currentSemester === semesterList[semesterList.length - 1];
				setCurrentWeek(isCurrentSemester ? validWeek : (weeksNum[0] || 1));
				setActualWeek(validWeek);
				const idx = weeksNum.indexOf(validWeek);
				setCurrentIndex(idx >= 0 ? idx : 0);
			})
			.catch((err) => {
				console.error("获取周次失败", err);
				setWeekList([]);
			});
	}, [isLoggedIn, currentSemester]);

	// 加载课程和时间表
	useEffect(() => {
		if (!isLoggedIn || !currentSemester) return;
		setLoading(true);
		setScheduleUnpublished(false);
		Promise.allSettled([
			getAllSchedule(false, currentSemester),
			getTimeTable(currentSemester),
		])
			.then(([schedRes, timeRes]) => {
				// 教务尚未发布课表：学期交替期整张课表就是不可用（与选哪个学期无关）→ 显示提示，不当报错、不回退
				const reason = schedRes.reason;
				const unpublished =
					schedRes.status === "rejected" &&
					reason &&
					(String(reason.bizMsg || "").includes("未发布") ||
						String(reason.message || "").includes("未发布"));
				setScheduleUnpublished(unpublished);
				setCourses([
					...(schedRes.status === "fulfilled" ? (schedRes.value || []) : []),
					...getCustomCourses(currentSemester),
				]);
				setTimeTable(timeRes.status === "fulfilled" ? (timeRes.value || []) : []);
				if (schedRes.status === "rejected" && !unpublished) {
					runtimeLogger.error("Course", "获取课表失败", schedRes.reason);
				}
			})
			.finally(() => setLoading(false));
	}, [isLoggedIn, currentSemester]);

	// 获取实践信息（备注）
	useEffect(() => {
		if (!isLoggedIn || !currentSemester) return;
		getExtroInfo(currentSemester)
			.then((data) => setPracticeData(data || []))
			.catch(() => setPracticeData([]));
	}, [isLoggedIn, currentSemester, weekList.length]);

	// 同步 Swiper 索引
	useEffect(() => {
		if (weekList.length && currentWeek) {
			const idx = weekList.indexOf(currentWeek);
			if (idx !== -1 && idx !== currentIndex) {
				setCurrentIndex(idx);
			}
		}
	}, [weekList, currentWeek, currentIndex]);

	// 预处理所有周的课程网格数据
	useEffect(() => {
		if (
			!isLoggedIn ||
			loading ||
			weekList.length === 0 ||
			timeTable.length === 0 ||
			courses.length === 0
		)
			return;
		const periodIndexMap = {};
		timeTable.forEach((item, idx) => {
			periodIndexMap[parseInt(item.jc)] = idx;
		});
		const newData = {};
		const newPreviews = {};
		for (const week of weekList) {
			const weekCourses = courses.filter((course) =>
				course.zcstr?.some((w) => parseInt(w) === parseInt(week)),
			);
			// 迷你预览：列=周一~周日，行=节次段（1-2/3-4/5-6/7-8/第9节起的晚上）
			const cells = new Array(35).fill(false);
			for (const course of weekCourses) {
				const day = parseInt(course.xingqi);
				if (day < 1 || day > 7) continue;
				for (const p of course.djc || []) {
					const pn = parseInt(p);
					if (!pn) continue;
					const unit = pn >= 9 ? 5 : Math.ceil(pn / 2);
					cells[(unit - 1) * 7 + (day - 1)] = true;
				}
			}
			newPreviews[week] = cells;
			const gridItems = weekCourses
				.map((course, idx) => {
					const weekDay = parseInt(course.xingqi);
					const colIndex = weekDay - 1;
					const periods = course.djc.map((p) => parseInt(p));
					if (!periods.length) return null;
					const startPeriod = Math.min(...periods);
					const endPeriod = Math.max(...periods);
					const startRow = periodIndexMap[startPeriod];
					const endRow = periodIndexMap[endPeriod];
					if (startRow === undefined || endRow === undefined)
						return null;
					const rowSpan = endRow - startRow + 1;
					return {
						id: `${course.kcmc}_${course.xingqi}_${startPeriod}_${idx}`,
						name: course.kcmc,
						room: course.croommc,
						teacher: course.tmc,
						col: colIndex,
						row: startRow,
						rowSpan,
						tone: getToneFromName(course.kcmc),
						kcxz: course.kcxz || "未知",
						xf: course.xf || "未知",
						jxbzc: course.jxbzc || "未知",
						weeks: course.zcstr ? course.zcstr.join(",") : "未知",
						periods: course.djc.join(","),
						weekDay: course.xingqi,
					};
				})
				.filter((item) => item !== null);
			newData[week] = gridItems;
		}
		setWeeksData(newData);
		setWeekPreviews(newPreviews);
	}, [isLoggedIn, loading, weekList, timeTable, courses]);

	const handleWeekChange = useCallback(
		(week) => {
			const idx = weekList.indexOf(week);
			if (idx !== -1 && idx !== currentIndex) {
				setCurrentIndex(idx);
				setCurrentWeek(week);
			}
		},
		[weekList, currentIndex],
	);

	const handleBackToCurrentWeek = useCallback(() => {
		if (actualWeek && weekList.length > 0) {
			const idx = weekList.indexOf(actualWeek);
			if (idx !== -1) {
				setCurrentIndex(idx);
				setCurrentWeek(actualWeek);
			}
		}
	}, [actualWeek, weekList]);

	const onSwiperChange = useCallback(
		(e) => {
			const idx = e.detail.current;
			const week = weekList[idx];
			if (week && week !== currentWeek) {
				setCurrentIndex(idx);
				setCurrentWeek(week);
			}
		},
		[weekList, currentWeek],
	);

	// 课表加载超时控制
	useEffect(() => {
		if (loading) {
			setIsTimeout(false);
			timeoutRef.current = setTimeout(() => {
				setIsTimeout(true);
				setLoading(false);
			}, 15000);
		} else {
			if (timeoutRef.current) {
				clearTimeout(timeoutRef.current);
				timeoutRef.current = null;
			}
		}
		return () => {
			if (timeoutRef.current) {
				clearTimeout(timeoutRef.current);
				timeoutRef.current = null;
			}
		};
	}, [loading]);

	usePullDownRefresh(() => {
		refreshCourseData(true).finally(() => {
			Taro.stopPullDownRefresh();
		});
	});

	// 登录状态为空，加载中
	if (isLoggedIn === null) {
		return (
			<SafeAreaView currentPath={currentPath}>
				<Loading />
			</SafeAreaView>
		);
	}

	// 未登录
	if (!isLoggedIn) {
		return (
			<SafeAreaView currentPath={currentPath}>
				<View className="notLoginView">
					<Text className="notLoginText">请先登录!</Text>
				</View>
			</SafeAreaView>
		);
	}

	// 教务尚未发布课表（学期交替期，官网那页同样只剩这个提示）
	if (scheduleUnpublished) {
		return (
			<SafeAreaView currentPath={currentPath}>
				<View className="schedule-empty">
					<View className="schedule-empty-card">
						<Text className="schedule-empty-emoji">😴</Text>
						<Text className="schedule-empty-title">本学期课表暂未发布</Text>
						<Text className="schedule-empty-sub">
							教务系统还没放出课表，过几天再来看看吧~
						</Text>
					</View>
				</View>
			</SafeAreaView>
		);
	}

	// 加载超时
	if (isTimeout) {
		return (
			<SafeAreaView currentPath={currentPath}>
				<View className="notLoginView">
					<Text className="notLoginText">加载超时!</Text>
				</View>
			</SafeAreaView>
		);
	}

	const isLoading =
		loading ||
		!currentSemester ||
		!currentWeek ||
		weekList.length === 0 ||
		timeTable.length === 0;

	if (isLoading) {
		return (
			<SafeAreaView currentPath={currentPath}>
				<Loading />
			</SafeAreaView>
		);
	}

	if (!weeksDataReady) {
		return (
			<SafeAreaView currentPath={currentPath}>
				<Loading text="加载课表数据中..." />
			</SafeAreaView>
		);
	}

	// 行高 132 与 CourseGrid.css 的 grid-auto-rows、TimeSlot.css 的 .time-slot 保持一致
	const swiperHeight = timeTable.length * 132;

	return (
		<SafeAreaView currentPath={currentPath}>
			<CourseHeader
				currentSemester={currentSemester}
				currentWeek={currentWeek}
				actualWeek={actualWeek}
				weekList={weekList}
				weekDataList={weekDataList}
				weekPreviews={weekPreviews}
				onWeekChange={handleWeekChange}
				onRefresh={() => refreshCourseData(true)}
				onAddCourseConfirm={handleAddCourseConfirm}
				semesterList={semesterList} // 新增
				onSemesterChange={handleSemesterChange} // 新增
			/>

			<WeekHeader currentWeek={currentWeek} weekDataList={weekDataList} />
			<ScrollView
				scrollY
				className="outer-scroll"
				showScrollbar={false}
				enhanced
				bounces={false}
			>
				<View className="schedule-row">
					<TimeColumn timeTable={timeTable} />
					<View
						className="swiper-col"
						style={{ height: `${swiperHeight}rpx` }}
					>
						<Swiper
							current={currentIndex}
							onChange={onSwiperChange}
							className="week-swiper"
							circular={false}
							autoplay={false}
							indicatorDots={false}
						>
							{/* 惰性渲染：只挂载当前周 ±1 的网格。全量渲染 20 周 × 上百节点
							    是本页首屏与翻页卡顿的主因；相邻页预渲染保证滑动无白屏。 */}
							{weekList.map((week, idx) => (
								<SwiperItem key={week}>
									{Math.abs(idx - currentIndex) <= 1 ? (
										<CourseGrid
											gridCourses={weeksData[week] || []}
											rowCount={timeTable.length}
											onCardClick={openModal}
										/>
									) : null}
								</SwiperItem>
							))}
						</Swiper>
					</View>
				</View>
				<View className="remark-divider" />
				<View className="remark-row">
					<View className="remark-label">
						<Text>备注</Text>
					</View>
					<View className="remark-content">
						<PracticeCard data={practiceData} />
					</View>
				</View>
			</ScrollView>

			{actualWeek && currentWeek !== actualWeek && semesterList.length > 0 && currentSemester === semesterList[semesterList.length - 1] && (
				<View className="back-to-week" onClick={handleBackToCurrentWeek}>
					{Number(currentWeek) > Number(actualWeek) && (
						<MaterialCommunityIcons
							name="chevron-left"
							size={15}
							color="#47a5fd"
						/>
					)}
					<Text className="back-to-week-text">返回本周</Text>
					{Number(currentWeek) < Number(actualWeek) && (
						<MaterialCommunityIcons
							name="chevron-right"
							size={15}
							color="#47a5fd"
						/>
					)}
				</View>
			)}

			{/* 课程详情弹窗 */}
			<CourseInfoModal
				visible={modalVisible}
				course={currentCourse}
				onClose={closeModal}
			/>
		</SafeAreaView>
	);
}
