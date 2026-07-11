import Taro, { useLaunch } from "@tarojs/taro";
import "./app.css"; // 含和风天气图标子集字体（.qi-*，首页 chip 与天气分包共用）
import "taro-ui/lib/style/index.scss";
import runtimeLogger from "./utils/runtimeLogger";
import { ThemeProvider } from "./utils/theme";
import "taro-icons/scss/MaterialCommunityIcons.scss";

function App({ children }) {
	useLaunch(async () => {
		runtimeLogger.info("App", `应用启动 (${process.env.TARO_ENV || "unknown"})`);

		// 微信自带小程序更新：冷启动异步下载新版本包，就绪后提示重启生效
		if (process.env.TARO_ENV === "weapp" && Taro.canIUse("getUpdateManager")) {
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
	return <ThemeProvider>{children}</ThemeProvider>;
}

export default App;
