# 料理、食用效果与配餐

> 类型：领域合同；适用：PC 料理模块及公共物品详情中的食用事实；状态：现役。

本页是料理当前行为的维护入口。数据沿[生产流程](../data-pipeline.md)产生；公共物品组合遵守[实体详情](../entity-details.md)和[详情内容](../entity-detail-completeness.md)。独立手机当前接入范围以[手机合同](../mobile-development.md)为准，本页不表示这些 PC 功能已在手机实现。原设计与实际执行分别留在[原开发计划](../../plans/cooking-module-development-2026-10-18.md)和 review，本页不维护批次日志或交付统计。

## 范围与职责

料理提供图鉴、原料、配餐和信息角色，实际表格为 `catalogue`、`ingredients`、`pairingCandidates`。制作与获取属于实体详情及原料反查，不另建同义角色。目录按真实食用、效果和来源事实覆盖食物、饮品、药剂，不能仅凭 `Type=Cooking` 或 `Category=-7` 裁选。全部支持的合法条件可查询，不读取个人存档判断功能是否出现。

Python 证据适配读取原生资产、作者定义和明确语义，纯领域生成消费、效果和制作规则，`render/cooking_model.py` 生产前端载荷；浏览器 Contract 校验、Model 纯查询、Application 管理应用和偏好、View 呈现、Runtime 接入生命周期。规则不在模板、中文文案或 DOM 中实现。`application.itemFacet(reference, conditions[, preview])` 和只读 `GuideItemFacet.query` 不消费表格偏好，不读写规划；公共物品入口复用同一结果。

## 当前数据入口

现役料理载荷由 `render/cooking_model.py` 与 `web/pc/contracts/cooking.js` 共同约束为 `schemaVersion:13`；偏好由 `web/pc/features/cooking/state.js` 约束为 `schemaVersion:8`。两者版本职责不同。完整 JSON 用 `stardew-cooking-data-gzip-v1` 技术承载，解码后仍严格校验当前结构；没有明文、旧字段或旧偏好后备。

| 事实 | 类型、单位和空值 | 唯一语义 |
| --- | --- | --- |
| 物品与变体 | 原生 qualified item ID；变体以物品及明确品质、preserve、原生规则组成稳定身份 | `items`、`detailItems`、`ingredientItems` 分别承担目录、补充详情和实际原料引用，不把显示名当身份 |
| `price`、`salePrices` | 整数，单位 g；`null` 为未知 | 售价与采购报价分别维护，未知不等于零；不把最高品质或模板基价代替实际变体 |
| `priceSource`、`priceCases` | 明确来源标识与结构化价格输入 | 料理或鱼类既有权威价格规则；原料、口味、基础值及来源显式传递，不为计算结果虚构物品变体 |
| `ingredientItems.description` | 必需字符串，真实缺原文时为 `''` | 完整原料目录保留真实引用，原料筛选候选只来自实际被使用的原生输入 |
| 原料 slot 的 `requiredItemId` | 必需的原生 `(O)` ID 或 `null` | 指定物品由原生声明或机器 case 确定；类别、标签等泛化谓词为 `null`，不能从候选数量推断 |
| `machineCases` | 有序规则、trigger、output、输入及数量 | 保留真实优先分支、主／辅助材料；数量状态分别为明确、条件化或未解析，不用假零代替 |
| `SourceFact` | 有稳定 `id`、`kind`、来源引用及各类型字段 | 种植、鱼类、动物、配方、商店、机器、制作、奖励事实分型校验，不只保留展示文本 |
| `itemFacts` | schema1 的普通对象事实，effect 带显式内容范围 | 公共物品自身作用、价格、制作和采购，详见[详情内容](../entity-detail-completeness.md)，不限定为食物 |
| `internalItems` | 独立技术占位对象集合 | 不得与玩家物品集合重合，不因为有显示名就进入玩家目录 |

数据入口一次校验当前全部事实和引用，失败直接定位，不能在查询时补造缺字段。场景对象的 `sceneObject.kind` 只接受现役明确类型（矿点、杂草、树枝、挖掘点、种子点、金币罐及尚未核实的杂物），`appearance.coverage` 明确 known／not-assessed；名称或原生 Litter 标签不足以判定不是玩家对象。

