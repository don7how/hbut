import { View, Text } from "@tarojs/components";
import Taro from "@tarojs/taro";
import "./GridItem.css";
import { MaterialCommunityIcons } from "taro-icons";
import runtimeLogger from "../utils/runtimeLogger";

const PRIMARY = "#47a5fd";

// 将 16 进制颜色转换为带透明度的 rgba，用于图标底色（浅色/暗色都适配）
function hexToRgba(hex, alpha) {
  const value = (hex || PRIMARY).replace("#", "");
  const full = value.length === 3
    ? value.split("").map((c) => c + c).join("")
    : value;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default function GridItem({
  url,
  appId, // 提供后点击跳转到其他小程序（优先于 url）
  icon,
  text = "无",
  className = "",
  color = PRIMARY,
  developing = false,
  onClick = () => {},
  navigate = true,
  navigateType = "navigateTo",
}) {
  const handleClick = async () => {
    onClick();

    // 跳转到其他小程序（微信会弹系统确认框）
    if (appId && !developing) {
      if (process.env.TARO_ENV !== "weapp") {
        Taro.showToast({ title: "请在微信小程序中使用", icon: "none" });
        return;
      }
      try {
        await Taro.navigateToMiniProgram({ appId });
      } catch (error) {
        const msg = (error && error.errMsg) || "";
        // 用户在确认框点了「取消」不算错误
        if (msg.indexOf("cancel") === -1) {
          runtimeLogger.error("Navigate", `跳转小程序失败: ${appId}`, error);
          Taro.showToast({ title: "跳转失败", icon: "none", duration: 1600 });
        }
      }
      return;
    }

    // 功能开发中：提示并阻止跳转
    if (developing || !url) {
      Taro.showToast({
        title: "🚧 开发中，敬请期待",
        icon: "none",
        duration: 1600,
      });
      return;
    }

    if (!navigate) return;

    try {
      switch (navigateType) {
        case "navigateTo":
          await Taro.navigateTo({ url });
          break;
        case "redirectTo":
          await Taro.redirectTo({ url });
          break;
        case "reLaunch":
          await Taro.reLaunch({ url });
          break;
        case "switchTab":
          await Taro.switchTab({ url });
          break;
        default:
          await Taro.navigateTo({ url });
      }
    } catch (error) {
      runtimeLogger.error("Navigate", `跳转失败: ${url}`, error);
      Taro.showToast({
        title: "🚧 开发中，敬请期待",
        icon: "none",
        duration: 1600,
      });
    }
  };

  return (
    <View className={`grid-item ${className}`} onClick={handleClick}>
      <View
        className="grid-icon-tile"
        style={{ background: hexToRgba(color, 0.14) }}
      >
        <MaterialCommunityIcons
          name={`${icon}`}
          className="grid-icon"
          color={color}
          size={40}
        />
      </View>
      <Text className="grid-text">{text}</Text>
    </View>
  );
}
