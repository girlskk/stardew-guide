import { View } from "@tarojs/components";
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
  EventSelectionSummary,
  ModSelectionEntry,
} from "../../features/settings/selection-entry";
import styles from "../../ui/mobile.module.scss";
import settingStyles from "../../features/settings/settings.module.scss";
import { CalculationAssumptions } from "../../features/settings/assumptions";

export default function SettingsPage() {
  const { preferences, updatePreferences, storageError } = useMobile();
  return (
    <Page>
      <Heading title="我的" />
      {storageError && <Notice>{storageError}</Notice>}
      <View className={`${styles.card} ${settingStyles.summaryCard}`}>
        <ModSelectionEntry selectedMods={preferences.selectedMods} summary />
        <EventSelectionSummary />
      </View>
      <SectionTitle title="职业" />
      <View className={styles.card} role="table" aria-label="职业">
        <View
          className={`${settingStyles.professionRow} ${settingStyles.professionHeader}`}
          role="row"
        >
          <View className={settingStyles.professionColumn} role="columnheader">
            技能
          </View>
          <View className={settingStyles.professionColumn} role="columnheader">
            5 级职业
          </View>
          <View className={settingStyles.professionColumn} role="columnheader">
            10 级职业
          </View>
        </View>
        {skills.map((skill) => {
          const selected = preferences.professions[skill.id];
          const branch = skill.branches.find(
            (candidate) => candidate.id === selected.level5,
          );
          return (
            <View
              className={settingStyles.professionRow}
              key={skill.id}
              role="row"
              data-skill-id={skill.id}
              data-native-skill-id={String(skill.nativeSkillId)}
            >
              <View className={settingStyles.skillLabel} role="rowheader">
                {skill.name}
              </View>
              <View className={styles.professionChoice} role="cell">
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
              {branch ? (
                <View className={styles.professionChoice} role="cell">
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
              ) : (
                <View
                  className={settingStyles.professionUnavailable}
                  role="cell"
                  aria-label="先选择 5 级职业"
                >
                  —
                </View>
              )}
            </View>
          );
        })}
      </View>
      <CalculationAssumptions />
    </Page>
  );
}
