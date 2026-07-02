// ════════════════════════════════════════════════════════════════════════
// 审核测试账号 + Mock 假数据
//
// 目的：微信小程序 / 应用市场审核时，审核员无法拥有真实教务账号。
//       用下面这个「测试账号」登录，会跳过真实教务(CAS)登录，直接进入
//       Mock 模式——所有查询接口返回内置的假数据，保证每个功能都能正常演示。
//
// 使用：登录页输入 学号 = TEST_ACCOUNT.stuId，密码 = TEST_ACCOUNT.password，
//       验证码随便填（会被忽略），勾选协议即可登录。
//
// 修改测试账号：只改下面 TEST_ACCOUNT 两个字段即可。
// ════════════════════════════════════════════════════════════════════════
import userManager from "../userInfo";

/** 审核用测试账号（学号必须是纯数字，密码任意） */
export const TEST_ACCOUNT = {
	stuId: "20240808",
	password: "test20240808",
};

/** 判断输入的账号密码是否为测试账号 */
export function isTestAccount(stuId, password) {
	return (
		String(stuId) === TEST_ACCOUNT.stuId &&
		String(password) === TEST_ACCOUNT.password
	);
}

/** 当前是否处于 Mock 模式（测试账号登录后为 true） */
export function isMockMode() {
	return !!(userManager && userManager.isMock);
}

// ───────────────────────── 个人信息 ─────────────────────────
/** 与 getStuInfo 清洗后的返回结构一致 */
export const MOCK_STUINFO = {
	realName: "测试同学",
	stuId: TEST_ACCOUNT.stuId,
	grade: "2024",
	majority: "计算机科学与技术",
	class: "计算机2401班",
	college: "计算机学院",
};

// ───────────────────────── 学期 / 周次 / 作息 ─────────────────────────
/** 学期列表（旧→新），与 buildSemesterList 输出一致 */
export const MOCK_SEMESTERS = [
	"2024-2025-1",
	"2024-2025-2",
	"2025-2026-1",
	"2025-2026-2",
];
/** 当前学期（列表最后一项） */
export const MOCK_CURRENT_SEMESTER = MOCK_SEMESTERS[MOCK_SEMESTERS.length - 1];

export function mockSemesterList() {
	return [...MOCK_SEMESTERS];
}

/** 当前周次（保证落在 mockAllWeek 的 1~20 范围内） */
export function mockCurrentWeek() {
	return 10;
}

