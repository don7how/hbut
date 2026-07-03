import { View, Text } from "@tarojs/components";
import GridItem from "./GridItem";
import "./GridContainer.css";

const GRID_ITEMS = [
  { url: "/modules/pages/exam/index", icon: "clipboard-text-outline", text: "考试", color: "#7c6cff" },
  { url: "/modules/pages/student/index", icon: "finance", text: "成绩", color: "#47a5fd" },
  { url: "/modules/pages/ranking/index", icon: "podium", text: "排名", color: "#ff9f43" },
  { url: "/modules/pages/empty_room/index", icon: "door-open", text: "空教室", color: "#2ecc8f" },
];

// 跳转到其他小程序的入口（微信会弹系统确认框）
const EXTERNAL_ITEMS = [
  { appId: "wxd9ae3c4e7d2436e2", icon: "shield-check", text: "保卫处", color: "#ff6b6b" },
  { appId: "wx9c15c5c2eb9ef929", icon: "compass", text: "湖工导航", color: "#00bcd4" },
  { appId: "wxa12e276d077bf409", icon: "moped", text: "电自管理", color: "#6c7cff" },
  { appId: "wx278283883c249e3e", icon: "bike", text: "小塔出行", color: "#ff7eb6" },
];

export default function GridContainer({ className = "" }) {
  return (
    <View className={`grid-container ${className}`}>
      <View className="grid-section-header">
        <View className="grid-section-bar" />
        <Text className="grid-section-title">校园服务</Text>
        <Text className="grid-section-subtitle">常用功能</Text>
      </View>
      <View className="grid-body">
        {GRID_ITEMS.map((item, index) => (
          <GridItem
            key={index}
            url={item.url}
            icon={item.icon}
            text={item.text}
            color={item.color}
            developing={item.developing}
          />
        ))}
      </View>

      <View className="grid-section-header grid-section-more">
        <View className="grid-section-bar" />
        <Text className="grid-section-title">更多服务</Text>
        <Text className="grid-section-subtitle">跳转至第三方小程序</Text>
      </View>
      <View className="grid-body">
        {EXTERNAL_ITEMS.map((item) => (
          <GridItem
            key={item.appId}
            appId={item.appId}
            icon={item.icon}
            text={item.text}
            color={item.color}
          />
        ))}
      </View>
    </View>
  );
}
