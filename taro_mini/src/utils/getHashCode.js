export function getHashCode(str) {
	let hash = 0;
	for (let i = 0; i < str.length; i++) {
		hash = (hash << 5) - hash + str.charCodeAt(i);
		hash |= 0;
	}
	return Math.abs(hash);
}

// ======== 课程色板 ========
// 色板本体在 app.css 的 .course-tone-N（浅/深两套，经 --course-bg / --course-fg 消费），
// JS 侧只负责「课程名 → 色调序号」的稳定映射；app.css 色板增减时同步此常量。
export const COURSE_TONE_COUNT = 12;

/** 课程名 → 色调序号（0..11），同名课程永远拿到同一组配色 */
export function getToneFromName(name) {
	return getHashCode(String(name ?? "")) % COURSE_TONE_COUNT;
}
