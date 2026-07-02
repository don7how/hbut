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
  if (forceRefresh) {
    cacheManager.remove(CACHE_KEY + semester);
    console.log(`[getAllSchedule] 已清除${semester}课表缓存`);
  } else {
    const cached = cacheManager.get(CACHE_KEY + semester);
    if (cached) {
      console.log("[getAllSchedule] 从缓存获取课表");
      return cached;
    }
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
    const url = `admin/pkgl/xskb/sdpkkbList?xnxq=${semester}&xhid=${xhid}`;
    const response = await hbutRequest.get(url, loginConfig);
    return response; // 返回完整响应对象
  };

  try {
    const response = await AutoRetry(fetchSchedule, { maxRetry: 1 });

    if (response.status !== 200) {
      console.warn(`网络请求失败，状态码: ${response.status}`);
    }
    if (response.data.ret !== 0) {
      // 例如选了还没发布课表的未来学期：{"ret":-1,"msg":"学期暂未发布"}
      const e = new Error(response.data.msg || `课表接口返回 ret=${response.data.ret}`);
      e.bizMsg = response.data.msg || "";
      e.ret = response.data.ret;
      throw e;
    }

    const courseData = extractCourseData(response.data.data);
    cacheManager.set(CACHE_KEY + semester, courseData);
    return courseData;
  } catch (error) {
    runtimeLogger.error("AllSchedule", "获取所有课表失败", error);
    throw error;
  }
}
