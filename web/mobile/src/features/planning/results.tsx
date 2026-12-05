import { Button, ScrollView, Text, View } from "@tarojs/components";
import { useMemo, useState, type ReactNode } from "react";
import { EmptyState, Fact } from "../../ui/components";
import catalogue from "../../ui/catalogue-card.module.scss";
import styles from "../../ui/mobile.module.scss";
import layout from "./results.module.scss";

interface ResultField {
  readonly label: string;
  readonly value: ReactNode;
  readonly singleLine?: boolean;
}

export interface PlanningRow {
  readonly id: string;
  readonly title: string;
  readonly group?: { readonly id: string; readonly title: string };
  readonly titleSuffix?: ReactNode;
  readonly subtitle?: string;
  readonly fields: readonly ResultField[];
  readonly details?: readonly ResultField[];
  readonly actions?: ReactNode;
}

export function PlanningResultToolbar({
  count,
  sortControl,
  viewControl,
}: {
  count: number;
  sortControl?: ReactNode;
  viewControl?: ReactNode;
}) {
  return (
    <View className={layout.toolbar}>
      <Text className={styles.muted} data-planning-result-count="true">
        共 {count} 条结果
      </Text>
      {sortControl}
      {viewControl && <View className={layout.end}>{viewControl}</View>}
    </View>
  );
}

export function PlanningViewToggle({
  listMode,
  onToggle,
  id = "planting-result-view-toggle",
}: {
  listMode: boolean;
  onToggle: () => void;
  id?: string;
}) {
  return (
    <Button
      id={id}
      className={layout.viewToggle}
      aria-label={listMode ? "切换为卡片展示" : "切换为列表展示"}
      onClick={onToggle}
    >
      <View
        className={listMode ? layout.cardsIcon : layout.listIcon}
        aria-hidden
      />
    </Button>
  );
}

function ResultDetails({ row }: { row: PlanningRow }) {
  return (
    <View className={styles.facts}>
      {row.details?.map(({ label, value, singleLine }) => (
        <Fact key={label} label={label} singleLine={singleLine ?? false}>
          {value}
        </Fact>
      ))}
    </View>
  );
}

function DetailsButton({
  row,
  expanded,
  onClick,
  withActions = false,
}: {
  row: PlanningRow;
  expanded: boolean;
  onClick: () => void;
  withActions?: boolean;
}) {
  if (!row.details?.length && !(withActions && row.actions)) {
    return null;
  }
  return (
    <Button
      className={styles.linkButton}
      aria-expanded={expanded}
      aria-label={`${expanded ? "收起" : "展开"}${row.title}明细`}
      onClick={onClick}
    >
      {expanded ? "收起明细" : "查看明细"}
    </Button>
  );
}

function renderRows(
  rows: readonly PlanningRow[],
  renderRow: (row: PlanningRow) => ReactNode,
  columnCount?: number,
) {
  type Group = {
    group: NonNullable<PlanningRow["group"]>;
    members: PlanningRow[];
  };
  const blocks: (Group | PlanningRow)[] = [];
  let active: Group | undefined;
  for (const row of rows) {
    if (!row.group) {
      active = undefined;
      blocks.push(row);
    } else if (active?.group.id === row.group.id) {
      active.members.push(row);
    } else {
      active = { group: row.group, members: [row] };
      blocks.push(active);
    }
  }
  return blocks.map((block) => {
    if (!("members" in block)) {
      return renderRow(block);
    }
    const { group, members } = block;
    const heading = (
      <Text className={layout.groupTitle} data-planning-group-title={group.id}>
        {group.title}
      </Text>
    );
    return (
      <View
        key={"group-" + group.id}
        className={layout.resultGroup}
        data-planning-group={group.id}
        role={columnCount ? "rowgroup" : "group"}
        aria-label={group.title}
      >
        {columnCount ? (
          <View className={layout.groupHeader} role="row">
            <View role="rowheader" aria-colspan={columnCount}>
              {heading}
            </View>
          </View>
        ) : (
          heading
        )}
        {members.map(renderRow)}
      </View>
    );
  });
}

