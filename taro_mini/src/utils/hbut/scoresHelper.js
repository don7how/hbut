/**
 * 提取并清洗成绩数据
 * @param {Array} scores - 原始成绩数组
 * @returns {Array<{xnxq: string, kcmc: string, xf: string, sfbk: string, zhcj: number}>}
 */
export function extractScores(scores) {
  if (!Array.isArray(scores)) return [];
  return scores.map(item => {
    // 去除课程名称前的班号，如 "[20302106A]数字逻辑" => "数字逻辑"
    const cleanName = (item.kcmc || '').replace(/<[^>]*>/g, '').replace(/^\[\S+\]\s*/, '');
    // 处理最终成绩：如果是数字就转数字，否则置0
    let zhcj = Number(item.zhcj);
    if (Number.isNaN(zhcj)) zhcj = 0;
    return {
      xnxq: item.xnxq || '',
      kcmc: cleanName,
      xf: item.xf != null ? String(item.xf) : '',
      sfbk: item.sfbk != null ? String(item.sfbk) : '0',
      zhcj
    };
  });
}

/** 去掉标签、&nbsp; 并 trim */
function stripTag(html) {
  return String(html)
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 取一行里所有单元格（td/th）的纯文本 */
function cellsOf(rowHtml) {
  return (String(rowHtml).match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || []).map(stripTag);
}

/**
 * 解析教务首页（admin/?loginType=1）HTML 里的成绩表。
 * 首页有多张成绩相关表格，目标是 class="table_xfjc table_frozen11 cj" 那张
 * （列：序号/学年学期/课程环节/课程性质/学分/综合成绩，仅含已出分课程）；
 * 优先按 class 定位，退化时按表头文字扫描。解析失败返回空数组（调用方回退到原接口）。
 * @param {string} html 首页整页 HTML
 * @returns {Array<{xnxq: string, kcmc: string, xf: string, kcxz: string, sfbk: string, zhcj: number}>}
 */
export function extractXfjcScores(html) {
  if (typeof html !== 'string' || !html) return [];
  const allTables = html.match(/<table[\s\S]*?<\/table>/gi) || [];
  // class 同时含独立的 table_xfjc 与 cj 的表优先（\b 区分 table_xfjc02 / xfjc 内的 cj）
  const cjTables = allTables.filter((t) =>
    /^<table[^>]*class="[^"]*\btable_xfjc\b[^"]*\bcj\b[^"]*"/i.test(t)
  );
  const tables = cjTables.length ? cjTables : allTables;
  for (const table of tables) {
    const rows = table.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    if (rows.length < 2) continue;

    // 表头：定位各列下标（找不到列则跳过该表）
    const header = cellsOf(rows[0]);
    const colOf = (labels) => header.findIndex((h) => labels.some((l) => h.includes(l)));
    const iXnxq = colOf(['学年学期', '学期']);
    const iName = colOf(['课程环节', '课程名称', '课程']);
    const iType = colOf(['课程性质']);
    const iXf = colOf(['学分']);
    const iCj = colOf(['综合成绩', '成绩']);
    if (iXnxq < 0 || iName < 0 || iCj < 0) continue;

    const out = [];
    for (let r = 1; r < rows.length; r++) {
      const c = cellsOf(rows[r]);
      if (c.length <= Math.max(iXnxq, iName, iCj)) continue;
      const xnxq = c[iXnxq] || '';
      // 只收学期格式合法的数据行，跳过小计/表头重复行
      if (!/^\d{4}-\d{4}-\d$/.test(xnxq)) continue;
      const kcmc = (c[iName] || '').replace(/^\[\S+\]\s*/, '');
      let zhcj = Number(c[iCj]);
      if (Number.isNaN(zhcj)) zhcj = 0;
      out.push({
        xnxq,
        kcmc,
        xf: iXf >= 0 ? c[iXf] || '' : '',
        kcxz: iType >= 0 ? c[iType] || '' : '',
        sfbk: '0',
        zhcj,
      });
    }
    if (out.length) return out;
  }
  return [];
}

/**
 * 只替换最新学期：若 extra 在最新学期的课程数比 original 多，则用 extra 的最新学期整体
 * 覆盖原来的最新学期（其它学期与整体顺序不变）；数量相等或更少则保持 original 不变。
 * @param {Array} original 原接口成绩（全学期）
 * @param {Array} extra 「学分及成绩」接口成绩
 * @param {string} latest 最新学期，如 "2025-2026-2"
 */
export function mergeLatestSemesterScores(original, extra, latest) {
  if (!Array.isArray(original)) return [];
  if (!latest || !Array.isArray(extra) || extra.length === 0) return original;

  const extraLatest = extra.filter((s) => s.xnxq === latest);
  const origLatestCount = original.filter((s) => s.xnxq === latest).length;
  // 一样多或更少 → 用原接口
  if (extraLatest.length <= origLatestCount) return original;

  // 在原数据中「最新学期首次出现」的位置插入 extra 的最新学期，丢弃原最新学期各行
  const result = [];
  let inserted = false;
  for (const item of original) {
    if (item.xnxq === latest) {
      if (!inserted) {
        result.push(...extraLatest);
        inserted = true;
      }
    } else {
      result.push(item);
    }
  }
  if (!inserted) result.push(...extraLatest); // 原数据里本没有该学期
  return result;
}
