import { Button, Switch, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import {
  isSettingsEventSelected,
  settingsEventChange,
  settingsEvents,
} from "../../features/settings/events";
import { useMobile } from "../../platform/state";
import { Heading, Notice, Page } from "../../ui/components";
import common from "../../ui/mobile.module.scss";
import styles from "../../features/settings/settings.module.scss";

export default function EventsPage() {
  const { preferences, updatePreferences, storageError } = useMobile();
  return (
    <Page detail>
      <Heading title="事件" />
      {storageError && <Notice>{storageError}</Notice>}
      <View className={common.card}>
        {settingsEvents.map((event) => (
          <View
            className={common.setting}
            key={event.id}
            data-event-id={event.id}
          >
            <View className={styles.eventRow}>
              <View className={styles.eventName}>
                <Text className={styles.eventLabel}>{event.label}</Text>
                <Button
                  className={styles.infoButton}
                  aria-label={`查看${event.label}说明`}
                  onClick={(click) => {
                    click.stopPropagation();
                    void Taro.showModal({
                      title: event.label,
                      content: event.description,
                      showCancel: false,
                      confirmText: "知道了",
                    }).catch(() => {
                      void Taro.showToast({
                        title: "暂时无法打开说明，请重试",
                        icon: "none",
                      });
                    });
                  }}
                >
                  ⓘ
                </Button>
              </View>
              <Switch
                className={styles.eventSwitch}
                color="#456a4e"
                checked={isSettingsEventSelected(event, preferences)}
                onChange={(change) =>
                  updatePreferences(
                    settingsEventChange(
                      event,
                      change.detail.value,
                      preferences,
                    ),
                  )
                }
                aria-label={event.label}
              />
            </View>
          </View>
        ))}
      </View>
    </Page>
  );
}
