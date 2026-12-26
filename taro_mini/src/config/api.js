// 微信小程序直接请求完整域名
export const API_BASE = {
	hbut: "https://jwxt.hbut.edu.cn",
	// CAS 登录、公告和天气凭证：直连自建服务器。
	backend: "https://porwechat.asia",
	hbut_www: "https://www.hbut.edu.cn",
	// 和风天气专属 API Host（天气 + GeoAPI 同一域名，JWT 认证，token 由自建后端签发）
	qweather: "https://q75ctwxkku.re.qweatherapi.com",
};

// 默认直连 API_BASE.backend，须在微信公众平台配置 request 合法域名。
// 如需改回微信云托管，再填写环境 ID 和服务名；只要 env 非空就会优先走云托管。
export const CLOUD = {
	env: "",
	service: "",
};
