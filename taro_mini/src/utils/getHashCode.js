export function getHashCode(str) {
	let hash = 0;
	for (let i = 0; i < str.length; i++) {
		hash = (hash << 5) - hash + str.charCodeAt(i);
		hash |= 0;
	}
	return Math.abs(hash);
}

// ======== 课程色板 ========
// 12 组「同色系深字 + 浅底」配对，与 app.css 的 .course-tone-N 浅色值一一对应。
// 莫兰迪式低饱和灰调，OKLCH 空间统一亮度/彩度设计后编译为 hex；
// 每组文字/背景对比度 ≥6.2:1（WCAG AA 要求 4.5:1），由脚本逐对验证。
// 改动数值时须同步 app.css 并重新校验对比度。
const TONE_FG = [
	"#3d577f", // 蓝
	"#225e76", // 灰蓝
	"#13626a", // 青
	"#1d6457", // 蓝绿
	"#39623f", // 绿
	"#535c2b", // 橄榄
	"#695323", // 杏黄
	"#754b2e", // 陶土
	"#7a4642", // 绯红
	"#764559", // 玫瑰
	"#6b486d", // 藕紫
	"#574f7c", // 紫
];

const TONE_BG = [
	"#e8f1ff",
	"#def4ff",
	"#daf6fa",
	"#dcf7f0",
	"#e3f6e5",
	"#eef3dd",
	"#f9efda",
	"#ffece0",
	"#ffebe9",
	"#ffeaf1",
	"#fbeafc",
	"#f0eeff",
];

export const COURSE_TONE_COUNT = TONE_FG.length;

/** 课程名 → 色调序号（0..11），同名课程永远拿到同一组配色 */
export function getToneFromName(name) {
	return getHashCode(String(name ?? "")) % COURSE_TONE_COUNT;
}

/** 课程名 → 深色前景（可作文字色，或白色图标的底色） */
export function getColorFromName(courseName) {
	return TONE_FG[getToneFromName(courseName)];
}

/** 前景色 → 配对的浅色背景；非色板颜色回退到品牌浅蓝 */
export function getBgFromColor(color) {
	const idx = TONE_FG.indexOf(color);
	return idx >= 0 ? TONE_BG[idx] : "#e8f4fd";
}
