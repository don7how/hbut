import cache from "../utils/cache";
import userManager from "./userInfo";

function key() {
  const user = userManager.getValues();
  if (!user.stuId) return null;
  return `courseSnapshot_v1_${user.isMock ? "mock" : "real"}_${user.university}_${user.stuId}`;
}
export function validSnapshot(data) {
  return !!data && typeof data.semester === "string" &&
    Array.isArray(data.semesterList) && data.semesterList.includes(data.semester) &&
    Array.isArray(data.courses) && data.courses.every((c) => Array.isArray(c.djc) && Array.isArray(c.zcstr)) &&
    Array.isArray(data.weeks) && data.weeks.length > 0 && data.weeks.every((w) => Number(w.zc) > 0) &&
    Array.isArray(data.timeTable) && data.timeTable.length > 0 &&
    data.timeTable.every((t) => Number(t.jc) > 0);
}
export function getCachedCourse(semester) {
  const accountKey = key();
  if (!accountKey) return null;
  const saved = cache.get(accountKey);
  const data = saved?.semesters?.[semester || saved.latestSemester];
  return validSnapshot(data) && (!semester || data.semester === semester) ? data : null;
}
export function saveCachedCourse(data) {
  const accountKey = key();
  if (!accountKey || !validSnapshot(data)) return false;
  const saved = cache.get(accountKey) || {};
  return cache.set(accountKey, {
    latestSemester: data.semester,
    semesters: { ...saved.semesters, [data.semester]: data },
  });
}
