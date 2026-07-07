<div align="center">

<img src="./docs/logo.png" width="150" alt="咪昵早八课序" />

# 咪昵早八课序

**湖北工业大学非官方教务小程序 —— 成绩 / 课表 / 考试，一个应用搞定**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Taro](https://img.shields.io/badge/Taro-4.2-0000d2.svg)](https://github.com/NervJS/taro)
[![React](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)
[![Java](https://img.shields.io/badge/JDK-17-e76f00.svg)](https://adoptium.net/)
[![Platform](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-%E5%BE%AE%E4%BF%A1%E5%B0%8F%E7%A8%8B%E5%BA%8F%20%7C%20H5-07c160.svg)](#快速开始)
[![star](https://gitee.com/don07/hbut/badge/star.svg?theme=dark)](https://gitee.com/don07/hbut)

</div>

> ⚠️ **本项目为个人开发的非官方工具，与湖北工业大学无任何隶属或授权关系**，仅供学习交流与个人使用。请务必阅读[免责声明](./DISCLAIMER.md)。

基于学校统一身份认证（CAS）登录，查询**你本人**的成绩、课表、考试等信息。核心设计原则：**凭据只交给学校官方服务器，成绩数据不落任何第三方服务器**（仅设备内存临时使用）。

## ✨ 功能特性

- 📊 **成绩绩点** —— GPA、平均分、专业排名、已获学分一览
- 📅 **课程表** —— 周次条迷你预览、一键返回本周、划选添加自定义课程、课程详情弹层
- 📝 **考试安排** —— 考试批次、时间、地点查询
- 🏫 **空教室查询** —— 按教学楼 / 时段查找空闲教室
- 👤 **学籍信息** —— 学院、专业、班级等基本信息
- ☁️ **天气与校园资讯** —— 首页聚合天气（Open-Meteo）与学校官网轮播资讯
- 🧭 **办事导航** —— 教务处、学工、后勤、一卡通等官方站点快捷入口
- 🔐 **体验细节** —— 记住密码（本地加密存储）、会话失效自动重登、审核 Mock 模式、内置运行日志便于排障

## 📦 目录结构

```
hbut/
├── taro_mini/                 # 前端：Taro 4.2 + React 18（微信小程序 / H5 双端）
│   ├── src/
│   │   ├── pages/             # 主包：首页 / 课程表 / 我的
│   │   ├── modules/pages/     # 分包：登录、考试、排名、空教室、学籍、办事导航、天气、设置、反馈、运行日志
│   │   ├── service/hbut/      # 教务系统 API 封装（成绩 / 课表 / 考试 / 学期周次 …）
│   │   ├── utils/             # 双端请求、Cookie、缓存、登录加密、凭据存储等
│   │   └── config/api.js      # 各环境 API 地址与微信云托管配置
│   └── ...
├── server/                    # 后端：CAS 登录中转（零依赖 Java 17，含 Dockerfile）
├── Login.java / Grades.java / Json.java   # 最早验证 CAS 流程的本地脚本（存档）
├── .env.example               # 环境变量模板
├── LICENSE / DISCLAIMER.md / SECURITY.md / ...   # 协议与政策文件
└── README.md
```

## 🏗 架构与数据流

微信小程序的 `wx.request` 无法修改 User-Agent，而学校统一认证服务器会拦截微信 UA，因此小程序端登录需经过一个轻量中转后端；**登录之外的全部查询都由用户设备直连学校服务器**：

1. **登录（仅小程序端）**：小程序 → 自建中转后端 →（以 PC 浏览器身份）`auth.hbut.edu.cn` 完成 CAS 认证 → 后端拿到一次性 ticket **不消费**，原样返还小程序；
2. **业务查询**：小程序用 ticket 在**用户设备本机**兑换教务会话，之后成绩 / 课表 / 考试等请求全部为 `用户设备 ⇄ jwxt.hbut.edu.cn` 直连，不经过任何自建或第三方服务器（对学校风控也更友好）；
3. **H5 端**：浏览器直连统一认证与教务系统，无需中转（开发期由 Vite 代理解决跨域）。

中转后端为零依赖纯 Java（JDK 自带 `HttpServer` + `javax.crypto`）：凭据不落盘、会话内存态 5 分钟过期、按学号限频（每小时 10 次）防止把账号刷到锁定。部署于**微信云托管**，小程序经 `wx.cloud.callContainer` 调用——免备案、免配置合法域名。

## 🚀 快速开始

### 前端

```bash
# 1. 配置环境变量（填入你自己的小程序 AppID，切勿使用他人残留的密钥）
cp .env.example taro_mini/.env.development
cp .env.example taro_mini/.env.production

# 2. 安装依赖并启动
cd taro_mini
npm install              # 依赖冲突时：npm install --legacy-peer-deps
npm run dev:weapp        # 微信小程序（用微信开发者工具打开 taro_mini/dist）
npm run dev:h5           # H5
```

### 后端（本地调试）

```bash
cd server
javac -encoding UTF-8 Server.java Json.java
java Server 8765         # 前端开发配置默认连 http://localhost:8765

# 或使用 Docker
docker build -t hbut-backend .
docker run -p 8765:80 hbut-backend
```

### 后端部署（微信云托管）

1. 在[微信云托管控制台](https://cloud.weixin.qq.com/cloudrun)创建环境与服务，上传 `server/` 目录（含 `Dockerfile`）构建部署，监听端口 80；
2. 将环境 ID 与服务名填入 `taro_mini/src/config/api.js` 的 `CLOUD` 配置；
3. 重新编译小程序即可，生产环境调用会自动走 `wx.cloud.callContainer`。

更多开发约定见[贡献指南](./CONTRIBUTING.md)。

## 🔒 隐私与数据流向

| 数据 | 去向 | 说明 |
| ---- | ---- | ---- |
| 学号 / 密码 | 学校统一认证 `auth.hbut.edu.cn` | 按 CAS 标准流程加密提交；小程序端经自建中转后端转发，后端**不落盘**、会话 5 分钟过期、按学号限频 |
| 成绩 / 课表 / 考试等 | `jwxt.hbut.edu.cn` ⇄ 用户设备 | 直连学校教务系统，不经过任何第三方服务器；成绩仅内存缓存，**不写入本地存储** |
| 记住密码 | 仅本机 Storage | AES 加密后存储于用户设备，可随时在登录页清除，不上传 |
| 位置（需用户授权） | Open-Meteo / ipapi.co / BigDataCloud | 仅用于天气展示 |
| 统计 / 埋点 | 无 | 未接入任何统计、广告或用户行为分析 SDK |

应用内登录页内置《用户协议》与《隐私政策》，首次登录需勾选同意。

## 🤝 参与贡献

欢迎 Issue 与 Pull Request！请先阅读：

- [贡献指南](./CONTRIBUTING.md) —— 开发环境、分支流程、Commit 规范（Conventional Commits）
- [行为准则](./CODE_OF_CONDUCT.md)
- 安全漏洞请走 [安全政策](./SECURITY.md) 的邮件渠道，**不要**发公开 Issue

联系邮箱：**missionfox77@outlook.com**

## 🙏 致谢与开源依赖

本项目基于以下优秀的开源项目与服务构建，完整清单及许可证见 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)：

- 前端脚手架基于 [Spinach 的 taro_mini 模板](https://gitee.com/damn_2/taro_mini)（[GitHub](https://github.com/Spinach5/taro_mini)，MIT）二次开发
- [Taro](https://github.com/NervJS/taro) · [React](https://react.dev/) · [Taro UI](https://github.com/NervJS/taro-ui) · [taro-icons](https://github.com/Jeepeng/taro-icons) · [Vite](https://vitejs.dev/)
- [axios](https://github.com/axios/axios) · [axios-taro-adapter](https://github.com/SpringHgui/axios-taro-adapter) · [jsencrypt](https://github.com/travist/jsencrypt) · [wx-jsencrypt](https://github.com/muumlover/jsencrypt) · [crypto-js](https://github.com/brix/crypto-js) · [CloudBase JS SDK](https://github.com/TencentCloudBase/cloudbase-js-sdk)
- 天气数据：[Open-Meteo](https://open-meteo.com/)（CC BY 4.0，*Weather data by Open-Meteo.com*）；定位：[ipapi.co](https://ipapi.co/)、[BigDataCloud](https://www.bigdatacloud.com/)
- 托管：[微信云托管](https://cloud.weixin.qq.com/cloudrun)；后端镜像：[Eclipse Temurin](https://adoptium.net/)

## 📄 许可证

本项目以 [MIT 协议](./LICENSE) 开源。使用本项目即表示你同意[免责声明](./DISCLAIMER.md)的全部内容。

如学校相关部门或权利人对本项目有任何疑义，请邮件联系 **missionfox77@outlook.com**，我们将及时处理。
