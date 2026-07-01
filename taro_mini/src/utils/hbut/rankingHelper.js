// 解析「学生成绩排名(个人)」页面 getXscjpm 返回的 HTML
// 页面结构：一张 stu-table（个人信息 + 平均学分绩点/算术平均分）
//          一张 detail-table（排名方式 × 学院(年级)/专业/班级 的「名次/总数」）

/** 去掉标签、&nbsp; 并 trim */
function stripTags(html) {
	return String(html)
		.replace(/<[^>]*>/g, "")
		.replace(/&nbsp;/gi, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/** 去掉 HTML 注释（detail-table 里有被注释掉的空行） */
function stripComments(html) {
	return String(html).replace(/<!--[\s\S]*?-->/g, "");
}

/** 按 class 名截取某张 table 的 HTML 片段 */
function getTableByClass(html, className) {
	const re = new RegExp(
		`<table[^>]*class="[^"]*${className}[^"]*"[\\s\\S]*?<\\/table>`,
		"i",
	);
	const m = html.match(re);
	return m ? m[0] : "";
}

/** 取一张 table 里所有 <tr> 的内部 HTML */
function getRows(tableHtml) {
	const clean = stripComments(tableHtml);
	const rows = [];
	const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
	let m;
	while ((m = trRe.exec(clean)) !== null) {
		rows.push(m[1]);
	}
	return rows;
}

/** 取一行里所有单元格（td/th）的纯文本 */
function getCells(rowHtml) {
	const cells = [];
	const tdRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
	let m;
	while ((m = tdRe.exec(rowHtml)) !== null) {
		cells.push(stripTags(m[1]));
	}
	return cells;
}

/** 把 "69/262" 解析成 { rank, total, percent, text } */
function parseRatio(text) {
	const t = stripTags(text);
	const m = t.match(/(\d+)\s*\/\s*(\d+)/);
	if (!m) return { text: t || "", rank: null, total: null, percent: null };
	const rank = parseInt(m[1], 10);
	const total = parseInt(m[2], 10);
	// percent：0~1，越小越靠前（名次/总人数）
	const percent = total > 0 ? rank / total : null;
	return { text: `${rank}/${total}`, rank, total, percent };
}

/**
 * 解析排名 HTML
 * @param {string} html getXscjpm 返回的整页 HTML
 * @returns {{
 *   hasData: boolean,
 *   gpa: string,          // 平均学分绩点
 *   avgScore: string,     // 算术平均分
 *   student: object|null, // 个人信息
 *   rankings: Array<{ type, value, college, major, class_ }>
 * }}
 */
export function extractRanking(html) {
	if (typeof html !== "string" || !html.trim()) {
		throw new Error("排名数据为空");
	}

	// 不是排名页：可能是登录页 / 空数据
	if (!/detail-table/.test(html) || !/排名方式/.test(html)) {
		if (/login|密码|用户名/i.test(html)) {
			throw new Error("登录失效，请重新登录");
		}
		return {
			hasData: false,
			gpa: "",
			avgScore: "",
			student: null,
			rankings: [],
		};
	}

	// 1) 个人信息 + 汇总
	const stuTable = getTableByClass(html, "stu-table");
	const stuCells = getRows(stuTable).reduce(
		(acc, row) => acc.concat(getCells(row)),
		[],
	);
	// 单元格形如「姓名：张家铭」，按全角/半角冒号拆分
	const pick = (label) => {
		const cell = stuCells.find((c) => c.indexOf(label) === 0);
		if (!cell) return "";
		const idx = cell.search(/[：:]/);
		return idx >= 0 ? cell.slice(idx + 1).trim() : "";
	};
	const student = {
		name: pick("姓名"),
		stuId: pick("学号"),
		grade: pick("年级"),
		college: pick("学院"),
		major: pick("专业"),
		className: pick("班级"),
	};
	const gpa = pick("平均学分绩点");
	const avgScore = pick("算术平均分");

	// 2) 排名表：跳过表头(排名方式)与空行
	const detailTable = getTableByClass(html, "detail-table");
	const rankings = [];
	for (const row of getRows(detailTable)) {
		const cells = getCells(row);
		if (cells.length < 4) continue;
		if (!cells[0] || cells[0] === "排名方式") continue;
		const type = cells[0];
		let value = "";
		if (/绩点/.test(type)) value = gpa;
		else if (/平均分/.test(type)) value = avgScore;
		rankings.push({
			type,
			value,
			college: parseRatio(cells[1]), // 学院(年级)
			major: parseRatio(cells[2]), // 专业
			class_: parseRatio(cells[3]), // 班级
		});
	}

	return {
		hasData: rankings.length > 0,
		gpa,
		avgScore,
		student,
		rankings,
	};
}
