// 小程序分享：转发给朋友（useShareAppMessage）+ 分享到朋友圈（useShareTimeline）
//
// 微信官方规则（https://developers.weixin.qq.com/miniprogram/dev/framework/open-ability/share-timeline.html）：
//   1. 两个能力都要在页面 config 里打开开关：enableShareAppMessage / enableShareTimeline；
//   2. 「分享到朋友圈」的前提是本页必须同时定义「转发给朋友」，二者缺一不可；
//   3. 朋友圈只能分享「当前页」，不支持自定义页面路径，只能通过 query 传参（转发给朋友则可自定义 path）。
//
// 这两个 hook 定义在 @tarojs/plugin-framework-react 运行时里（weapp / H5 共用），
// H5 端只是空注册、永不触发，因此可跨端无条件调用，不会报错。
import { useShareAppMessage, useShareTimeline } from "@tarojs/taro";

const DEFAULT_TITLE = "咪昵早八课序 · 湖工成绩/课表/考试一键查";
const DEFAULT_PATH = "/pages/index/index"; // 转发给朋友时统一落到首页（接收方无需登录即可打开）

/**
 * 统一的小程序分享。默认「转发给朋友」跳首页，「分享到朋友圈」分享当前页。
 * @param {{ title?: string, path?: string, query?: string, imageUrl?: string }} [options]
 *   title    分享标题（两端通用）
 *   path     仅「转发给朋友」生效的落地路径，默认首页
 *   query    仅「分享到朋友圈」生效的当前页参数（如 "id=1&from=timeline"）
 *   imageUrl 自定义分享封面图，不传则由微信自动截取当前页
 */
export default function useShare(options = {}) {
	const { title = DEFAULT_TITLE, path = DEFAULT_PATH, query = "", imageUrl } = options;

	// 转发给朋友 / 群聊
	useShareAppMessage(() => ({
		title,
		path,
		...(imageUrl ? { imageUrl } : {}),
	}));

	// 分享到朋友圈（仅微信；路径固定为当前页，只能带 query）
	useShareTimeline(() => ({
		title,
		query,
		...(imageUrl ? { imageUrl } : {}),
	}));
}
