import { useState, useEffect, useCallback, useMemo } from "react";
import { View, Text, ScrollView } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import SafeAreaView from "../../../components/SafeAreaView";
import useShare from "../../../utils/useShare";
import Loading from "../../../components/Loading";
import { getTeachBuilding, getTeachBuildingCategory } from "../../../service/hbut/getTeachBuilding";
import { getAllWeek } from "../../../service/hbut/GetAllWeek";
import { getTimeTable } from "../../../service/hbut/GetTimeTable";
import { getEmptyRoom } from "../../../service/hbut/getEmptyClassRoom";
import { getCurrentWeek } from "../../../service/hbut/CurrentWeek";
import { getSemesterList } from "../../../service/hbut/CurrentSemester";
import { getToneFromName } from "../../../utils/getHashCode";
import userManager from "../../../service/userInfo";
import { AtIcon } from "taro-ui";
import HeadStatus from "../../../components/HeadStatus"
import Dropdown, { FilterBar } from "../../../components/Dropdown";
import "./index.scss";

const WEEKDAY_OPTIONS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

function getTodayWeekday() {
  const day = new Date().getDay();
  return day === 0 ? 7 : day;
}

function RoomFilters({ buildingNames, weekOptions, sectionOptions, selected, onChange, onSearch }) {
  const weekLabels = weekOptions.map((w) => `第${w}周`);
  const sectionLabels = sectionOptions.map((n) => `第${n}节`);

  return (
    <FilterBar>
      <Dropdown
        label="教学楼"
        title="选择教学楼"
        options={buildingNames}
        value={selected.building}
        placeholder="全部"
        onChange={(v) => onChange("building", v)}
      />
      <Dropdown
        label="周次"
        title="选择周次"
        options={weekLabels}
        value={selected.week}
        placeholder="加载中"
        onChange={(v) => onChange("week", v)}
      />
      <Dropdown
        label="星期"
        title="选择星期"
        options={WEEKDAY_OPTIONS}
        value={selected.weekday}
        onChange={(v) => onChange("weekday", v)}
      />
      <Dropdown
        label="开始节次"
        title="开始节次"
        options={sectionLabels}
        value={selected.section[0]}
        placeholder="加载中"
        onChange={(v) => onChange("section", [v, Math.max(v, selected.section[1])])}
      />
      <Dropdown
        label="结束节次"
        title="结束节次"
        options={sectionLabels}
        value={selected.section[1]}
        placeholder="加载中"
        onChange={(v) => onChange("section", [Math.min(selected.section[0], v), v])}
      />
      <View className="search-btn" onClick={onSearch}>
		<AtIcon value="search" size={20} color="#fff" className="search-icon"/>
        <Text className="search-text">查询</Text>
      </View>
    </FilterBar>
  );
}

function RoomCard({ room, typeName }) {
  // 复用课程色板 .course-tone-N（app.css，含深色配对），不再内联浅色 hex
  const tone = getToneFromName(typeName || room.jslx || "默认");

  return (
    <View className="room-card">
      <View className="room-card-left">
        <Text className="room-name">{room.jsmc}</Text>
        <Text className="room-info">教学楼：{room.jxlmc}</Text>
        <Text className="room-seats">座位数：{room.maxvolume}</Text>
      </View>
      <Text className={`room-type course-tone-${tone}`}>
        {typeName || "-"}
      </Text>
    </View>
  );
}