## 食用、价格与来源

普通、金星及明确口味分别保留真实数值和图标；没有证据的品质或口味不生成。数值属性允许负值、分数及倍率，不把不同单位合成一个显示值；排序读取原值。生命、体力的即时恢复、最大体力增加、持续再生和完整恢复动作分别表达。没有人物当前值时展示名义效果，不能声称净恢复量。星之果实以永久最大体力增加动作和恢复至新上限动作表达，不套普通 Edibility 公式。

普通增益时长只表示普通 buff。`Objects` 的原生持续参数按真实规则转换，`Buffs.Duration` 的毫秒另行解释；特殊效果、当天有效及未知时长分别保留，不混进普通时长列。品质对恢复或时长的影响必须有对应原生规则，不能扩展到全部特殊效果。特殊效果仍完整进入详情与说明，不为每个效果强设固定列数。

食物、饮品和药剂使用真实运行 buff 身份。显式 `BuffId` 优先，否则按原生 `IsDrink` 得到 food／drink 槽；`Objects.Buffs[].Id` 不能冒充运行 buff 身份。相同 ID 的后吃效果整体替换前者，不同 ID 按真实引擎规则共存；多效果物品保持实际应用顺序。无普通 buff 的食用行为不擅自清空普通槽。SpaceCore 再生和技能贡献随对应 buff 替换而撤销，不虚构第三个“药剂槽”。特殊传送、保护、怪物香水等行为保留各自触发和场景，不能压成一个总概率或一个普通属性。

采购保留原生商店／offer／随机槽身份、价格输入、币种、交换材料、条件与顺序。随机池条目数、`MaxItems`、`AvailableStock` 是不同事实，不能推测每日概率。售价与采购价格不能直接当作制作省钱结论；本模块不模拟完整生产收益。

原料按每次 craft 的投入与产量表达，谓词保留物品、类别、标签及 AND／OR／排除。齐调味料 `(O)917` 为每次 craft 消耗 1 个，不是每份成品 1 个。口味输入约束真实原料槽，不新增一份重复材料。机器固定金星与复制主材料品质分别建规则；陈酿等要求的同口味前置品质通过明确候选变体引用表达。原料反查不得把未满足条件误称不存在配方。

原生 machine acquisition 的 `condition.inputRequirement` 必需为 `{itemId: 原生ID|null, tags:string[]}`，直接保留 trigger 的 RequiredItemId／RequiredTags，参与未解析短信息与结构化分组；同义显示可合并，原 acquisition IDs 与数据记录仍完整保留。

事件价格与恢复使用 `itemEventRules`、`detailEventRules` 的明确原生事件、物品和玩家范围。Susan 等已证规则由生产者给出数值及内容依赖；详情局部试算遵守[条件合同](../conditional-detail-controls.md)，不改主事实，不将既有原生事件机制当作旧设置兼容。

ingredientSources 的键集合严格等于 Contract.ingredientIds，值为 SourceFact 数组，未知为 []。共同字段为 id/kind/shopId/contentPacks/label/details/sourceRefs；shop 另有 offerId/supplyKind/tradeItemId/tradeItemCount/itemVariant，animal 另有 animalId/productItemId，machine 另有 machineId/outputVariants/production。只有 shop 的 shopId 是原生 ID，其余类型为 null。details 普通行为 {id,label,value}，price 行用明确 amount/currency/currencyLabel/priceInput，不能反解析格式化金额。

ingredientSourcePacks 是包含 V 的来源依赖全集，独立于食品筛选。每条 offer 按自身全部必要依赖投影，再按原生 shopId 分组；同名不同店不合并，同店随机槽不丢，可选 offer 不能合成 ALL 依赖。店名取真实配置；缺名明确标注并保留实际台词及辅助编号，不猜译。供货方式、随机池抽取、MaxItems 与库存分别解释，不推算保证出现概率。来源适配只收显式同批证据与加工路线，不读存档、环境或其他 iframe DOM。

## 查询和表格

