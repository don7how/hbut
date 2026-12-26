# 后端部署（腾讯云 1Panel）

## 服务器拓扑

| 项 | 值 |
|---|---|
| 服务器 | 腾讯云 Ubuntu `root@VM-0-6-ubuntu`，公网 IP `134.175.187.204` |
| 面板 | 1Panel 2.0.15-lts（应用镜像） |
| 代码目录 | `/home/ubuntu/hbut-backend`（手动复制，非 git clone，无 .git） |
| 镜像 / 容器 | `hbut-backend:latest` / `hbut-backend`，端口映射 `8080->80`，`--restart always` |
| 反向代理 | 1Panel 内置 OpenResty 容器，网站 `porwechat.asia` 代理到 `http://127.0.0.1:8080` |
| Git | Gitee `git@gitee.com:don07/hbut.git`，master |

## 部署流程（每次改后端后）

```bash
cd /home/ubuntu
git clone git@gitee.com:don07/hbut.git hbut-tmp
cp hbut-tmp/server/Server.java hbut-tmp/server/Json.java hbut-tmp/server/index.html hbut-tmp/server/Dockerfile hbut-backend/
rm -rf hbut-tmp
cd hbut-backend
docker build -t hbut-backend:latest .
docker rm -f hbut-backend
docker run -d --name hbut-backend --restart always -p 8080:80 \
  --env-file /root/.config/hbut/weather-T9B77XM45Q.env \
  --mount type=bind,source=/root/.config/hbut/qweather-ed25519.pem,target=/run/secrets/qweather.pem,readonly \
  hbut-backend:latest
curl -s http://127.0.0.1:8080/ | grep 粤ICP
```

最后一条输出含 `粤ICP备2026090595号` 即成功。

服务器无 git 时改用方式 B：1Panel 文件管理器手动上传 `server/` 下 4 个文件（Server.java、Json.java、index.html、Dockerfile）覆盖到 `/home/ubuntu/hbut-backend`，再执行 build/run 三步。

## 公告（无需发版，当前已下线）

后端 `handleNotice` 仍支持 `/api/notice`：工作目录存在 `notice.json` 即弹窗，不存在返回 null。当前已删除该文件+镜像内 COPY 行下线公告。重新启用：放回 `server/notice.json` + 恢复 Dockerfile 的 `COPY notice.json ./`，走上面流程重建容器。小程序端 `app.js` 冷启动拉取 `/api/notice`。

## 已知坑

- **Gitee SSH key**：1Panel 镜像预生成的 `~/.ssh/id_ed25519_1panel` 已被其他账号占用（添加报"当前公钥已被他人使用"）。服务器上重新生成默认名 key 注册 Gitee：
  ```bash
  ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519 -C "hbut-server"
  cat ~/.ssh/id_ed25519.pub   # 粘贴到 https://gitee.com/profile/sshkeys
  ssh -T git@gitee.com        # Hi don07! 即通
  ```
- **www 子域打不开**：证书只签了 `porwechat.asia` 时 `https://www.porwechat.asia` 握手直接被掐断。1Panel 网站加 `www.porwechat.asia` 域名，证书编辑重签（含两 SAN）后重新应用。

## 环境变量

| 变量 | 用途 |
|---|---|
| `PORT` | 监听端口（容器默认 80） |
| `EXIT_SOCKS_PORTS` | 出口节点池（CSV，本地 sing-box/clash SOCKS 端口），空则直连 |
| `QWEATHER_KID` / `QWEATHER_ISS` / `QWEATHER_SUB` | 和风天气凭据 ID、开发者 ID、项目 ID |
| `QWEATHER_PRIVATE_KEY_FILE` | 容器内只读的 Ed25519 私钥文件路径 `/run/secrets/qweather.pem` |
| `QWEATHER_PRIVATE_KEY` | 兼容旧部署的 PKCS8 Base64 私钥，未指定文件时使用 |

## 验证

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://auth.hbut.edu.cn/   # 教务可达（证书过期也应有响应）
curl -s http://127.0.0.1:8080/health                                 # {"ok":true}
curl -s https://porwechat.asia/ | grep 粤ICP                        # 备案页
```
