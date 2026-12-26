import { useState, useEffect, useCallback, useRef } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useDidShow, usePullDownRefresh } from "@tarojs/taro";
import SafeAreaView from "../../../components/SafeAreaView";
import useShare from "../../../utils/useShare";
import Loading from "../../../components/Loading";
import HeadStatus from "../../../components/HeadStatus";
import Dropdown, { FilterBar } from "../../../components/Dropdown";
import { AtIcon } from "taro-ui";
import { getSemesterList } from "../../../service/hbut/CurrentSemester";
import { getRanking } from "../../../service/hbut/getRanking";
import userManager from "../../../service/userInfo";
import { useTheme } from "../../../utils/theme";
import "./index.scss";

// 空选择 = 累计总排名
const ALL_LABEL = "全部学期";

// 各维度（从最贴近学生的班级到最大的学院/年级）
const SCOPES = [
	{ key: "class_", label: "班级" },
	{ key: "major", label: "专业" },
	{ key: "college", label: "学院/年级" },
];

// 按百分位上色：text 用于名次数字，fill 用于进度条。浅色沿用原始配色，仅深色分支提亮
function rankTone(percent, dark) {
	if (percent == null)
		return dark ? { text: "#a9b4c6", fill: "#a9b4c6" } : { text: "#98a2b3", fill: "#98a2b3" };
	if (percent <= 0.1)
		return dark ? { text: "#f5c064", fill: "#f5c064" } : { text: "#f5a623", fill: "#f5a623" }; // 前 10% 金
	if (percent <= 0.3)
		return dark ? { text: "#57d9a3", fill: "#57d9a3" } : { text: "#12b76a", fill: "#12b76a" }; // 前 30% 绿
	if (percent <= 0.6)
		return dark ? { text: "#7cbfff", fill: "#7cbfff" } : { text: "#47a5fd", fill: "#47a5fd" }; // 前 60% 蓝
	return dark ? { text: "#a9b4c6", fill: "#a9b4c6" } : { text: "#98a2b3", fill: "#98a2b3" }; // 其余 灰
}

export default function Index() {
	useShare({ title: "湖工成绩排名 · 专业排位速查" });
	const { darkMode } = useTheme();
	const [isLoggedIn, setIsLoggedIn] = useState(null);
	const [semesterOptions, setSemesterOptions] = useState([]); // 新到旧
	const [selectedIdx, setSelectedIdx] = useState([]); // 多选索引；空 = 总排名
	const [data, setData] = useState(null);
	const [error, setError] = useState("");
	const requestId = useRef(0);
	const [loading, setLoading] = useState(true);

	const checkLoginStatus = useCallback(() => {
		try {
			setIsLoggedIn(userManager.checkLogin());
		} catch (e) {
			setIsLoggedIn(false);
		}
	}, []);

	useEffect(() => {
		checkLoginStatus();
	}, [checkLoginStatus]);

	useDidShow(() => {
		checkLoginStatus();
	});

	// 学期列表（新到旧）
	useEffect(() => {
		if (!isLoggedIn) return;
		getSemesterList()
			.then((list) =>
				setSemesterOptions(
					Array.isArray(list) ? [...list].reverse() : [],
				),
			)
			.catch(() => setSemesterOptions([]));
	}, [isLoggedIn]);

	const selectedTerms = selectedIdx.map((i) => semesterOptions[i]).filter(Boolean).join(",");

	const fetchRanking = useCallback(
		async (forceRefresh = false) => {
			if (!isLoggedIn) return;
			const id = ++requestId.current;
			setLoading(true);
			setError("");
			try {
				const res = await getRanking(selectedTerms, forceRefresh);
				if (id === requestId.current) setData(res);
			} catch (err) {
				if (id !== requestId.current || err.cancelled || err.sessionExpired) return;
				setError(err.accessDenied ? "学校教务系统拒绝访问排名" : "获取排名失败，请下拉重试");
				setData(null);
			} finally {
				if (id === requestId.current) setLoading(false);
			}
		},
		[isLoggedIn, selectedTerms],
	);

	useEffect(() => {
		fetchRanking(false);
	}, [fetchRanking]);

	usePullDownRefresh(() => {
		fetchRanking(true).finally(() => Taro.stopPullDownRefresh());
	});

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
						onClick={() =>
							Taro.switchTab({ url: "/pages/index/index" })
						}
					/>
					<HeadStatus text="排名" />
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
				<HeadStatus text="排名" />
			</View>

			{/* 学期选择：可多选，不选即累计总排名 */}
			<FilterBar>
				<Dropdown
					label="学期"
					title="选择学期（可多选）"
					options={semesterOptions}
					value={selectedIdx}
					multiple
					allLabel={ALL_LABEL}
					onChange={(idxArr) => setSelectedIdx(idxArr)}
				/>
			</FilterBar>

			<View className="rank-page">
				{loading ? (
					<Loading />
				) : !data || !data.hasData ? (
					<View className="emptyView">
						<Text className="emptyText">{error || "暂无排名数据"}</Text>
					</View>
				) : (
					<>
						{/* 汇总 */}
						<View className="summary-card">
							<View className="summary-item">
								<Text className="summary-num">
									{data.gpa || "—"}
								</Text>
								<Text className="summary-label">
									平均学分绩点
								</Text>
							</View>
							<View className="summary-divider" />
							<View className="summary-item">
								<Text className="summary-num">
									{data.avgScore || "—"}
								</Text>
								<Text className="summary-label">
									算术平均分
								</Text>
							</View>
						</View>

						{/* 各排名方式 */}
						{data.rankings.map((rk) => (
							<View className="rank-card" key={rk.type}>
								<View className="rank-card-head">
									<Text className="rank-card-title">
										{rk.type}
									</Text>
									{rk.value ? (
										<Text className="rank-card-value">
											{rk.value}
										</Text>
									) : null}
								</View>
								<View className="rank-rows">
									{SCOPES.map(({ key, label }) => {
										const cell = rk[key] || {};
										const percent = cell.percent;
										const tone = rankTone(percent, darkMode);
										const fill =
											percent != null
												? Math.max(
														4,
														Math.round(
															(1 - percent) * 100,
														),
													)
												: 0;
										return (
											<View className="rank-row" key={key}>
												<Text className="rank-scope">
													{label}
												</Text>
												<View className="rank-bar-wrap">
													<View className="rank-bar-bg">
														<View
															className="rank-bar-fill"
															style={{
																width: `${fill}%`,
																background: tone.fill,
															}}
														/>
													</View>
												</View>
												<View className="rank-nums">
													<Text
														className="rank-ratio"
														style={{ color: tone.text }}
													>
														{cell.text || "—"}
													</Text>
													{percent != null ? (
														<Text className="rank-percent">
															前{" "}
															{(
																percent * 100
															).toFixed(1)}
															%
														</Text>
													) : null}
												</View>
											</View>
										);
									})}
								</View>
							</View>
						))}
					</>
				)}
			</View>
		</SafeAreaView>
	);
}
