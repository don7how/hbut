// 获取空教室
import { hbutRequest } from "../../utils/request";
import { extractEmpytClassRoom } from "../../utils/hbut/emptyClassRoom";
import runtimeLogger from "../../utils/runtimeLogger";
import { isMockMode, mockEmptyRoom } from "./mock";
import { AutoRetry } from "./autoRetry";

const PAGE_SIZE = 50;

export async function getEmptyRoomPage(building, weekNum, week, sectionStr, page = 1) {
  if (isMockMode()) {
    const rooms = mockEmptyRoom();
    return { rooms, total: rooms.length, hasMore: false };
  }
  const filters = {
    xqdm: "",
    jxldm: building,
    jsmc: "",
    jsrlMin: "",
    jsrlMax: "",
    jslx: "",
    type: "1",
    zcStr: String(weekNum),
    xqStr: String(week),
    jcStr: sectionStr,
    begintime: "",
    endtime: "",
  };
  const form = {
    queryFields: "id,jsbh,jsmc,jslx,zdskrnrs,jxlmc,szlc,gnqmc,xqmc,",
    _search: "false",
    nd: Date.now(),
    "page.size": PAGE_SIZE,
    "page.pn": page,
    sort: "id",
    order: "asc",
    ...filters,
  };
  // 教务列表同时接收筛选值与对应的 query 字段。
  for (const [key, value] of Object.entries(filters)) form[`query.${key}||`] = value;

  try {
    const response = await AutoRetry(() => hbutRequest.post(
      "/admin/xsd/pkgl/kjscx/getKxjscx?gridtype=jqgrid",
      form,
      { headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } },
    ));

    const json = response.data;
    if (response.status !== 200 || json?.ret !== 0 || !Array.isArray(json.results)) {
      throw new Error(json?.msg || "空教室查询失败，请重试");
    }

    const rooms = extractEmpytClassRoom(json.results);
    const total = Number(json.total);
    return { rooms, total, hasMore: rooms.length > 0 && page < Number(json.totalPages) };
  } catch (error) {
    if (error.accessDenied || error.cancelled || error.sessionExpired) throw error;
    runtimeLogger.error("GetEmptyRoom", "获取空教室失败", error);
    throw error;
  }
}

// 保留原有列表调用方式。
export async function getEmptyRoom(...args) {
  return (await getEmptyRoomPage(...args)).rooms;
}
