import { useEffect, useState } from "react";
import { View, Text } from "@tarojs/components";
import { AtIcon } from "taro-ui";

export default function Loading({ text = "加载中..." }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 15000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={{ display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", minHeight: "55vh", padding: "24px 0" }}
    >
      <AtIcon value="loading" size={56} className="spin-icon"
        color="var(--color-primary, #47a5fd)"
      />
      <Text style={{ marginTop: "12px", fontSize: "16px", color: "var(--color-text, #2c3e50)" }}>
        {slow ? "加载较慢，可直接返回或切换页面" : text}
      </Text>
    </View>
  );
}
