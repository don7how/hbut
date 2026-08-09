# 微信云托管 / 任意容器平台通用镜像
# 这个后端是零依赖的纯 Java（只用 JDK 自带的 com.sun.net.httpserver / javax.crypto），
# 所以镜像里只需要一个 JDK，把两个源文件编译好直接跑即可。
FROM eclipse-temurin:17-jdk-jammy
# 若云托管构建时拉取上面这个基础镜像失败（网络问题），可改用：
#   FROM openjdk:17-jdk-slim

# 锁定 UTF-8 locale：源码含中文注释/中文返回，编译和运行都必须按 UTF-8，否则编译报
# “GBK/ASCII 不可映射字符”而失败，运行时中文也会乱码。
ENV LANG=C.UTF-8 LC_ALL=C.UTF-8

WORKDIR /app

# 只拷源码，在镜像内编译（不依赖本地 .class，避免 JDK 版本不一致）
COPY Server.java Json.java ./
# 备案落地页：根路径由 Server 返回（见 handleRoot）
COPY index.html ./
# 公告：/api/notice 读取（见 handleNotice），改内容不用重新编译
COPY notice.json ./
RUN javac -encoding UTF-8 Server.java Json.java

# 微信云托管默认监听端口为 80。Server 会优先读环境变量 PORT。
# 如果你在云托管「服务设置」里把监听端口改成别的，记得同步改这里的 PORT。
ENV PORT=80
EXPOSE 80

CMD ["java", "-Dfile.encoding=UTF-8", "Server"]
