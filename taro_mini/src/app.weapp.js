import Taro, { useLaunch } from "@tarojs/taro";
import "./app.css";
import "taro-ui/lib/style/index.scss";
import "taro-icons/scss/MaterialCommunityIcons.scss";
import runtimeLogger from "./utils/runtimeLogger";
import { CLOUD } from "./config/api";

function App({ children }) {
	useLaunch(async () => {
		runtimeLogger.info("App", `应用启动 (${process.env.TARO_ENV || "unknown"})`);
		// 配置了微信云托管环境才初始化云能力（callContainer 调后端的前提）
		if (CLOUD && CLOUD.env) {
			try {
				Taro.cloud.init();
			} catch (e) {
				runtimeLogger.warn("App", "云能力初始化失败", e);
			}
		}
	});

	return children;
}

export default App;
