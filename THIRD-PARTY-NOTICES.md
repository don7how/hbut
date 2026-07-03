# 第三方声明（Third-Party Notices）

本项目使用了下列开源软件与第三方服务，在此对所有作者与维护者表示感谢。
各依赖的完整许可证文本见其源码仓库或 `taro_mini/node_modules/<包名>/LICENSE`。

## 1. 上游模板

前端 `taro_mini/` 基于 **Spinach** 的开源模板 [taro_mini](https://gitee.com/damn_2/taro_mini) 二次开发（[GitHub 镜像](https://github.com/Spinach5/taro_mini)），该模板以 MIT 协议发布，原始版权声明保留如下：

```
MIT License

Copyright (c) 2026 Spinach

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 2. 运行时依赖（前端）

| 组件 | 许可证 | 仓库 / 主页 |
| ---- | ------ | ----------- |
| Taro（`@tarojs/*`） | MIT | https://github.com/NervJS/taro |
| React / React DOM | MIT | https://github.com/facebook/react |
| Taro UI（`taro-ui`） | MIT | https://github.com/NervJS/taro-ui |
| taro-icons | MIT | https://github.com/Jeepeng/taro-icons |
| axios | MIT | https://github.com/axios/axios |
| axios-taro-adapter | MIT | https://github.com/SpringHgui/axios-taro-adapter |
| taro-axios-adapter | MIT | https://www.npmjs.com/package/taro-axios-adapter |
| jsencrypt | MIT | https://github.com/travist/jsencrypt |
| wx-jsencrypt | ISC | https://github.com/muumlover/jsencrypt |
| crypto-js | MIT | https://github.com/brix/crypto-js |
| CloudBase JS SDK（`@cloudbase/js-sdk`） | Apache-2.0 | https://github.com/TencentCloudBase/cloudbase-js-sdk |
| @babel/runtime | MIT | https://github.com/babel/babel |
| Rollup | MIT | https://github.com/rollup/rollup |

## 3. 主要开发依赖

| 组件 | 许可证 | 仓库 / 主页 |
| ---- | ------ | ----------- |
| Vite | MIT | https://github.com/vitejs/vite |
| Babel | MIT | https://github.com/babel/babel |
| ESLint（含 `eslint-config-taro` 等） | MIT | https://github.com/eslint/eslint |
| Stylelint | MIT | https://github.com/stylelint/stylelint |
| husky | MIT | https://github.com/typicode/husky |
| lint-staged | MIT | https://github.com/lint-staged/lint-staged |
| commitlint | MIT | https://github.com/conventional-changelog/commitlint |
| esbuild | MIT | https://github.com/evanw/esbuild |
| terser | BSD-2-Clause | https://github.com/terser/terser |
| taro-svg-generator | MIT | https://github.com/JichenZhang/taro-svg-generator |

## 4. 后端

`server/` 为零依赖纯 Java 实现，仅使用 JDK 自带的 `com.sun.net.httpserver` 与 `javax.crypto`，不包含任何第三方代码。

- Docker 基础镜像：[Eclipse Temurin](https://adoptium.net/)（OpenJDK 17，GPLv2 + Classpath Exception）。仅作为运行环境使用，不影响本项目自身代码的 MIT 许可。

## 5. 第三方数据与服务

| 服务 | 用途 | 条款 / 说明 |
| ---- | ---- | ----------- |
| [Open-Meteo](https://open-meteo.com/) | 天气数据 | 数据以 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 提供，须署名：**Weather data by Open-Meteo.com**；免费额度仅限非商业用途 |
| [ipapi.co](https://ipapi.co/) | IP 归属地定位（天气兜底） | 免费额度，见其服务条款 |
| [BigDataCloud](https://www.bigdatacloud.com/) | 逆地理编码 | 免费客户端 API，见其服务条款 |
| [微信云托管](https://cloud.weixin.qq.com/cloudrun)（腾讯云 CloudBase Run） | 中转后端托管、`wx.cloud.callContainer` 调用通道 | 使用者需自行开通并遵守其服务协议 |
| 湖北工业大学各官方站点（`*.hbut.edu.cn`） | 统一身份认证、教务数据查询、校园资讯，以及办事导航中的官网外链 | 本项目仅以普通客户端身份、凭用户本人授权访问；数据与商标权利均归学校所有 |

## 6. 模板残留说明

代码中还残留有上游模板的少量配置与工具函数（如 `captcha.chaoxing.com`、`data.isbn.work`、`spinach.cc.cd` 相关地址及 `serverRequest.*.js`），**当前均无任何页面实际调用**，本应用运行时不会向这些地址发送请求。列于此处仅为如实说明代码来源。

---

如发现本文件遗漏了某个依赖或署名，请提 Issue 或邮件联系 missionfox77@outlook.com，我们会尽快补充。
