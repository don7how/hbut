import Taro from "@tarojs/taro";

export const RUNTIME_LOGS_CACHE_KEY = "RUNTIME_LOGS";
const CACHE_KEY = RUNTIME_LOGS_CACHE_KEY;

/** 日志读写直连 storage，避免与 cache 错误处理循环依赖 */
function readLogsRaw() {
	try {
		const raw = Taro.getStorageSync(CACHE_KEY);
		if (!raw) return [];
		const data = raw?.data ?? raw;
		return Array.isArray(data) ? data : [];
	} catch {
		return [];
	}
}

const MAX_LOGS = 500;
const FLUSH_DELAY = 1000; // 落盘节流：短时间密集打日志只写一次 Storage

const LEVELS = {
	DEBUG: "DEBUG",
	INFO: "INFO",
	WARN: "WARN",
	ERROR: "ERROR",
};

function pad2(n) {
	return String(n).padStart(2, "0");
}

function formatTime(ts) {
	const d = new Date(ts);
	return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function serializeExtra(extra) {
	if (extra == null) return "";
	if (extra instanceof Error) {
		return extra.stack || extra.message || String(extra);
	}
	if (typeof extra === "object") {
		try {
			return JSON.stringify(extra);
		} catch {
			return String(extra);
		}
	}
	return String(extra);
}

/**
 * 日志常驻内存，Storage 只在启动时读一次；写入走异步 + 节流，
 * 避免每条日志同步读写整个 500 条数组阻塞主线程（此前是热路径大头）。
 */
class RuntimeLogger {
	constructor() {
		this._logs = readLogsRaw();
		this._flushTimer = null;
	}

	_scheduleFlush(immediate = false) {
		if (immediate) {
			if (this._flushTimer) {
				clearTimeout(this._flushTimer);
				this._flushTimer = null;
			}
			this._flush();
			return;
		}
		if (this._flushTimer) return;
		this._flushTimer = setTimeout(() => {
			this._flushTimer = null;
			this._flush();
		}, FLUSH_DELAY);
	}

	_flush() {
		try {
			// 异步写，不阻塞调用方；失败静默（下次追加会再试）
			Taro.setStorage({
				key: CACHE_KEY,
				data: { data: this._logs, timestamp: Date.now() },
			}).catch(() => {});
		} catch {
			/* ignore */
		}
	}

	_append(level, tag, message, extra) {
		const entry = {
			id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
			time: Date.now(),
			level,
			tag: tag || "App",
			message: message || "",
			extra: serializeExtra(extra),
		};

		this._logs.push(entry);
		if (this._logs.length > MAX_LOGS) {
			this._logs.splice(0, this._logs.length - MAX_LOGS);
		}
		// 错误日志立即落盘（应用随时可能被杀），其余节流合并写
		this._scheduleFlush(level === LEVELS.ERROR);

		const line = this.formatEntry(entry);
		switch (level) {
			case LEVELS.ERROR:
				console.error(line, extra ?? "");
				break;
			case LEVELS.WARN:
				console.warn(line, extra ?? "");
				break;
			case LEVELS.DEBUG:
				console.debug(line, extra ?? "");
				break;
			default:
				console.log(line, extra ?? "");
		}
		return entry;
	}

	formatEntry(entry) {
		const extraPart = entry.extra ? ` | ${entry.extra}` : "";
		return `[${formatTime(entry.time)}] [${entry.level}] [${entry.tag}] ${entry.message}${extraPart}`;
	}

	debug(tag, message, extra) {
		return this._append(LEVELS.DEBUG, tag, message, extra);
	}

	info(tag, message, extra) {
		return this._append(LEVELS.INFO, tag, message, extra);
	}

	warn(tag, message, extra) {
		return this._append(LEVELS.WARN, tag, message, extra);
	}

	error(tag, message, extra) {
		return this._append(LEVELS.ERROR, tag, message, extra);
	}

	getLogs() {
		return this._logs.slice();
	}

	getTextForCopy() {
		if (this._logs.length === 0) return "";
		return this._logs.map((e) => this.formatEntry(e)).join("\n");
	}

	clear() {
		this._logs = [];
		if (this._flushTimer) {
			clearTimeout(this._flushTimer);
			this._flushTimer = null;
		}
		try {
			Taro.removeStorageSync(CACHE_KEY);
		} catch {
			/* ignore */
		}
	}
}

const runtimeLogger = new RuntimeLogger();
export default runtimeLogger;