同一来源或类型的多选取 OR，不同筛选组取 AND。属性“全部”不限制，“全部取消”无结果，部分勾选按任一所选属性非零命中，负值也属于非零；配餐正贡献判定另有语义。图鉴目标属性可包含生命／体力再生。`buffMode` 明确 all／with／without，搜索是普通文本匹配，不解析查询表达式。

名称列固定，语义列与排序消费结构化数据。默认列覆盖名称、配方、类型、售价、生命、体力、普通时长和常用属性，其他真实属性、再生、来源、获取和备注可由列设置选择；不以固定属性总数限制后续数据。未知数值排在已知数值后。条件变化保留仍合法的排序，不从当前是否有结果决定合法性。

原料及排除选项使用统一投影 `{id,label,description,sourceLabel,disambiguationId}`。实际游戏语言和明确英文原文可用于显示；同名仅在必要时附稳定 ID 消歧，不凭翻译合并物品。点击展开全部候选，输入匹配，无自动首选、隐式 Top N 或把清空文字视为清空业务选择；键盘明确确认。临时输入和高亮不入偏好。

## 配餐计算

配餐首先要求至少一个目标；每个目标有正的安全整数权重，默认 1。得分为原始目标值乘权重后求和，不归一化，不改为 Pareto 或只保留 Top N。最终每个所选目标必须严格大于零，每个成员须对至少一个目标有正贡献；分数或倍率的正值同样有效，不以大于等于 1 判定。全部合法组合保留。

原生物品排除与精确变体排除分别表示整项与单一品质／口味，不读取库存。顺序影响同 ID buff 替换，结果身份必须保留有序原生变体序列。配餐计算复用真实消费模型，不把全部效果简单相加，不人为假定乘法。

最低持续时间 `minimumDurationHours` 用每小时 42,000 毫秒换算。最终对目标有贡献的普通 buff 都须达到阈值；0 表示不限。当天或未知时长不通过正阈值，不相关短效果不截断有效结果。筛选重置使阈值回到 0；规划重置或预设切换保留该筛选。

结果公开字段为 `id`、`name`、`sourceSteps`、`sourceLabel`、`kindLabel`、`attributes`、`regen`、`ordinaryDuration`、`durationStatus`、`notes`、`weightedScore`。相关输入、全局条件、内容范围或排除变化自动重算；每次查询带代次／取消身份，旧计算不能回写。每页创建 40 行仅控制 DOM，不截掉结果全集。

## 状态和生命周期

Application／State 唯一拥有领域偏好，全局职业和事件归外壳。初始筛选为全部、名称排序，配餐目标为空。当前合法选择按版本保存；存储失败保留当前内存状态，旧键不读、不迁移。

普通筛选重置只改筛选，保留原料选择、配餐目标／权重／排除、排序和列配置。配餐目标面板拥有临时目标／权重／排除草稿，应用一次提交；取消、外部关闭、Escape 或离开页面均丢弃草稿。权重按钮只在目标选中时启用，最小 1、最大安全整数，显示只读；高级目标折叠仅影响显示，不影响选择或计算。

表格设置即时提交，重置只还原列顺序和可见性，不改排序或业务筛选。激活、停用、释放和恢复遵守[PC 生命周期](../pc-runtime.md)，异步结果和关闭后的控件不得复活，真实外部触发应恢复焦点。

料理请求的 run/cancel/cancelAll/current 由唯一页面 runtime 拥有，公开 idle/running/complete/empty/cancelled/error 状态。修订号与激活身份使旧请求失效，停用取消待执行任务；同步模型已开始执行的 CPU 不宣称可抢占。详情返回栈只保留稳定原生选择、变体、滚动等临时视图状态，不保留另一份业务数据。

## 维护验证

改变原生字段先核对同版本来源和全部生产／消费位置，再同步 Contract、Model 和必要回归。规则验证覆盖负数、分数、未知、品质／口味、普通和特殊 buff、先后替换、最低时长、事件及合法内容组合；原料谓词、报价和来源以独立原生证据核对，不能用生产输出自证。界面变化验收草稿提交／取消、重置职责、分页、重复激活及迟到结果。所有新模块同步登记真实构建资源，交付要求见[分层检查与完成标准](../../development/testing.md)。
