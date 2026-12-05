import Taro from "@tarojs/taro";
import { SettingsGearButton } from "../../ui/components";

export function PlanningSettingsButton() {
  return (
    <SettingsGearButton
      id="planning-settings-button"
      label="规划设置"
      onClick={() => {
        void Taro.navigateTo({ url: "/planting/pages/settings/index" }).catch(
          () =>
            Taro.showToast({
              title: "暂时无法打开规划设置，请重试",
              icon: "none",
            }),
        );
      }}
    />
  );
}
