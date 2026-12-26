// 教务时间为本地时间，按数字构造 Date，避免 iOS 解析带空格的日期字符串。
export function parseExamTime(value) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})$/.exec(String(value || "").trim());
  if (!match) return null;
  const [year, month, day, hour, minute, endHour, endMinute] = match.slice(1).map(Number);
  const start = new Date(year, month - 1, day, hour, minute);
  const end = new Date(year, month - 1, day, endHour, endMinute);
  if (start.getMonth() !== month - 1 || start.getDate() !== day ||
      hour > 23 || endHour > 23 || minute > 59 || endMinute > 59 || end < start) return null;
  return { start, end };
}

/**
 * 提取考试信息
 * @param {Object} raw - 原始 JSON 对象
 * @returns {{ total: number, exams: Array<{ kcmc: string, jsmc: string, kssj: string, ksfs: string, kspcmc: string, zwh: string|number }> }}
 */
export function extractExamInfo(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      total: 0,
      exams: []
    };
  }

  const { total, results } = raw;
  const parsedTotal = Number.parseInt(total, 10);
  const safeTotal = Number.isNaN(parsedTotal) ? 0 : parsedTotal;

  const exams = (Array.isArray(results) ? results : [])
    .map(item => ({
      kcmc: (item.kcmc || '').replace(/<[^>]*>/g, ''),
      jsmc: (item.jsmc || '').replace(/<[^>]*>/g, ''),
      kssj: item.kssj || '',
      ksfs: item.ksfs || '',
      kspcmc: item.kspcmc || '',
      zwh: item.zwh || ''
    }))
    .sort((a, b) => {
      const timeA = parseExamTime(a.kssj)?.start.getTime() ?? Number.MAX_SAFE_INTEGER;
      const timeB = parseExamTime(b.kssj)?.start.getTime() ?? Number.MAX_SAFE_INTEGER;
      return timeA - timeB;
    });

  return {
    total: safeTotal,
    exams
  };
}
