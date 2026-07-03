// src/service/AddSchedule.js
// 自定义课程存储：与教务课表分开、持久化在本机 Storage，
// 课表页读取时把它合并进教务课程一起展示（刷新课表不会冲掉自定义课程）。
import cacheManager from "../utils/cache";

const CUSTOM_KEY = "custom_courses_";

/** 读取某学期的自定义课程列表（无则返回空数组） */
export function getCustomCourses(semester) {
	return cacheManager.get(CUSTOM_KEY + semester) || [];
}

/**
 * 添加自定义课程（单个对象或数组：多星期/不连续节次会拆成多条）
 * @param {string} semester 学期，如 2025-2026-2
 * @param {object|object[]} schedule 与教务课表同构：{kcmc,tmc,croommc,kcxz,xingqi,djc:number[],zcstr:number[]}
 */
export function addSchedule(semester, schedule) {
	const list = getCustomCourses(semester);
	const items = Array.isArray(schedule) ? schedule : [schedule];
	items.forEach((s) => list.push({ ...s, custom: true }));
	cacheManager.set(CUSTOM_KEY + semester, list);
}
