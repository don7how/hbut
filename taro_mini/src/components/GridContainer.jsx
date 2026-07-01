import { View, Text } from "@tarojs/components";
import GridItem from "./GridItem";
import "./GridContainer.css";

const GRID_ITEMS = [
  { url: "/modules/pages/exam/index", icon: "clipboard-text-outline", text: "考试", color: "#7c6cff" },
  { url: "/modules/pages/student/index", icon: "finance", text: "成绩", color: "#47a5fd" },
  { url: "/modules/pages/ranking/index", icon: "podium", text: "排名", color: "#ff9f43" },
  { url: "/modules/pages/empty_room/index", icon: "door-open", text: "空教室", color: "#2ecc8f" },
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
    </View>
  );
}
