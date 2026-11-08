import { Text, View } from "@tarojs/components";
import {
  selectProfession,
  skills,
} from "../../../../core/domains/professions/catalogue";
import { useMobile } from "../../platform/state";
import {
  Choice,
  Heading,
  Notice,
  Page,
  SectionTitle,
} from "../../ui/components";
import {
  isSettingsEventSelected,
  settingsEvents,
} from "../../features/settings/events";
import {
  ModSelectionEntry,
  SelectionEntry,
} from "../../features/settings/selection-entry";
import styles from "../../ui/mobile.module.scss";
import settingStyles from "../../features/settings/settings.module.scss";

export default function SettingsPage() {
  const { preferences, updatePreferences, storageError } = useMobile();
  const selectedEvents = settingsEvents.filter((event) =>
    isSettingsEventSelected(event, preferences),
  );
  return (
    <Page>
      <Heading title="我的" />
      {storageError && <Notice>{storageError}</Notice>}
      <SectionTitle title="Mod" />
      <ModSelectionEntry />
      <SectionTitle title="事件" />
      <SelectionEntry
        label="选择事件"
        route="/pages/events/index"
        tags={selectedEvents.map((event) => ({
          id: event.id,
          label: event.summaryLabel,
        }))}
        showAdd={selectedEvents.length < settingsEvents.length}
      />
      <SectionTitle title="职业" />
      <View className={styles.card}>
        {skills.map((skill) => {
          const selected = preferences.professions[skill.id];
          const branch = skill.branches.find(
            (candidate) => candidate.id === selected.level5,
          );
          return (
            <View
              className={`${styles.setting} ${settingStyles.professionRow}`}
              key={skill.id}
              data-skill-id={skill.id}
              data-native-skill-id={String(skill.nativeSkillId)}
            >
              <Text className={settingStyles.skillLabel}>{skill.name}</Text>
              <View className={settingStyles.skillChoices}>
                <View className={styles.professionChoice}>
                  <Text className={styles.professionLevel}>5 级职业</Text>
                  <Choice
                    label={`${skill.name}5级职业`}
                    value={selected.level5 ?? ""}
                    options={[
                      { value: "", label: "未选择" },
                      ...skill.branches.map((candidate) => ({
                        value: candidate.id,
                        label: candidate.name,
                      })),
                    ]}
                    onChange={(id) =>
                      updatePreferences({
                        professions: selectProfession(
                          preferences.professions,
                          skill.id,
                          5,
                          id || null,
                        ),
                      })
                    }
                  />
                </View>
                {branch && (
                  <View className={styles.professionChoice}>
                    <Text className={styles.professionLevel}>10 级职业</Text>
                    <Choice
                      label={`${skill.name}10级职业`}
                      value={selected.level10 ?? ""}
                      options={[
                        { value: "", label: "未选择" },
                        ...branch.children.map(([id, name]) => ({
                          value: id,
                          label: name,
                        })),
                      ]}
                      onChange={(id) =>
                        updatePreferences({
                          professions: selectProfession(
                            preferences.professions,
                            skill.id,
                            10,
                            id || null,
                          ),
                        })
                      }
                    />
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </Page>
  );
}
