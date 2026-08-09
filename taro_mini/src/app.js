import { createElement } from "react";
import Taro, { useLaunch } from "@tarojs/taro";
import "./app.css"; // 含和风天气图标子集字体（.qi-*，首页 chip 与天气分包共用）
// taro-ui 按需引样式：全量 index.scss 会产出 ~900KB 的 vendors.wxss。
// 项目只用 AtIcon 与 AtActivityIndicator（后者内部渲染 AtLoading）。
import "taro-ui/lib/style/components/icon.scss";
import "taro-ui/lib/style/components/loading.scss";
import "taro-ui/lib/style/components/activity-indicator.scss";
// Material 图标用子集字体（全量 scss 含 539KB 字体 + 223KB 类定义）。
// 新增图标：把 name 加进 scripts/gen-mdi-subset.py 的 USED 后重新生成。
import "./styles/mdi-subset.scss";
import runtimeLogger from "./utils/runtimeLogger";
import { ThemeProvider } from "./utils/theme";
import { CLOUD } from "./config/api";
import { getNotice } from "./service/notice";

function App({ children }) {
	useLaunch(() => {
		runtimeLogger.info("App", "应用启动");

		// 配置了微信云托管环境才初始化云能力（callContainer 调后端的前提）
		if (CLOUD && CLOUD.env) {
			try {
				Taro.cloud.init();
			} catch (e) {
				runtimeLogger.warn("App", "云能力初始化失败", e);
			}
		}

		// 后端公告：每次冷启动拉一次，有公告则弹窗（改后端 notice.json 即可换内容，无需发版）
		getNotice().then((notice) => {
			if (notice && notice.title && notice.content) {
				Taro.showModal({
					title: notice.title,
					content: notice.content,
					showCancel: false,
					confirmText: "知道了",
				});
			}
		});

		// 微信自带小程序更新：冷启动异步下载新版本包，就绪后提示重启生效
		if (Taro.canIUse("getUpdateManager")) {
			const updateManager = Taro.getUpdateManager();
			updateManager.onUpdateReady(() => {
				Taro.showModal({
					title: "更新提示",
					content: "新版本已经准备好，是否重启应用？",
					confirmText: "立即重启",
					cancelText: "稍后",
					success: (res) => {
						if (res.confirm) updateManager.applyUpdate();
					},
				});
			});
			updateManager.onUpdateFailed(() => {
				runtimeLogger.warn("App", "新版本下载失败，将在下次冷启动重试");
			});
		}
	});

	// weapp 构建管线不转译 .js 入口里的 JSX，这里必须用 createElement。
	return createElement(ThemeProvider, null, children);
}

export default App;
