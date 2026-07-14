import { useState, useEffect, useCallback } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useRouter, useDidShow, usePullDownRefresh } from "@tarojs/taro";
import SafeAreaView from "../../../components/SafeAreaView";
import useShare from "../../../utils/useShare";
import Loading from "../../../components/Loading";
import Dropdown, { FilterBar } from "../../../components/Dropdown";
import HeadStatus from "../../../components/HeadStatus";
import { AtIcon } from "taro-ui";
import { getSemesterList } from "../../../service/hbut/CurrentSemester";
import { getExamInfo } from "../../../service/hbut/ExamInfo";
import userManager from "../../../service/userInfo";
import { useTheme } from "../../../utils/theme";
import "./index.scss";

function parseExamTime(kssj) {
  const [datePart, timePart] = kssj.split(" ");
  const [startTime, endTime] = timePart.split("~");
  const start = new Date(`${datePart}T${startTime}:00`);
  const end = new Date(`${datePart}T${endTime}:00`);
  return { start, end };
}

// 状态胶囊：浅色沿用原始配色，仅深色分支按深卡提亮
function getExamStatus(kssj, dark) {
  const { start, end } = parseExamTime(kssj);
  const now = Date.now();
  if (now < start.getTime())
    return dark
      ? { text: "待开始", color: "#4ecf94", bg: "rgba(46,204,143,0.16)" }
      : { text: "待开始", color: "#12b76a", bg: "rgba(18,183,106,0.12)" };
  if (now <= end.getTime())
    return dark
      ? { text: "进行中", color: "#f2b04b", bg: "rgba(247,144,9,0.16)" }
      : { text: "进行中", color: "#f79009", bg: "rgba(247,144,9,0.14)" };
  return dark
    ? { text: "已结束", color: "#a9b4c6", bg: "rgba(152,162,179,0.16)" }
    : { text: "已结束", color: "#98a2b3", bg: "rgba(152,162,179,0.14)" };
}

function formatExamDate(kssj) {
  const [datePart, timePart] = kssj.split(" ");
  const [, month, day] = datePart.split("-");
  return `${month}-${day} ${timePart}`;
}

export default function Index() {
  useShare({ title: "湖工考试安排 · 考场时间一目了然" });
  const { darkMode } = useTheme();
  const [isLoggedIn, setIsLoggedIn] = useState(null);
  const [semesterList, setSemesterList] = useState([]);
  const [currentSemester, setCurrentSemester] = useState(null);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);

  const checkLoginStatus = useCallback(() => {
    try {
      const loggedIn = userManager.checkLogin();
      if (loggedIn && !isLoggedIn) {
        setIsLoggedIn(true);
      } else if (!loggedIn && isLoggedIn === true) {
        setIsLoggedIn(false);
        setSemesterList([]);
        setExams([]);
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

  const handleSemesterChange = useCallback((selected) => {
    if (selected && selected !== currentSemester) {
      setCurrentSemester(selected);
    }
  }, [currentSemester]);

  const fetchExams = useCallback(async (forceRefresh = false) => {
    if (!isLoggedIn || !currentSemester) return;
    setLoading(true);
    try {
      const data = await getExamInfo(currentSemester, forceRefresh);
      setExams(data.exams || []);
    } catch (err) {
      console.error("获取考试信息失败", err);
      Taro.showToast({ title: "获取考试信息失败", icon: "none" });
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn, currentSemester]);

  useEffect(() => {
    // 每次进入考试页都强制拉取最新数据（不读缓存）
    fetchExams(true);
  }, [fetchExams]);

  usePullDownRefresh(() => {
    fetchExams(true).finally(() => {
      Taro.stopPullDownRefresh();
    });
  });

  if (isLoggedIn === null) {
    return (
      <SafeAreaView >
        <Loading />
      </SafeAreaView>
    );
  }

  if (!isLoggedIn) {
    return (
      <SafeAreaView >
		 <View className="uniform-page-header">
				<AtIcon
				  value="arrow-left"
				  color="#ffffff"
				  onClick={() => Taro.switchTab({ url: "/pages/index/index" })}
				/>
				<HeadStatus text="考试" />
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
        <HeadStatus text="考试" />
      </View>

      <FilterBar>
        <Dropdown
          label="学期"
          title="选择学期"
          options={semesterList}
          value={semesterList.indexOf(currentSemester)}
          placeholder="选择学期"
          onChange={(idx) => handleSemesterChange(semesterList[idx])}
        />
      </FilterBar>

      <View className="exam-page">

        {loading ? (
          <Loading />
        ) : exams.length === 0 ? (
          <View className="emptyView">
            <Text className="emptyText">暂无考试信息</Text>
          </View>
        ) : (
          exams.map((exam, index) => {
              const status = getExamStatus(exam.kssj, darkMode);
              const infoRows = [
                { label: "批次", value: exam.kspcmc },
                { label: "教室", value: exam.jsmc },
                { label: "时间", value: formatExamDate(exam.kssj) },
                { label: "方式", value: exam.ksfs },
                { label: "座位", value: exam.zwh },
              ];
              return (
                <View key={index} className="exam-card" style={{ borderLeftColor: status.color }}>
                  <View className="exam-card-head">
                    <Text className="exam-subject">{exam.kcmc}</Text>
                    <Text className="exam-status" style={{ color: status.color, background: status.bg }}>
                      {status.text}
                    </Text>
                  </View>
                  <View className="exam-info">
                    {infoRows.map((it) => (
                      <View className="exam-info-row" key={it.label}>
                        <Text className="exam-info-label">{it.label}</Text>
                        <Text className="exam-info-value">{it.value}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })
        )}
      </View>
    </SafeAreaView>
  );
}
