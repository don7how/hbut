// 获取空教室
import { hbutRequest } from "../../utils/request";
import { extractEmpytClassRoom } from "../../utils/hbut/emptyClassRoom";
import runtimeLogger from "../../utils/runtimeLogger";
import { isMockMode, mockEmptyRoom } from "./mock";

export async function getEmptyRoom(Building, weekNum, week, sectionStr) {
  if (isMockMode()) return mockEmptyRoom();
  const params = new URLSearchParams({
    "page.size": "100",
    jxldm: Building,
    zcStr: String(weekNum),
    xqStr: String(week),
    jcStr: sectionStr,
  });
  const query = params.toString();

  try {
    const response = await hbutRequest.get(
      `/admin/system/jxzy/jsxx/getKxjscx?${query}`,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Referer: "https://jwxt.hbut.edu.cn",
          Origin: "https://jwxt.hbut.edu.cn",
        },
      },
    );

    const json = response.data;
    if (json.ret !== 0) {
      console.warn("[getEmptyRoom] 接口返回异常:", json);
      throw new Error(`空教室查询失败 (ret=${json.ret}): ${json.msg || ""}`);
    }

    const results = json.results;
    if (!results || !Array.isArray(results) || results.length === 0) {
      return [];
    }

    return extractEmpytClassRoom(results);
  } catch (error) {
    runtimeLogger.error("GetEmptyRoom", "获取空教室失败", error);
    if (error instanceof Error) throw error;
    console.warn("获取空教室失败：" + error);
    throw error;
  }
}
