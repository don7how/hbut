import Taro from "@tarojs/taro";
import { runTask } from "./requestControl";

/** 拒绝授权时直接交给天气服务使用默认校园位置，不反复弹设置窗口。 */
export default async function getLocation(options = {}) {
  const { type = "gcj02", altitude = false } = options;
  const deadline = Date.now() + 5000;
  const setting = await runTask(() => Taro.getSetting(), { timeout: 5000 });
  if (setting.authSetting?.["scope.userLocation"] === false) throw new Error("未授权定位");
  const location = await runTask(() => Taro.getLocation({ type, altitude }), {
    timeout: Math.max(1, deadline - Date.now()),
  });
  if (!Number.isFinite(location.latitude) || !Number.isFinite(location.longitude) ||
      Math.abs(location.latitude) > 90 || Math.abs(location.longitude) > 180) {
    throw new Error("定位结果无效");
  }
  return { latitude: location.latitude, longitude: location.longitude };
}
