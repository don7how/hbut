// 根据环境判断使用代理还是直接请求
const isH5 = process.env.TARO_ENV === "h5";

// H5 环境使用代理，其他情况使用完整域名
export const API_BASE = {
	hbut:  isH5 ? "/hbut" : "https://jwxt.hbut.edu.cn",
	// 统一身份认证 CAS 服务器（H5 直连走代理；weapp 因微信UA被墙，改走我们自己的后端）
	auth:  isH5 ? "/hbut_auth" : "https://auth.hbut.edu.cn",
	// 我们自己的 CAS 登录中转后端：本地测试用 localhost:8765，上线后改成你的服务器 https 域名
	backend: isH5 ? "/casbackend" : "http://localhost:8765",
	hbut_www: isH5 ? "/hbut_www" : "https://www.hbut.edu.cn",
	gitee:  isH5 ? "/gitee/" : "https://gitee.com/",
	ipapi :  isH5 ? "/ipapi" : "https://ipapi.co/",
	bigdata:  isH5 ? "/bigdata" : "https://api.bigdatacloud.net",
	open_meteo:  isH5 ? "/open_meteo" : "https://api.open-meteo.com/",
	// 和风天气专属 API Host（天气 + GeoAPI 同一域名，JWT 认证，token 由自建后端签发）
	qweather: isH5 ? "/qweather" : "https://q75ctwxkku.re.qweatherapi.com",
    server: isH5 ? "server" : "https://spinach.cc.cd/",
	captcha: isH5 ? "/captcha" : "https://captcha.chaoxing.com/captcha",
	isbn: isH5 ? "/isbn" : "https://data.isbn.work",
};

// 微信云托管（仅 weapp 生产环境用）。
// 填了 env 后，weapp 调后端会自动走 wx.cloud.callContainer —— 免备案、免配置 request 合法域名，
// 由微信通道直连你的容器。在「微信云托管控制台」创建环境+服务后填写：
//   env     —— 环境 ID（形如 prod-xxxxxx，控制台首页/环境设置可见）
//   service —— 服务名称（你创建服务时取的名字，需与控制台一致）
// 留空则 weapp 仍走下面 API_BASE.backend（本地 http://localhost:8765 调试用）。
export const CLOUD = {
	env: "prod000-d8g9nuyxebc3b3ecf",
	// 服务名(不是版本名!)。版本是 hbut-backend-00N，服务名就是 hbut-backend。
	service: "hbut-backend",
};