export default function Index() {
  useShare({ title: "湖工空教室 · 空闲自习室速查" });
  const [buildingMap, setBuildingMap] = useState({});
  const [categoryMap, setCategoryMap] = useState({});
  const [weekOptions, setWeekOptions] = useState([]);
  const [sectionOptions, setSectionOptions] = useState([]);

  const [selectedBuilding, setSelectedBuilding] = useState(0);
  const [selectedWeek, setSelectedWeek] = useState(0);
  const [selectedWeekday, setSelectedWeekday] = useState(() => getTodayWeekday() - 1);
  const [selectedSection, setSelectedSection] = useState([0, 1]);

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initReady, setInitReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(null);
  const [initError, setInitError] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const checkLoginStatus = useCallback(() => {
    try {
      const loggedIn = userManager.checkLogin();
      if (loggedIn && !isLoggedIn) {
        setIsLoggedIn(true);
      } else if (!loggedIn && isLoggedIn === true) {
        setIsLoggedIn(false);
      } else if (isLoggedIn === null) {
        setIsLoggedIn(loggedIn);
      }
    } catch (error) {
      console.error("获取登录状态失败", error);
      setIsLoggedIn(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    checkLoginStatus();
  }, [checkLoginStatus]);

  useDidShow(() => {
    checkLoginStatus();
  });

  const buildingList = useMemo(() => [
    { name: "全部", code: "" },
    ...Object.entries(buildingMap).map(([name, code]) => ({ name, code })),
  ], [buildingMap]);
  const buildingNames = useMemo(() => buildingList.map((b) => b.name), [buildingList]);

  useEffect(() => {
    if (isLoggedIn !== true) return;

    const init = async () => {
      try {
        const semesterList = await getSemesterList();
        const semester = semesterList[semesterList.length - 1];

        const [buildings, weeks, timetable, categories, currentWeek] =
          await Promise.all([
            getTeachBuilding(),
            getAllWeek(semester),
            getTimeTable(semester),
            getTeachBuildingCategory(),
            getCurrentWeek(),
          ]);

        setBuildingMap(buildings || {});

        const weekNums = (weeks || []).map((w) => w.zc).sort((a, b) => a - b);
        setWeekOptions(weekNums);

        const sectionNums = (timetable || []).map((t) => parseInt(t.jc)).filter(Boolean);
        setSectionOptions(sectionNums);

        setCategoryMap(categories || {});

        const weekIdx = weekNums.indexOf(Number(currentWeek));
        if (weekIdx !== -1) setSelectedWeek(weekIdx);

        if (sectionNums.length >= 2) {
          setSelectedSection([0, 1]);
        }

        setInitReady(true);
      } catch (err) {
        console.error("初始化空教室数据失败", err);
        setInitError(true);
        Taro.showToast({ title: "初始化失败", icon: "none" });
      }
    };
    init();
  }, [isLoggedIn]);

  const fetchRooms = useCallback(async () => {
    if (!initReady) return;

    const building = buildingList[selectedBuilding];
    const weekNum = weekOptions[selectedWeek];
    const weekdayNum = selectedWeekday + 1;
    const startJc = sectionOptions[selectedSection[0]];
    const endJc = sectionOptions[selectedSection[1]];

    if (building === undefined || weekNum === undefined || !startJc || !endJc) return;

    const range = [];
    for (let i = startJc; i <= endJc; i++) range.push(i);
    const sectionStr = range.join(",");

    setLoading(true);
    try {
      const data = await getEmptyRoom(building.code, weekNum, weekdayNum, sectionStr);
      setRooms(data || []);
    } catch (err) {
      console.error("查询空教室失败", err);
      Taro.showToast({ title: "查询失败", icon: "none" });
    } finally {
      setLoading(false);
    }
  }, [
    initReady,
    selectedBuilding,
    selectedWeek,
    selectedWeekday,
    selectedSection,
    buildingList,
    weekOptions,
    sectionOptions,
  ]);

  const handleFilterChange = useCallback((key, value) => {
    if (key === "building") setSelectedBuilding(value);
    if (key === "week") setSelectedWeek(value);
    if (key === "weekday") setSelectedWeekday(value);
    if (key === "section") setSelectedSection(value);
  }, []);

  const handleSearch = useCallback(() => {
    setHasSearched(true);
    fetchRooms();
  }, [fetchRooms]);

  if (isLoggedIn === null) {
    return (
      <SafeAreaView>
        <Loading />
      </SafeAreaView>
    );
  }

  if (!isLoggedIn) {
    return (
      <SafeAreaView>
		 <View className="uniform-page-header">
				<AtIcon
				  value="arrow-left"
				  color="#ffffff"
				  onClick={() => Taro.switchTab({ url: "/pages/index/index" })}
				/>
				<HeadStatus text="空教室" />
			  </View>
        <View className="notLoginView">
          <Text className="notLoginText">请先登录!</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView>
		<View className="uniform-page-header">
						<AtIcon
							value="arrow-left"
							color="#ffffff"
							onClick={() => Taro.switchTab({ url: "/pages/index/index" })}
						/>
						<HeadStatus text="空教室" />
					</View>
      <View className="empty-room-page">
        <RoomFilters
          buildingNames={buildingNames}
          weekOptions={weekOptions}
          sectionOptions={sectionOptions}
          selected={{
            building: selectedBuilding,
            week: selectedWeek,
            weekday: selectedWeekday,
            section: selectedSection,
          }}
          onChange={handleFilterChange}
          onSearch={handleSearch}
        />

        {initError ? (
          <View className="empty-view">
            <Text className="empty-text">初始化失败</Text>
          </View>
        ) : !initReady ? (
          <View className="empty-view">
            <Loading />
          </View>
        ) : loading ? (
          <View className="empty-view">
            <Loading />
          </View>
        ) : !hasSearched ? (
          <View className="empty-view">
            <Text className="empty-text">请选择筛选条件后点击查询</Text>
          </View>
        ) : rooms.length === 0 ? (
          <View className="empty-view">
            <Text className="empty-text">暂无空闲教室</Text>
          </View>
        ) : (
          <ScrollView scrollY className="room-list">
            {rooms.map((room, index) => (
              <RoomCard
                key={room.jsmc || index}
                room={room}
                typeName={categoryMap[room.jslx]}
              />
            ))}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}
