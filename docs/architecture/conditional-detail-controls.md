# 当前效果的详情条件

> 类型：接口合同；适用：PC 公共实体详情、自然设备专题及独立手机设备配方的局部试算；状态：现役。

详情拥有临时 preview，全局 conditions schema1 与领域偏好保持独立。打开时从当前全局条件起步，明确局部覆盖优先；历史返回、口味切换和同路由刷新保留当前 preview，最终关闭清除，不持久化、不写全局或领域规划。公共 facet 由[实体详情模型](../../web/pc/features/items/model.js)校验当前的状态、实体身份、章节和变体字段。

## 输入与控件所有权

preview 为必须完整提供的对象，未知字段、缺字段或非法值直接拒绝：

| 字段 | 类型与默认值 | 范围 |
| --- | --- | --- |
| growthFertilizerId | none 或原生 465／466／918，默认 none | none 是不施生长肥料规则 ID，其余为真实肥料 |
| agriculturist | boolean|null，默认 null | null 沿当前全局；覆盖仅影响生长，不制造非法全局职业组合 |
| events | 当前已支持事件到 boolean 的稀疏 map，默认 {} | 只覆盖明确选择，未覆盖字段沿全局 |
| susanCrafting | boolean，默认 false | 已证苏珊设备材料机制 |
| sveBalancedCrafting | boolean，默认 false | 已证 SVE 平衡材料机制 |
| paddyWatered | boolean，默认 false | 已证稻类临水种植，仅适用植物显示 |

字段无数值单位，全部通过 query 第三参数及明确消息传递。当前 events 仅接受 bearKnowledge、susan、rivera、artifactGuide、goldenCracker、morganAnimalGoods、morganAnimalGoodsCurrent、marnieCheese；不临时解释任意事件字符串。preview 不裁剪实体、公共查询资格或主列表。

控件只属于 section.controls。event／profession／mechanism 使用 checked:boolean，choice 使用 value 及 options 中明确原生 ID；kind 对应的精确字段由 Control 校验，顶层 controls、description 及未知字段拒绝。相同 section 内 ID 唯一，跨 section 同 ID 的全部规范化语义必须一致，冲突失败。

View 在相应正文原位呈现，不按标题、名字或 DOM 推规则，不额外创建试算标题、说明或状态重述。重绘按 section ID＋control ID 恢复焦点；自然设备专题按 recipe ID＋previewKey 恢复。自然专题不读取 projection.controls 或复述 conditionLabel。

## 植物的局部条件

种植资料按由 nativeSeedId／harvestRuleId 确定的稳定 planting ID 呈现。物品同时作为种苗和收获物时，原种苗章节合并两角色事实与一套控件；保留全部收获、数量、价格、参考成本、成熟／复收和说明。自身引用用文字，其他原生实体仍可链接。不同规则、来源和同名 ID 不合并。

当前成熟值由既有 Python 结果在肥料、农业学家与适用稻类临水条件间选择，只有一个“成熟（天）”，不另铺互斥结果大表或新增前端公式。普通作物完整生长表、稻类两张近水表和合法木本空值见[作物状态](crop-state.md#生长事实与当前详情)。

## 设备材料机制

设备配方按事件 1000083 与 balancedCrafting 选择明确的材料分支。采集配置只说明证据场景，不限制可查询组合。SVE Other/Craftables.json 的独立平衡基础补丁也参与，平衡机制不依赖苏珊事件已发生。

适配按真实 Include 顺序解释已声明基础平衡、苏珊通用、苏珊平衡补丁。condition 必含 contentPack、eventId（无事件为 null）、susanCrafting、balancedCrafting；无苏珊适用的配方 eventId=null，susanCrafting=false 表示不适用，不能成为额外资格限制。每个 recipe 自有 controls 与原始材料，当前视图选择一套，完整 recipes／recipeVariants 保留。

现有配方的 Keg／Cask／Preserves Jar 分别有苏珊与平衡的四个组合，其他适用配方有平衡开／关组合。苏珊关闭且平衡开启必须选择真实基础平衡材料，例如原生 Preserves Jar 使用木材 10、石头 10、硬木 10、橡树树脂 1。回归从原生补丁与真实顺序独立取得预期，不能用同一 projection 自证。

自然设备详情在自身 recipe 内呈现控件，材料前后职责和关闭恢复见[加工图鉴](processing-atlases.md)。设备 operation 表达操作、投入、燃料、放置与真实机制；具体加工时间仍归配方／原料关系，不用 OutputRules 默认时间覆盖真实 modifier。

独立手机的设备详情在“制作配方”标题后提供适用的苏珊制作技巧和平衡工艺品开关。手机设备资料保留原生条件字段，由当前开关组合选择材料，状态归当前详情会话，默认关闭。所选组合按来源已证的四种或两种情况查询，不能从条件文案反解开关。手机的完整载荷、原生条件身份与分包合同见[手机设备资料](mobile-development.md#生产设备图鉴)。

## 物品事件和合法组合

料理资料的 `detailEventRules.events` 记录包含 `id`、`nativeEventId`、`playerScope`、`label`、`description`、`itemIds` 和 `sourceRefs`。`detailEventRules.items` 依 `id` 记录物品，包含 `eventIds` 与 `variantOverrides`，覆盖记录使用 `when`、`name`、`description`、`variants` 和 `sourceRefs`。原版的两个数组为空。`playerScope` 为 `any-player` 或 `current-player`，物品 ID 为 qualified (O)，`when` 明确记录各相关事件的布尔状态，`variants` 使用完整的类型化事实。

Morgan 5978939 与 Marnie 1000026 的交集按已证原生补丁顺序和明确组合处理，不独立相乘、不猜覆盖顺序、不建任意 CP 解释器。morganAnimalGoodsCurrent 为 true 蕴含 morganAnimalGoods 为 true，勾 Current 同启 Any，取消 Any 同清 Current；非法直接输入拒绝。Morgan 的三合法状态与 Marnie 两状态都可查询。

事件只更改当前详情的本体名称、食用和价表，不改轻量描述、来源归属或主表。生成调用现役 evaluate_item／profession_prices；非食用对象显示明确事件价表，食用对象复用食用章节。公共组合只在权威价格完整覆盖对应原生品质／口味时抑制重复动物价格，其他正文和获取保留。

itemEventRules 统一苏珊发酵法价格与消费：事件 5407917、SVE、任意玩家。原生 348 仅对 preserve=null 的四品质应用已证 Edibility 20／60；带 preserve 的水果果酒由原生风味实例规则决定。布料 428 的原版普通价由既有规则产生，不凭 Mod 价格替代原版；完整权威价格已覆盖时不重复动物价表。完整数据职责见[料理合同](domains/cooking.md)。

未证实的事件、随机外观或个人进度差异不加入通用规则；新语义先补同版本证据、明确作用域、合法组合和实际消费者，再更新生产与验证。历史采集数量、首次遗漏及当批检查结果留在[执行记录](../review/detail-condition-placement-2026-11-05.md)，不复制为当前验收声明。
