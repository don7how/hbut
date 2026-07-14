
export default defineAppConfig({
  lazyCodeLoading: "requiredComponents", // 按需加载
  pages: ["pages/index/index", "pages/course/index", "pages/user/index"],
  permission: {
    "scope.userLocation": {
      desc: "你的位置信息将用于获取当地天气信息" // ⚠️ 必须填写使用说明
    }
  },
  requiredPrivateInfos: ["getLocation"], // 声明需要使用的隐私接口

  window: {
    backgroundTextStyle: "light",
    navigationBarBackgroundColor: "#fff",
    navigationBarTitleText: "咪昵早八课序",
    navigationBarTextStyle: "black",
    navigationStyle: "custom"
  },
  tabBar: {
    custom: true,
    color: "#666666",
    selectedColor: "#007bff",
    backgroundColor: "#ffffff",
    borderStyle: "white",
    list: [
    {
      pagePath: "pages/index/index",
      text: "首页"
    },
    {
      pagePath: "pages/course/index",
      text: "课程"
    },
    {
      pagePath: "pages/user/index",
      text: "我的"
    }]

  },
  // 分包页面：新增页面后需确认 dist/weapp/app.json 同步更新
  subPackages: [
  {
    root: "modules",
    pages: [
    "pages/login/index",
    "pages/affair/index",
    "pages/student/index",
    "pages/exam/index",
    "pages/ranking/index",
    "pages/empty_room/index",
    "pages/runtimeLog/index",
    "pages/settings/index",
    "pages/feedback/index",
    "pages/weather/index",
    "pages/weather/forecast/index"]
  }
],
  // 进入首页后 WiFi 下预下载分包，首次跳转登录/天气等页免等待
  preloadRule: {
    "pages/index/index": {
      network: "wifi",
      packages: ["modules"],
    },
  },

});
