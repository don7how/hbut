import { getSemesterList, getCurrentWeek, getAllWeek, getAllSchedule, getTimeTable, getExtroInfo } from "./index";
import { getCachedCourse, saveCachedCourse, validSnapshot } from "./courseCache";
import userManager from "./userInfo";
import { RequestCancelledError } from "../utils/requestControl";

const versions = new Map();

export async function loadCourseSemesters() {
  try {
    const list = await getSemesterList(true);
    if (!Array.isArray(list) || !list.length) throw new Error("暂无学期数据");
    return { list, stale: false };
  } catch (error) {
    if (error.cancelled) throw error;
    const cached = getCachedCourse();
    if (!cached) throw error;
    return { list: cached.semesterList, stale: true };
  }
}

/** 必需数据失败时只回退同账号、同学期快照，绝不把别的学期拼进当前表。 */
export async function loadCourseData(semester, semesterList, forceRefresh = true) {
  const account = userManager.getAccount().stuId;
  const requestKey = `${account}_${semester}`;
  const version = (versions.get(requestKey) || 0) + 1;
  versions.set(requestKey, version);
  const cached = getCachedCourse(semester);
  const results = await Promise.allSettled([
    getAllSchedule(forceRefresh, semester), getAllWeek(semester, forceRefresh),
    getTimeTable(semester, forceRefresh), getCurrentWeek(), getExtroInfo(semester, forceRefresh),
  ]);
  for (const result of results) {
    if (result.status === "rejected" && result.reason?.cancelled) throw result.reason;
  }
  if (userManager.getAccount().stuId !== account || versions.get(requestKey) !== version) throw new RequestCancelledError();
  const [schedule, weeks, times, week, practice] = results;
  const essentialError = [schedule, weeks, times].find((r) => r.status === "rejected");
  const data = {
    semester, semesterList,
    courses: schedule.value, weeks: weeks.value, timeTable: times.value,
    currentWeek: week.status === "fulfilled" ? Number(week.value) : cached?.currentWeek,
    practiceData: practice.status === "fulfilled" ? practice.value : (cached?.practiceData || []),
    savedAt: Date.now(),
  };
  if (essentialError || !validSnapshot(data)) {
    if (cached) return { ...cached, semesterList, stale: true };
    throw essentialError?.reason || new Error("课表基础数据不完整，请重试");
  }
  saveCachedCourse(data);
  return { ...data, stale: false, partial: week.status === "rejected" || practice.status === "rejected" };
}