/** 排课周次 [{ zc, rqfw }]，rqfw 为 "MM.DD-MM.DD" */
export function mockAllWeek() {
	const pad = (n) => String(n).padStart(2, "0");
	const fmt = (d) => `${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
	const base = new Date(2026, 1, 23); // 2026-02-23 周一
	const weeks = [];
	for (let i = 0; i < 20; i++) {
		const start = new Date(base);
		start.setDate(base.getDate() + i * 7);
		const end = new Date(start);
		end.setDate(start.getDate() + 6);
		weeks.push({ zc: i + 1, rqfw: `${fmt(start)}-${fmt(end)}` });
	}
	return weeks;
}

/** 考试批次周次（与 getExamBatch 一致，仅供缓存兜底页面使用） */
export function mockExamBatch() {
	return { "2025-2026学年第二学期期末考试": "1" };
}

/** 作息时间表 [{ jc, startTime, endTime }] */
export function mockTimeTable() {
	return [
		{ jc: "1", startTime: "08:00", endTime: "08:45" },
		{ jc: "2", startTime: "08:50", endTime: "09:35" },
		{ jc: "3", startTime: "10:05", endTime: "10:50" },
		{ jc: "4", startTime: "10:55", endTime: "11:40" },
		{ jc: "5", startTime: "14:00", endTime: "14:45" },
		{ jc: "6", startTime: "14:50", endTime: "15:35" },
		{ jc: "7", startTime: "15:55", endTime: "16:40" },
		{ jc: "8", startTime: "16:45", endTime: "17:30" },
		{ jc: "9", startTime: "19:00", endTime: "19:45" },
		{ jc: "10", startTime: "19:50", endTime: "20:35" },
	];
}

/** 每日作息（无对应页面，返回空数组即可） */
export function mockDailySchedule() {
	return [];
}

// ───────────────────────── 课表 ─────────────────────────
const ALL_WEEKS = Array.from({ length: 16 }, (_, i) => i + 1); // 第 1~16 周

/** 课表数据，结构与 extractCourseData 输出一致 */
export function mockAllSchedule() {
	const mk = (kcmc, tmc, croommc, xingqi, djc, xf, kcxz) => ({
		kcmc,
		tmc,
		croommc,
		xqmc: "西校区",
		jxbzc: "计算机2401",
		kcxz,
		zcstr: [...ALL_WEEKS],
		xf,
		zongxs: String(djc.length * 16),
		xingqi: String(xingqi),
		djc: djc.map(String),
		djs: String(djc[0]),
	});
	return [
		mk("高等数学A(下)", "张伟", "1教201", 1, [1, 2], "4.0", "必修"),
		mk("大学英语III", "李娜", "2教305", 1, [3, 4], "3.0", "必修"),
		mk("数据结构", "王强", "工程楼402", 2, [1, 2], "4.0", "必修"),
		mk("计算机网络", "陈静", "工程楼401", 2, [5, 6], "3.0", "必修"),
		mk("操作系统", "刘洋", "工程楼502", 3, [3, 4], "3.5", "必修"),
		mk("大学物理(下)", "赵敏", "1教108", 4, [1, 2], "4.0", "必修"),
		mk("马克思主义基本原理", "孙丽", "3教201", 4, [5, 6], "3.0", "必修"),
		mk("软件工程", "周浩", "工程楼405", 5, [3, 4], "3.0", "选修"),
		mk("体育(篮球)", "吴刚", "体育馆", 5, [7, 8], "1.0", "必修"),
	];
}

// ───────────────────────── 实践/备注信息 ─────────────────────────
/** 与 extractPracticeInfo 输出一致 */
export function mockExtroInfo() {
	return [
		{
			jxbzc: "计算机2401",
			kcmc: "程序设计综合实践",
			xkrs: "42",
			zcstr: "17-18周",
			zjname: "王强",
		},
	];
}

// ───────────────────────── 成绩（列表） ─────────────────────────
/** 与 extractScores 输出一致：[{ xnxq, kcmc, xf, sfbk, zhcj }] */
export function mockScoresList() {
	const rows = (xnxq, list) =>
		list.map(([kcmc, xf, zhcj, sfbk]) => ({
			xnxq,
			kcmc,
			xf: String(xf),
			sfbk: sfbk || "0",
			zhcj,
		}));
	return [
		...rows("2024-2025-1", [
			["高等数学A(上)", "4.0", 92],
			["大学英语I", "3.0", 85],
			["线性代数", "3.0", 78],
			["思想道德与法治", "3.0", 88],
			["C语言程序设计", "4.0", 95],
		]),
		...rows("2024-2025-2", [
			["高等数学A(下)", "4.0", 81],
			["大学英语II", "3.0", 83],
			["数据结构", "4.0", 90],
			["概率论与数理统计", "3.0", 76],
			["中国近现代史纲要", "3.0", 89],
		]),
		...rows("2025-2026-1", [
			["计算机组成原理", "4.0", 87],
			["数字逻辑", "3.0", 55, "1"],
			["计算机网络", "3.0", 79],
			["操作系统", "3.5", 91],
			["大学物理(上)", "4.0", 84],
		]),
		...rows("2025-2026-2", [
			["编译原理", "3.5", 88],
			["数据库系统", "4.0", 93],
			["软件工程", "3.0", 86],
			["人工智能导论", "3.0", 90],
			["大学英语III", "3.0", 82],
		]),
	];
}

// ───────────────────────── 成绩绩点（概览） ─────────────────────────
/** 与 Scores.js getScores 返回结构一致 */
export function mockScoresOverview() {
	return {
		gpa: "3.86",
		averageScore: "86.5",
		notPass: "1",
		gpaRank: "5",
		gottenCredits: "68.5",
		chosenClass: "20",
	};
}

/** 与 QueryCredit.js getCredits(extractRanks) 返回结构一致 */
export function mockCredits() {
	return {
		gpa: "3.86",
		avgScore: "86.5",
		gpaRank: { grade: "12/240", major: "5/98", class: "2/32" },
		avgRank: { grade: "15/240", major: "6/98", class: "3/32" },
	};
}

// ───────────────────────── 排名 ─────────────────────────
const ratio = (rank, total) => ({
	text: `${rank}/${total}`,
	rank,
	total,
	percent: total > 0 ? rank / total : null,
});

/** 与 extractRanking 输出一致 */
export function mockRanking() {
	return {
		hasData: true,
		gpa: "3.86",
		avgScore: "86.5",
		student: {
			name: MOCK_STUINFO.realName,
			stuId: MOCK_STUINFO.stuId,
			grade: MOCK_STUINFO.grade,
			college: MOCK_STUINFO.college,
			major: MOCK_STUINFO.majority,
			className: MOCK_STUINFO.class,
		},
		rankings: [
			{
				type: "平均学分绩点",
				value: "3.86",
				college: ratio(12, 240),
				major: ratio(5, 98),
				class_: ratio(2, 32),
			},
			{
				type: "算术平均分",
				value: "86.5",
				college: ratio(15, 240),
				major: ratio(6, 98),
				class_: ratio(3, 32),
			},
		],
	};
}

// ───────────────────────── 考试信息 ─────────────────────────
/** 与 extractExamInfo 输出一致：{ total, exams: [...] } */
export function mockExamInfo() {
	const exams = [
		{
			kcmc: "编译原理",
			jsmc: "1教201",
			kssj: "2026-06-18 09:00~11:00",
			ksfs: "闭卷",
			kspcmc: "2025-2026学年第二学期期末考试",
			zwh: "18",
		},
		{
			kcmc: "数据库系统",
			jsmc: "2教305",
			kssj: "2026-06-20 14:00~16:00",
			ksfs: "闭卷",
			kspcmc: "2025-2026学年第二学期期末考试",
			zwh: "26",
		},
		{
			kcmc: "软件工程",
			jsmc: "工程楼402",
			kssj: "2026-07-10 09:00~11:00",
			ksfs: "开卷",
			kspcmc: "2025-2026学年第二学期期末考试",
			zwh: "12",
		},
		{
			kcmc: "人工智能导论",
			jsmc: "工程楼405",
			kssj: "2026-07-12 14:00~16:00",
			ksfs: "闭卷",
			kspcmc: "2025-2026学年第二学期期末考试",
			zwh: "7",
		},
	];
	return { total: exams.length, exams };
}

// ───────────────────────── 空教室 ─────────────────────────
/** 教学楼 { 名称: 代码 } */
export function mockTeachBuilding() {
	return { "1教": "9", "2教": "16", "3教": "20", 工程楼: "25", 体育馆: "31" };
}

/** 教室类型 { 代码: 名称 } */
export function mockTeachBuildingCategory() {
	return { 1: "多媒体教室", 2: "普通教室", 3: "实验室", 4: "机房" };
}

/** 空教室列表 [{ jsmc, jslx, jxlmc, maxvolume }] */
export function mockEmptyRoom() {
	return [
		{ jsmc: "1教201", jslx: "1", jxlmc: "1教", maxvolume: "120" },
		{ jsmc: "1教203", jslx: "2", jxlmc: "1教", maxvolume: "60" },
		{ jsmc: "2教305", jslx: "1", jxlmc: "2教", maxvolume: "90" },
		{ jsmc: "工程楼402", jslx: "3", jxlmc: "工程楼", maxvolume: "48" },
		{ jsmc: "工程楼502", jslx: "4", jxlmc: "工程楼", maxvolume: "50" },
		{ jsmc: "3教101", jslx: "2", jxlmc: "3教", maxvolume: "72" },
	];
}

// ───────────────────────── 轮播图 ─────────────────────────
/** 返回空数组：首页会自动展示内置默认轮播图，避免加载外部图片 */
export function mockBanner() {
	return [];
}
