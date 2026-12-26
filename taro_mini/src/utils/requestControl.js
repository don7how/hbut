import Taro from "@tarojs/taro";

export const REQUEST_TIMEOUT = 15000;
const pending = new Set();
export class RequestCancelledError extends Error {
  constructor() {
    super("已取消加载");
    this.name = "RequestCancelledError";
    this.cancelled = true;
  }
}
export function currentPage() {
  const pages = Taro.getCurrentPages();
  return pages[pages.length - 1];
}
// 原生任务支持 abort 时中止网络；云托管等不可中止的任务忽略迟到结果。
export function runTask(start, { timeout = REQUEST_TIMEOUT, owner = currentPage() } = {}) {
  return new Promise((resolve, reject) => {
    let task;
    let settled = false;
    let timer;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pending.delete(entry);
      if (error) reject(error);
      else resolve(value);
    };
    const stop = (error) => {
      finish(error);
      try { task?.abort?.(); } catch (_) { /* 任务可能已结束 */ }
    };
    const entry = { owner, cancel: () => stop(new RequestCancelledError()) };
    pending.add(entry);
    timer = setTimeout(() => {
      const error = new Error("请求超时，请重试");
      error.timeout = true;
      stop(error);
    }, timeout);
    try {
      task = start();
      Promise.resolve(task).then((value) => finish(null, value), (error) => finish(error));
    } catch (error) { finish(error); }
  });
}
export function cancelPageRequests(owner = currentPage()) {
  for (const entry of [...pending]) {
    if (entry.owner === owner) entry.cancel();
  }
}
