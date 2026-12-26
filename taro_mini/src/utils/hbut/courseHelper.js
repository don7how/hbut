/**
 * 清洗课程数据：合并同一天内同一课程的不同节次记录
 * @param {Array} courseList - 原始课程数据列表
 * @returns {Array} 清洗后的课程列表，每个对象包含：
 *   kcmc, tmc, croommc, xqmc, jxbzc, kcxz,
 *   zcstr (数组), xf, zongxs, xingqi, djc (数组)
 */
function stripHtml(str) {
  return String(str || '').replace(/<[^>]*>/g, '').trim();
}

export function extractCourseData(courseList) {
  const map = new Map();

  for (const item of courseList) {
    const name = stripHtml(item.kcmc);
    const weeks = String(item.zcstr || '').split(',').map(Number).filter(n => n > 0);
    const day = Number(item.xingqi ?? item.xq);
    const period = Number(item.djc);
    if (!name || !weeks.length || !Number.isInteger(period) || period < 1 ||
        !Number.isInteger(day) || day < 1 || day > 7) continue;
    // 同名课程可能在不同教室或不同时间上课，不能跨教室合并。
    const key = JSON.stringify([item.jxbid, name, weeks, day, item.croommc, item.tmc, item.djs]);

    if (!map.has(key)) {
      // 首次遇到：创建清洗后的对象
      map.set(key, {
        kcmc: name,
        tmc: stripHtml(item.tmc),
        croommc: stripHtml(item.croommc),
        xqmc: item.xqmc,
        jxbzc: stripHtml(item.jxbzc),
        kcxz: item.kcxz,
        zcstr: weeks,
        xf: item.xf,
        zongxs: item.zongxs,
        xingqi: day,
        djc: [period],
        djs: item.djs
      });
    } else {
      // 同一天、同一课程的另一个节次，压入 djc 数组
      map.get(key).djc.push(period);
    }
  }

  const courses = [];
  for (const course of map.values()) {
    const periods = [...new Set(course.djc)].sort((a, b) => a - b);
    let block = [];
    for (const period of periods) {
      if (block.length && period !== block[block.length - 1] + 1) {
        courses.push({ ...course, djc: block });
        block = [];
      }
      block.push(period);
    }
    courses.push({ ...course, djc: block });
  }
  if (courseList.length && !courses.length) throw new Error("课表数据格式无效");
  return courses;
}
