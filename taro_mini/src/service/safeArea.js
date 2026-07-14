import Taro from "@tarojs/taro";
import cacheManager from "../utils/cache"; // 导入 CacheManager 实例（默认无前缀，或自定义）

class SafeAreaManager {
	constructor() {
		this.safeAreaTop = 44;
		this.safeAreaBottom = 34;
		this.isReady = false;
		this.cacheKey = "safeArea"; // 缓存 key（由 cacheManager 决定是否加前缀）
		this._syncCache = null;
	}

	// 同步获取安全距离（优先内存，其次缓存，最后默认值）
	getSafeAreaSync() {
		if (this._syncCache) {
			return this._syncCache;
		}
		const cached = cacheManager.get(this.cacheKey);
		if (cached && typeof cached === "object") {
			const { top, bottom } = cached;
			this._syncCache = { top, bottom };
			return { top, bottom };
		}
		return { top: 44, bottom: 34 };
	}

	// 初始化。getWindowInfo 是同步 API（基础库 2.20.1+），首帧即可拿到真实安全区。
	init(forceRefresh = false) {
		if (this.isReady && !forceRefresh) return this.getValues();

		// 1. 尝试从缓存读取
		if (!forceRefresh) {
			const cached = cacheManager.get(this.cacheKey);
			if (cached && typeof cached === "object") {
				this.applyValues(cached);
				this._syncCache = { top: this.safeAreaTop, bottom: this.safeAreaBottom };
				return this.getValues();
			}
		}

		// 2. 获取窗口信息
		try {
			const res = Taro.getWindowInfo();
			const { safeArea, statusBarHeight } = res;
			let top, bottom;
			if (safeArea) {
				top = safeArea.top || 44;
				const rawbottom = safeArea.bottom;
				bottom = rawbottom && rawbottom < 200 ? rawbottom : 0;
			} else {
				top = statusBarHeight || 44;
				bottom = 0;
			}

			const values = { top, bottom };
			this.applyValues(values);
			cacheManager.set(this.cacheKey, values, null); // 永不过期
			this.isReady = true;
			this._syncCache = { top, bottom };
			return this.getValues();
		} catch (error) {
			console.error("获取安全距离失败，使用默认值:", error);
			const defaultValues = { top: 44, bottom: 34 };
			this.applyValues(defaultValues);
			this.isReady = true;
			this._syncCache = { ...defaultValues };
			return this.getValues();
		}
	}

	// 应用数值到实例属性
	applyValues(values) {
		this.safeAreaTop = values.top;
		this.safeAreaBottom = values.bottom;
	}

	// 获取当前值
	getValues() {
		return {
			top: this.safeAreaTop,
			bottom: this.safeAreaBottom,
			isReady: this.isReady,
		};
	}
}

const safeAreaManager = new SafeAreaManager();
safeAreaManager.init(); // 初始化
export const getSafeArea = () => safeAreaManager.getSafeAreaSync();
