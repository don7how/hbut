# hbut 查成绩小程序

帮湖北工业大学同学查成绩的微信小程序。基于统一身份认证（CAS）登录，查询成绩 / 课表 / 考试等，**成绩数据不落本地**（仅内存临时使用）。

## 目录结构

- `taro_mini/` —— 小程序前端（Taro 4 + React，可编译为微信小程序 / H5）
- `server/` —— CAS 登录中转后端（零依赖 Java，含 `Dockerfile`，部署于微信云托管）
- 根目录的 `Login.java` / `Grades.java` / `Json.java` —— 最早验证 CAS 登录流程的本地脚本

## 架构要点

- 微信小程序 `wx.request` 不能改 User-Agent，而统一认证服务器对微信 UA 会拦截，故 weapp 登录走 `server/` 后端（用 PC 身份完成认证），之后查询全程走用户设备 IP（风控友好）。
- 后端通过**微信云托管**部署，小程序用 `wx.cloud.callContainer` 调用，免备案、免配置合法域名。
- H5 端直连统一认证（用户自己浏览器 IP）。

## 本地开发

```bash
cd taro_mini
npm install
npm run dev:weapp   # 微信小程序
npm run dev:h5      # H5
```

> 首次需复制根目录 `.env.example` 为 `taro_mini/.env.development`、`taro_mini/.env.production`，填入**你自己的** AppID 等。切勿使用从他人 fork 残留的密钥。

## 后端部署（微信云托管）

把 `server/` 目录（含 `Dockerfile`）上传到微信云托管构建部署，监听端口 80；再把环境 ID 填入 `taro_mini/src/config/api.js` 的 `CLOUD.env`。
