// 更新日志：每次发版在数组头部加一条。
// version 与用户本地已读版本不一致时，首页会弹一次「更新公告」，确认后本版本不再弹出。
export const CHANGELOG = [
	{
		version: "1.3.3",
		date: "2026-07-10",
		items: [
			"刚出分的成绩能更快看到了，不会再漏课",
			"课表顶部去掉了大白块，看着更清爽",
		],
	},
];

export const LATEST_VERSION = CHANGELOG[0].version;
