# taro_mini —— 「咪昵早八课序」前端

「[咪昵早八课序](../README.md)」的前端子项目：**Taro 4.2 + React 18 + Vite**，一套代码编译为微信小程序与 H5。

> 本目录基于 [Spinach 的 taro_mini 模板](https://gitee.com/damn_2/taro_mini)（[GitHub](https://github.com/Spinach5/taro_mini)，MIT）二次开发，见 [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md)。

## 常用命令

```bash
npm install              # 依赖冲突时：npm install --legacy-peer-deps

npm run dev:weapp        # 微信小程序开发（产物在 dist/，用微信开发者工具打开）
npm run dev:h5           # H5 开发（Vite 代理转发学校域名，解决跨域）
npm run build:weapp      # 小程序生产构建
npm run build:h5         # H5 生产构建
```

## 环境变量

首次开发需将仓库根目录的 `.env.example` 复制为本目录下的 `.env.development` 与 `.env.production`，并填入**你自己的**小程序 AppID。`.env.*` 已被 `.gitignore` 忽略，不会进仓库。

## 源码结构

```
src/
├── pages/             # 主包（自定义 TabBar）：首页 / 课程表 / 我的
├── modules/pages/     # 分包（按需加载）：登录、考试、排名、空教室、学籍、
│                      #   办事导航、天气、设置、反馈、运行日志
├── service/hbut/      # 教务系统 API 封装（成绩 / 课表 / 考试 / 学期周次 …），经 index.js 统一导出
├── components/        # SafeAreaView（安全区 + 自定义 TabBar）等公共组件
├── utils/             # 双端请求、CookiesManager、CacheManager、登录加密、凭据存储、运行日志
└── config/api.js      # API 地址与可选微信云托管配置
```

## 双端差异的处理方式

平台差异统一用 Taro 的多端文件后缀实现，构建时按 `TARO_ENV` 自动选择：

- `utils/request.h5.js` —— axios + `taro-axios-adapter`，走 Vite 开发代理；
- `utils/request.weapp.js` —— `Taro.request`，手动处理重定向（最多 5 跳）与表单序列化；
- `utils/loginEncrypt.h5.js` / `loginEncrypt.weapp.js` —— 登录加密的双端实现；
- 小程序通过 HTTPS 直连 `config/api.js` 中的 `API_BASE.backend`；仅在 `CLOUD.env` 非空时改走微信云托管。

## 相关文档

- [项目总览 / 架构说明](../README.md)
- [贡献指南](../CONTRIBUTING.md) · [行为准则](../CODE_OF_CONDUCT.md)
- [免责声明](../DISCLAIMER.md) · [安全政策](../SECURITY.md)
- [第三方声明](../THIRD-PARTY-NOTICES.md)

## 许可证

MIT，见本目录 [LICENSE](./LICENSE)（含上游模板的版权声明）。