function ResultList({
  rows,
  columns,
  title,
  expanded,
  toggle,
}: {
  rows: readonly PlanningRow[];
  columns: readonly string[];
  title: string;
  expanded: string | null;
  toggle: (id: string) => void;
}) {
  const cells = columns.map((label, index) => ({
    label,
    className: rows[0]?.fields[index]?.singleLine
      ? `${layout.cell} ${layout.singleLineCell}`
      : layout.cell,
  }));
  return (
    <ScrollView
      scrollX
      className={layout.scroll}
      data-planning-result-list="true"
    >
      <View className={layout.table} role="table" aria-label={title + "列表"}>
        <View className={`${layout.line} ${layout.header}`} role="row">
          <View className={layout.anchor} role="columnheader">
            <Text>{title}</Text>
          </View>
          {cells.map(({ label, className }) => (
            <View className={className} role="columnheader" key={label}>
              <Text>{label}</Text>
            </View>
          ))}
        </View>
        {renderRows(
          rows,
          (row) => (
            <View key={row.id} data-planning-row={row.id}>
              <View className={layout.line} role="row">
                <View className={layout.anchor} role="rowheader">
                  <View className={catalogue.nameLine}>
                    <Text className={layout.name}>{row.title}</Text>
                    {row.titleSuffix}
                  </View>
                  {row.subtitle && (
                    <Text className={styles.english}>{row.subtitle}</Text>
                  )}
                  <DetailsButton
                    row={row}
                    expanded={expanded === row.id}
                    onClick={() => toggle(row.id)}
                    withActions
                  />
                </View>
                {cells.map(({ label, className }, index) => (
                  <View className={className} role="cell" key={label}>
                    {row.fields[index]?.value ?? "—"}
                  </View>
                ))}
              </View>
              {expanded === row.id &&
                Boolean(row.details?.length || row.actions) && (
                  <View className={layout.inlineDetails}>
                    {row.details && <ResultDetails row={row} />}
                    {row.actions}
                  </View>
                )}
            </View>
          ),
          columns.length + 1,
        )}
      </View>
    </ScrollView>
  );
}

export function PlanningResults({
  rows,
  rowCount,
  getRows,
  empty = "试着调整查询条件。",
  pageSize = 30,
  sortControl,
  viewControl,
  listMode = false,
  listColumns,
  listTitle = "作物",
  showToolbar = true,
}: {
  empty?: string;
  pageSize?: number;
  sortControl?: ReactNode;
  viewControl?: ReactNode;
  listMode?: boolean;
  listColumns?: readonly string[];
  listTitle?: string;
  showToolbar?: boolean;
} & (
  | { rows: readonly PlanningRow[]; rowCount?: never; getRows?: never }
  | {
      rows?: never;
      rowCount: number;
      getRows: (limit: number) => readonly PlanningRow[];
    }
)) {
  const [limit, setLimit] = useState(pageSize);
  const [expanded, setExpanded] = useState<string | null>(null);
  const count = rows?.length ?? rowCount ?? 0;
  const shown = useMemo(
    () => (getRows ? getRows(limit) : (rows ?? []).slice(0, limit)),
    [getRows, rows, limit],
  );
  const emptyState = count === 0 && (
    <EmptyState title="没有符合条件的结果" description={empty} />
  );
  if (emptyState && !sortControl && !viewControl) {
    return emptyState;
  }
  const toggle = (id: string) =>
    setExpanded((current) => (current === id ? null : id));
  return (
    <View className={styles.section}>
      {showToolbar &&
        (sortControl || viewControl ? (
          <PlanningResultToolbar
            count={count}
            sortControl={sortControl}
            viewControl={viewControl}
          />
        ) : (
          <Text className={styles.muted}>共 {count} 条结果</Text>
        ))}
      {emptyState}
      {listMode && listColumns && shown.length > 0 ? (
        <ResultList
          rows={shown}
          columns={listColumns}
          title={listTitle}
          expanded={expanded}
          toggle={toggle}
        />
      ) : (
        renderRows(shown, (row) => (
          <View
            key={row.id}
            className={`${styles.card} ${styles.padded} ${styles.smallSpacing}`}
            data-planning-row={row.id}
          >
            {row.titleSuffix ? (
              <View className={catalogue.nameLine}>
                <Text className={`${styles.fishName} ${catalogue.inlineName}`}>
                  {row.title}
                </Text>
                {row.titleSuffix}
              </View>
            ) : (
              <Text className={styles.fishName}>{row.title}</Text>
            )}
            {row.subtitle && (
              <Text className={styles.english}>{row.subtitle}</Text>
            )}
            <View className={styles.facts}>
              {row.fields.map(({ label, value, singleLine }) => (
                <Fact
                  key={label}
                  label={label}
                  singleLine={singleLine ?? false}
                >
                  {value}
                </Fact>
              ))}
            </View>
            <DetailsButton
              row={row}
              expanded={expanded === row.id}
              onClick={() => toggle(row.id)}
            />
            {expanded === row.id && row.details && <ResultDetails row={row} />}
            {row.actions}
          </View>
        ))
      )}
      {limit < count && (
        <Button
          className={styles.primaryButton}
          onClick={() => setLimit((value) => value + pageSize)}
        >
          显示更多（{limit}／{count}）
        </Button>
      )}
    </View>
  );
}
