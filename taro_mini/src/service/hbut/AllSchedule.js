// 获取所有课表
import cacheManager from "../../utils/memoryCache";
import { hbutRequest } from "../../utils/request";
import { getXhid } from "./GetXhid";
import { extractCourseData } from "../../utils/hbut/courseHelper";
import { AutoRetry } from "./autoRetry";
import runtimeLogger from "../../utils/runtimeLogger";
import { isMockMode, mockAllSchedule } from "./mock";

const CACHE_KEY = "v3_All_COURSE_";

export async function getAllSchedule(forceRefresh = false, semester) {
  if (isMockMode()) return mockAllSchedule();
  console.log(`[getAllSchedule] semester:${semester}`);
  if (!forceRefresh) {
    const cached = cacheManager.get(CACHE_KEY + semester);
    if (cached) return cached;
  }

  // 实际请求函数
  const fetchSchedule = async () => {
    const xhid = await getXhid();
    const loginConfig = {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Referer: "https://jwxt.hbut.edu.cn",
        Origin: "https://jwxt.hbut.edu.cn",
      },
      withCredentials: true,
    };
    // 学生端「我的课表」默认查本部、全学期。xhid 来自当前登录会话。
    const url = `/admin/xsd/pkgl/xskb/sdpkkbList?xnxq=${encodeURIComponent(semester)}` +
      `&xhid=${encodeURIComponent(xhid)}&xqdm=1&zdzc=&zxzc=&xskbxslx=0`;
    const response = await hbutRequest.get(url, loginConfig);
    return response; // 返回完整响应对象
  };

  try {
    const response = await AutoRetry(fetchSchedule, { maxRetry: 1 });

    if (response.status !== 200) {
      throw new Error(`网络请求失败，状态码: ${response.status}`);
    }
    if (response.data?.ret !== 0) {
      // 例如选了还没发布课表的未来学期：{"ret":-1,"msg":"学期暂未发布"}
      const e = new Error(response.data?.msg || "课表数据获取失败");
      e.bizMsg = response.data?.msg || "";
      e.ret = response.data?.ret;
      throw e;
    }

    if (!Array.isArray(response.data.data)) throw new Error("课表数据格式无效");
    const courseData = extractCourseData(response.data.data);
    cacheManager.set(CACHE_KEY + semester, courseData);
    return courseData;
  } catch (error) {
    if (!error.accessDenied && !error.cancelled && !error.sessionExpired) {
      runtimeLogger.error("AllSchedule", "获取所有课表失败", error);
    }
    throw error;
  }
}
