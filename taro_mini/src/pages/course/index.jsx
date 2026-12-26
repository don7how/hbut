import { useState, useEffect, useCallback, useRef } from "react";
import { View, Swiper, SwiperItem, ScrollView, Text, Button } from "@tarojs/components";
import Taro, { useRouter, useDidShow, useDidHide, usePullDownRefresh } from "@tarojs/taro";
import SafeAreaView from "../../components/SafeAreaView";
import CourseHeader from "../../components/CourseHeader";
import WeekHeader from "../../components/WeekHeader";
import TimeColumn from "../../components/TimeColumn";
import CourseGrid from "../../components/CourseGrid";
import Loading from "../../components/Loading";
import CourseInfoModal from "../../components/CourseInfoModal";
import PracticeCard from "../../components/PracticeCard";
import { loadCourseSemesters, loadCourseData } from "../../service/courseData";
import { getCachedCourse } from "../../service/courseCache";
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
	const [loadError, setLoadError] = useState("");
	const [cacheNotice, setCacheNotice] = useState("");
	const [reload, setReload] = useState(0);
	const [scheduleUnpublished, setScheduleUnpublished] = useState(false); // 教务尚未发布课表
	const generation = useRef(0);
	const hidden = useRef(false);
	const shownAccount = useRef("");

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
		setSemesterList([]);
		setPracticeData([]);
		setLoadError("");
		setCacheNotice("");
		setScheduleUnpublished(false);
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

	const applyCourseData = useCallback((data) => {
        const weeks = data.weeks.map((w) => Number(w.zc));
        const latest = data.semester === data.semesterList[data.semesterList.length - 1];
        const week = weeks.includes(Number(data.currentWeek)) ? Number(data.currentWeek) : weeks[0];
        setWeekDataList(data.weeks);
        setWeekList(weeks);
        setCurrentWeek(latest ? week : weeks[0]);
        setActualWeek(latest ? week : null);
        setCurrentIndex(latest ? Math.max(0, weeks.indexOf(week)) : 0);
        setTimeTable(data.timeTable);
        setCourses([...data.courses, ...getCustomCourses(data.semester)]);
        setPracticeData(data.practiceData || []);
        setLoading(false);
    }, []);

    const refreshCourseData = useCallback(async (forceRefresh = true) => {
        if (!isLoggedIn || !currentSemester || hidden.current) return;
        const version = ++generation.current;
        const cached = getCachedCourse(currentSemester);
        setLoadError("");
        setScheduleUnpublished(false);
        if (cached) {
            applyCourseData(cached);
            setCacheNotice("正在显示缓存课表，更新中…");
        } else {
            setLoading(true);
            setWeeksData({});
            setWeekPreviews({});
        }
        try {
            const data = await loadCourseData(currentSemester, semesterList, forceRefresh);
            if (version !== generation.current || hidden.current) return;
            applyCourseData(data);
            setCacheNotice(data.stale ? `更新失败，显示旧课表（${new Date(data.savedAt).toLocaleDateString()}）` :
                data.partial ? "课表已更新，部分周次或备注信息暂不可用" : "");
        } catch (error) {
            if (version !== generation.current || hidden.current || error.cancelled) return;
            setScheduleUnpublished(String(error.bizMsg || error.message).includes("未发布"));
            setLoadError(error.sessionExpired ? "登录已过期，请重新登录；暂无本学期缓存" : (error.message || "加载失败，请重试"));
            if (error.accessDenied) runtimeLogger.warn("Course", "教务系统拒绝访问课表");
            else if (!error.sessionExpired) runtimeLogger.error("Course", "获取课表失败", error);
        } finally {
            if (version === generation.current && !hidden.current) setLoading(false);
        }
    }, [isLoggedIn, currentSemester, semesterList, applyCourseData]);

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
			const account = userManager.getAccount().stuId;
			if (loggedIn && (!isLoggedIn || shownAccount.current !== account)) {
				shownAccount.current = account;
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
        const wasHidden = hidden.current;
        hidden.current = false;
        checkLoginStatus();
        if (wasHidden) setReload((n) => n + 1);
    });
    useDidHide(() => {
        hidden.current = true;
        generation.current += 1;
    });
    useEffect(() => () => { generation.current += 1; }, []);

    // 冷启动先恢复完整快照；学期接口断网时仍能选择、打开旧课表。
    useEffect(() => {
        if (!isLoggedIn || hidden.current) return;
        let active = true;
        const cached = getCachedCourse();
        if (cached) {
            setSemesterList((previous) => JSON.stringify(previous) === JSON.stringify(cached.semesterList) ? previous : cached.semesterList);
            setCurrentSemester((value) => value || cached.semester);
        }
        loadCourseSemesters().then(({ list }) => {
            if (!active || hidden.current) return;
            setSemesterList((previous) => JSON.stringify(previous) === JSON.stringify(list) ? previous : list);
            setCurrentSemester((value) => list.includes(value) ? value : list[list.length - 1]);
        }).catch((error) => {
            if (!active || hidden.current || error.cancelled) return;
            setLoadError(error.message || "获取学期失败，请重试");
            setLoading(false);
        });
        return () => { active = false; };
    }, [isLoggedIn, reload]);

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

	useEffect(() => {
        refreshCourseData(true);
        return () => { generation.current += 1; };
    }, [refreshCourseData, reload]);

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
			timeTable.length === 0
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

	const retryLoad = () => {
        setLoadError("");
        setScheduleUnpublished(false);
        setLoading(true);
        setReload((n) => n + 1);
    };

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

	if (loadError || scheduleUnpublished) {
        return (
            <SafeAreaView currentPath={currentPath}>
                <View className="notLoginView">
                    <Text className="notLoginText">{scheduleUnpublished ? "本学期课表暂未发布，且无缓存可用" : loadError}</Text>
                    <Button onClick={retryLoad}>重试</Button>
                    <Button onClick={() => Taro.navigateTo({ url: "/modules/pages/login/index" })}>重新登录</Button>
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
            {cacheNotice && (
                <View style={{ padding: "10px", fontSize: "13px", color: "var(--color-text, #2c3e50)" }}>
                    <Text>{cacheNotice}</Text>
                </View>
            )}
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
