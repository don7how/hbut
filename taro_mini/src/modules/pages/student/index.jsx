import { useState, useEffect, useCallback, useMemo } from "react";
import { View, Text, ScrollView } from "@tarojs/components";
import Taro, { useDidShow, usePullDownRefresh } from "@tarojs/taro";
import SafeAreaView from "../../../components/SafeAreaView";
import useShare from "../../../utils/useShare";
import Loading from "../../../components/Loading";
import HeadStatus from "../../../components/HeadStatus";
import Dropdown, { FilterBar } from "../../../components/Dropdown";
import { AtIcon } from "taro-ui";
import { getScores } from "../../../service/hbut/getScores";
import { getSemesterList } from "../../../service/hbut/CurrentSemester";
import userManager from "../../../service/userInfo";
import { useTheme } from "../../../utils/theme";
import "./index.scss";

const PASS_OPTIONS = ["全部", "及格", "不及格"];
const SORT_OPTIONS = ["请选择", "成绩从高到低", "成绩从低到高"];

// 分数色：浅色沿用原始配色，仅深色分支提亮以适配深卡
function getScoreColor(score, dark) {
  if (score == null || Number.isNaN(score)) return dark ? "#98a2b3" : "#98a2b3";
  if (score >= 80) return dark ? "#2ecc8f" : "#12b76a";
  if (score >= 60) return dark ? "#f79009" : "#f79009";
  return dark ? "#f56b62" : "#f04438";
}

function getScoreText(score) {
  if (score == null || Number.isNaN(score)) return "--";
  return String(score);
}

export default function Index() {
  useShare({ title: "湖工成绩 · 绩点成绩一键查" });
  const { darkMode } = useTheme();
  const [isLoggedIn, setIsLoggedIn] = useState(null);
  const [semesterList, setSemesterList] = useState([]);
  const [allScores, setAllScores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [initError, setInitError] = useState("");

  const [semesterIdx, setSemesterIdx] = useState(0);
  const [passIdx, setPassIdx] = useState(0);
  const [sortIdx, setSortIdx] = useState(0);

  const semesterOptions = useMemo(() => ["全部", ...semesterList], [semesterList]);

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

  const fetchData = useCallback(async (forceRefresh = false) => {
    if (!isLoggedIn) return;
    setLoading(true);
    setInitError("");
    try {
      const semesters = await getSemesterList();
      setSemesterList(semesters || []);

      const latestSemester = (semesters && semesters.length > 0) ? semesters[semesters.length - 1] : "all";
      const scores = await getScores(latestSemester, forceRefresh);
      setAllScores(scores || []);
    } catch (err) {
      if (err.cancelled || err.sessionExpired) return;
      setInitError(err.accessDenied ? err.message : "获取成绩失败，请下拉重试");
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (isLoggedIn !== true) return;
    // 每次进入成绩页都强制拉取最新数据（不读缓存），保证“查一次就是最新的”
    fetchData(true);
  }, [isLoggedIn, fetchData]);

  usePullDownRefresh(() => {
    fetchData(true).finally(() => {
      Taro.stopPullDownRefresh();
    });
  });

  // 前端过滤与排序
  const filteredScores = useMemo(() => {
    let list = [...allScores];

    // 学期过滤
    if (semesterIdx > 0) {
      const target = semesterList[semesterIdx - 1];
      list = list.filter((s) => s.xnxq === target);
    }

    // 及格过滤
    if (passIdx === 1) {
      list = list.filter((s) => s.zhcj >= 60);
    } else if (passIdx === 2) {
      list = list.filter((s) => s.zhcj < 60);
    }

    // 排序
    if (sortIdx === 1) {
      list.sort((a, b) => b.zhcj - a.zhcj);
    } else if (sortIdx === 2) {
      list.sort((a, b) => a.zhcj - b.zhcj);
    }

    return list;
  }, [allScores, semesterIdx, passIdx, sortIdx, semesterList]);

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
        <HeadStatus text="成绩" />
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
        <HeadStatus text="成绩" />
      </View>

      <FilterBar>
        <Dropdown
          label="学期"
          title="选择学期"
          options={semesterOptions}
          value={semesterIdx}
          onChange={setSemesterIdx}
        />
        <Dropdown
          label="是否及格"
          title="是否及格"
          options={PASS_OPTIONS}
          value={passIdx}
          onChange={setPassIdx}
        />
        <Dropdown
          label="排序"
          title="成绩排序"
          options={SORT_OPTIONS}
          value={sortIdx}
          onChange={setSortIdx}
        />
      </FilterBar>

      <View className="score-page">
        {initError && !allScores.length ? (
          <View className="empty-view">
            <Text className="empty-text">{initError}</Text>
          </View>
        ) : loading ? (
          <View className="empty-view">
            <Loading />
          </View>
        ) : filteredScores.length === 0 ? (
          <View className="empty-view">
            <Text className="empty-text">暂无成绩</Text>
          </View>
        ) : (
          <ScrollView scrollY className="score-list">
            <View className="score-list-content">
              <View className="score-summary">
                {initError && <Text className="score-summary-text">刷新失败，显示上次成绩</Text>}
                <Text className="score-summary-text">共 {filteredScores.length} 门课程</Text>
              </View>
              {filteredScores.map((item, index) => {
                const color = getScoreColor(item.zhcj, darkMode);
                const text = getScoreText(item.zhcj);
                return (
                  <View className="score-card" key={index}>
                    <View className="score-card-left">
                      <Text className="score-course-name">{item.kcmc}</Text>
                      <Text className="score-meta">
                        {item.xnxq} · {item.xf} 学分 · 补考：{item.sfbk === "1" ? "是" : "否"}
                      </Text>
                    </View>
                    <Text className="score-value" style={{ color }}>
                      {text}
                    </Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}
