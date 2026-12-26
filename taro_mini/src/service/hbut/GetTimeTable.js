import { getSortedClassTimes } from "../../utils/hbut/timeHelper";
import { getSemesterCalendar } from "./GetAllWeek";
import { isMockMode, mockTimeTable } from "./mock";

export async function getTimeTable(semester, forceRefresh = false) {
	if (isMockMode()) return mockTimeTable();
	const calendar = await getSemesterCalendar(semester, forceRefresh);
	const times = getSortedClassTimes(calendar.data?.jcsjszList);
	if (!times.length) throw new Error("本学期暂无节次信息");
	return times;
}
