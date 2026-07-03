# 贡献指南（Contributing）

感谢你有兴趣为「咪昵早八课序」贡献代码！本文档说明如何搭建开发环境、提交 Issue 与 Pull Request。

参与本项目前，请先阅读[行为准则](./CODE_OF_CONDUCT.md)与[免责声明](./DISCLAIMER.md)。

## 提交 Issue

- Bug 反馈请按 Issue 模板填写：所在平台（微信小程序 / H5）、复现步骤、期望与实际表现；
- 可附上小程序内「运行日志」页面的截图或导出内容，**务必先打码学号、姓名等个人信息**；
- ⚠️ 切勿在 Issue 中粘贴真实的学号 + 密码、完整成绩单截图等敏感内容；
- 安全漏洞请**不要**提公开 Issue，走[安全政策](./SECURITY.md)的邮件渠道。

## 开发环境

| 工具 | 版本要求 |
| ---- | -------- |
| Node.js | ≥ 18（CI 使用 22） |
| JDK | 17（仅开发后端时需要） |
| 微信开发者工具 | 最新稳定版（仅调试小程序端需要） |

### 前端（taro_mini/）

```bash
# 1. 配置环境变量：复制根目录 .env.example 到 taro_mini/ 下
#    并填入你自己的小程序 AppID（切勿使用他人残留的密钥）
cp .env.example taro_mini/.env.development
cp .env.example taro_mini/.env.production

cd taro_mini
npm install            # 依赖冲突时：npm install --legacy-peer-deps

npm run dev:weapp      # 微信小程序（用微信开发者工具打开 taro_mini/dist 目录）
npm run dev:h5         # H5（Vite 代理已配置好学校域名的转发）
```

### 后端（server/）

```bash
cd server
javac -encoding UTF-8 Server.java Json.java
java Server 8765       # 前端开发配置默认连 http://localhost:8765

# 或使用 Docker：
docker build -t hbut-backend .
docker run -p 8765:80 hbut-backend
```

## 分支与 Pull Request

1. Fork 本仓库（https://gitee.com/don07/hbut）到你的账户；
2. 从 `master` 拉出功能分支，命名如 `feat/xxx`、`fix/xxx`、`docs/xxx`；
3. 开发并自测（小程序端 + H5 端如涉及双端逻辑，两端都要验证）；
4. 推送到你的 Fork，向本仓库 `master` 分支发起 Pull Request，按 PR 模板填写。

一个 PR 只做一件事；较大的改动建议先开 Issue 讨论方案。

## Commit 规范

本项目通过 husky + commitlint 强制 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：

```
<type>: <描述>

# 例如：
feat: 课表支持长按删除自定义课程
fix: 修复会话失效后未自动重登的问题
docs: 补充云托管部署说明
```

常用 `type`：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `chore`。

## 代码风格

- ESLint（`eslint-config-taro`）与 Stylelint 已配置，提交时由 lint-staged 自动检查；
- 平台差异代码使用 Taro 的多端文件后缀（`*.h5.js` / `*.weapp.js`），不要在业务代码里写一堆 `process.env.TARO_ENV` 分支；
- 涉及学校接口的封装统一放在 `taro_mini/src/service/hbut/`。

## 红线（务必遵守）

- 🚫 不要提交 `.env.*`（`.env.example` 除外）、`project.private.config.json`、真实成绩导出（`grades_raw.json` 等）——`.gitignore` 已覆盖，请勿强行 `git add -f`；
- 🚫 不要在代码、注释、测试数据中出现任何真实的学号、密码、姓名；
- 🚫 不要移除中转后端的限频保护，或加入对学校服务器的高频轮询；
- 🚫 不要引入未经许可证审查的依赖（新增依赖请在 PR 中说明其许可证，并同步更新 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)）。

## 许可

提交贡献即表示你同意你的代码以本项目的 [MIT 协议](./LICENSE)发布。
