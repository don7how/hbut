// 微信小程序直接请求完整域名
export const API_BASE = {
	hbut: "https://jwxt.hbut.edu.cn",
	// 我们自己的 CAS 登录中转后端：本地测试用 localhost:8765，上线走微信云托管（见下方 CLOUD）
	backend: "http://localhost:8765",
	hbut_www: "https://www.hbut.edu.cn",
	// 和风天气专属 API Host（天气 + GeoAPI 同一域名，JWT 认证，token 由自建后端签发）
	qweather: "https://q75ctwxkku.re.qweatherapi.com",
};

// 微信云托管。
// 填了 env 后，调后端会自动走 wx.cloud.callContainer —— 免备案、免配置 request 合法域名，
// 由微信通道直连你的容器。在「微信云托管控制台」创建环境+服务后填写：
//   env     —— 环境 ID（形如 prod-xxxxxx，控制台首页/环境设置可见）
//   service —— 服务名称（你创建服务时取的名字，需与控制台一致）
// 留空则走上面 API_BASE.backend（本地 http://localhost:8765 调试用）。
export const CLOUD = {
	env: "prod000-d8g9nuyxebc3b3ecf",
	// 服务名(不是版本名!)。版本是 hbut-backend-00N，服务名就是 hbut-backend。
	service: "hbut-backend",
};
