import { View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { useState, useCallback } from "react";
import GridItem from "./GridItem";

const STORAGE_KEY_FEATURES = "settings_feature_toggles";
const ALWAYS_VISIBLE = [
  { url: "/modules/pages/exam/index", icon: "clipboard-text-outline", text: "考试" },
  { url: "/modules/pages/student/index", icon: "finance", text: "成绩" },
  { url: "/modules/pages/empty_room/index", icon: "door-open", text: "空教室" },
];

const TOGGLEABLE = [
  { key: "other", url: "/modules/pages/affair/index", icon: "plus-box-multiple-outline", text: "办事指南" },
];

function getStoredFeatures() {
  try {
    const stored = Taro.getStorageSync(STORAGE_KEY_FEATURES);
    if (stored && typeof stored === "object") return stored;
  } catch { /* ignore */ }
  return {};
}

export default function GridContainer({ className = "" }) {
  const [features, setFeatures] = useState(() => getStoredFeatures());

  const refreshFeatures = useCallback(() => {
    setFeatures(getStoredFeatures());
  }, []);

  useDidShow(() => {
    refreshFeatures();
  });

  const visibleItems = TOGGLEABLE.filter((item) => features[item.key] === true);
  const gridItems = [...ALWAYS_VISIBLE, ...visibleItems];

  return (
    <View
      className={`${className}`}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, 1fr)",
        gap: "10px",
        padding: "15px",
        background: "var(--color-bg-card, #fff)",
        borderRadius: "16px",
      }}
    >
      {gridItems.map((item, index) => (
        <GridItem
          key={index}
          url={item.url}
          icon={item.icon}
          text={item.text}
        />
      ))}
    </View>
  );
}
