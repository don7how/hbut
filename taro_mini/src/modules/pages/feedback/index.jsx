import { View, Text } from "@tarojs/components";
import Taro from "@tarojs/taro";
import HeadStatus from "../../../components/HeadStatus";
import SafeAreaView from "../../../components/SafeAreaView";
import { AtIcon } from "taro-ui";
import "./index.css";

const CONTACT_EMAIL = "missionfox77@outlook.com";

export default function Index() {
  const handleCopyEmail = () => {
    Taro.setClipboardData({
      data: CONTACT_EMAIL,
      success: () => {
        Taro.showToast({ title: "邮箱已复制", icon: "success" });
      },
    });
  };

  return (
    <SafeAreaView>
      <View className="uniform-page-header">
        <AtIcon
          value="arrow-left"
          color="#ffffff"
          onClick={() => Taro.navigateBack()}
        />
        <HeadStatus text="反馈与建议" />
      </View>

      <View className="feedback-content">
        <View className="feedback-card feedback-contact-card bora">
          <View className="feedback-contact-icon">
            <AtIcon value="mail" size={30} color="var(--fb-accent, #2563eb)" />
          </View>
          <Text className="feedback-contact-title">联系我们</Text>
          <Text className="feedback-contact-desc">
            如果您在使用过程中遇到问题，或有任何建议，欢迎通过邮箱与我们联系，我们会尽快回复。
          </Text>

          <View className="feedback-email-row bora">
            <Text className="feedback-email-text">{CONTACT_EMAIL}</Text>
            <View
              className="feedback-copy-btn bora"
              onClick={handleCopyEmail}
            >
              <Text className="feedback-copy-btn-text">复制邮箱</Text>
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}
