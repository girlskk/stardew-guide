# 战斗有效输入与页面契约

> 类型：领域接口合同；适用：PC 战斗模块、公共物品及关联实体；状态：现役。

产品准入与依赖边界见[战斗领域](domains/combat.md)。本页只维护当前字段、查询和状态；原实施版本及测量留在[历史执行索引](../review/README.md)，当前交付见[状态](../status.md)。独立手机接入范围由手机合同维护。

## 当前版本与生产入口

组合事实由 `domain/combat/catalogue.py` 生成，由 `web/pc/features/combat/model.js` 按当前字段和引用校验。内部规则和装备中间产物也按结构校验。原始采集包仍按来源合同验证，交付事实中的证据元数据保留来源身份、游戏与 Mod 版本及采集信息。偏好由 `web/pc/features/combat/state.js` 管理，以 schema11 保存在 `stardew-guide-combat-v11:<vanilla|modded>`。

data/combat_equipment.build(package_root, profile) 提供 items、equipment、coverage；data/combat_rules.build(package_root, profile, itemFacts) 提供 monsters、locations、spawns、drops、operations、skills、slayerRewards、coverage。纯 catalogue 校验并组合 combat-data，只保留真实引用的基础物品闭包。

事实 JSON 以 `stardew-combat-data-gzip` 承载，`runtime.prepare` 调用共享解码器恢复完整 JSON，核对当前请求后交给应用。启动、协议和重试见 [PC 运行时](pc-runtime.md)。

## 事实与引用

顶层字段为 `profile`、`sources`、`evidence`、`items`、`equipment`、`monsters`、`locations`、`spawns`、`drops`、`operations`、`skills`、`slayerRewards`、`coverage`。`profile` 只接受 `vanilla` 和 `modded`。`sources` 为原版及现役内容包的 `id`、`name`、`version` 目录数组，`evidence` 为正式包及采集场景元数据。业务数组按稳定 ID 定位，重复身份会触发校验错误。

| 字段 | 类型／单位／空值 | 来源与场景 |
| --- | --- | --- |
| id | 非空原生或明确复合身份string，无单位、不可null | 当前同环境原生定义／实际规则ID；派生身份不含翻译、数组位置或视图分类 |
| name／description／conditionText | 展示string，无单位；无原文时为空字符串 | 同ID定位后的语言资源、已核实规则说明；不参与身份和计算 |
| pack | 现有内容短ID string，不可null | 原生内容生产者；V为原版，修改者另保留来源 |
| requires | 唯一短ID数组，无单位、不可null | 额外AND内容依赖；V始终可用，空数组表示无额外依赖；不表示当前玩家解锁 |
| sourceRefs | 非空稳定来源ID数组，无单位、不可null | 正式来源包清单中的资产／作者／语义入口，可追溯版本 |
| effects | 数组，单项id/stat/value/unit/text/conditionText | 数值效果按实际属性、值与单位；复杂机制stat/value/unit允许null且text完整，禁止从text反算 |
| stats／statsUnits | stats为属性键到原值number或null，statsUnits为同键单位string | 装备与怪物使用唯一格式；Defense和ArmorValue独立，不推导角色最终值，不读单值对象的第二种结构 |

variantRules为显式规则数组，单项具有稳定id、requires、完整text和sourceRefs；Content先按当前内容依赖投影，再交模型显示。SVE强怪配置／暗影和平、SnS生命倍率和特殊戒指组合限制均采用此结构，不能把有依赖的机制直接拼进原版记录的无条件正文。

items另有nativeType与可选icon，含工具／材料／服饰的原生qualified ID。equipment以itemId引用基础物品，categoryId为melee、ranged、shields、armor、boots、clothing、hats、rings、trinkets；effects及acquisitions保留全部合法条件。获取记录使用稳定规则ID、kind、完整text及明确itemIds等关联，不按名称恢复。实际有作者证据的原生改写记录保留modifiedBy和vanilla完整name／description／stats／effects／sourceRefs，关闭全部相关修改者时使用原版值；仅真实多修改组合另有明确条件变体，不执行任意补丁。

远程ammoIds为真实qualified物品ID数组，ammoRules保留itemId、原生基础伤害或null及完整规则text；弹弓不用武器占位伤害冒充实际弹药伤害。制作材料若是原生类别，使用itemId:null、categoryId、text、count，不伪造(O)-4之类物品身份；数量与类别按真实规则显示。

items及equipment的acquisitionStatusText为非空展示字符串，无渠道时明确本期未收录，不解释成游戏中无来源。未限定ItemId按已证原生ItemRegistry的类型顺序解析，不强加(O)或按显示名称猜类型。裁缝保留原生标签、左右槽、消耗／保留、互斥产出与槽内OR候选；关闭某个候选来源不等于整条配方不合法。材料itemIds表示同槽任选，不能并成requires的AND依赖。

Model.itemSources(data,itemId)统一返回direct、drops（规则／rolls／怪物／地点／出现）、operations、rewards、statusText和summary；公开item／entity的acquisition消费同一投影。装备获取列及详情从当前有效事实汇总直接渠道、怪物掉落、工艺产出和讨伐奖励，不复制规则适配器的掉落或费用。完整产出通过result.itemId关联当前有效equipment，基础属性与全部效果由唯一投影提供，强化和继承不擅自累加为人物最终值。

装备specialAction显式为null或{id,name,summary,text,cooldownSeconds,sourceRefs}：id是原生装备ID与明确动作规则ID，name／summary／text仅展示，cooldownSeconds为非负基础秒数或null，sourceRefs指向已有真实语义证据。近战按原生weaponType及镰刀入口生成，完整基础右键从mechanismText移入本字段；不改变数值、条件或当前职业计算。原版快照与条件变体同步。获取shopName由原生shopId对应证据提供，仅作显示。

全部装备明确提供usageSummary、effectSummary字符串；仅已证纯外观衣帽可说明无额外属性，其他空值不冒充无效果。effects可选summary用于简洁展示，overview:false仅标记共同机制不进入主表／筛选，完整text及条件保留。

purchase.quotedPrice 为原生币种的 number|null，报价由现役 shop_prices 消费原价及商品／商店修正产生。原价格输入、GSQ、offer、来源和顺序保持；Model／Application 不根据中文重算。shop_contexts 供料理和战斗共用已证店名。玩家范围、婚恋及具体奖励限制保留真实规则含义。

combined coverage 必有 equipment 和 rules 对象。equipment 必填 summary、notes、deferred、notEnabled；rules 必填 summary、limitations、deferred、inactive。summary 是字符串；说明列表是有唯一稳定 ID 和非空 text 的结构化记录，notEnabled 另有 name/conditionText，inactive 另有 sourceRefs。真实附加统计保留。纯 catalogue 严格校验，渲染直接消费；不补造空对象、旧字符串列表或未知说明。

怪物 behaviorRules、技能经验曲线、服饰 false/null 以及放置用途 placementEffect 的当前字段见[详情内容](entity-detail-completeness.md)。

## 概率和奖励范围

概率领域只消费完整权重池、已证因子和同路径独立奖励事实。数据适配 combat_player_notes 生产以下字段，浏览器 probability 与 Model 纯计算；视图不解析技术文字或计算概率。不同适用条件分别展示，筛选不改变分母，不把互斥情况相加。

| 字段 | 类型、单位与空值 | 规则与来源 |
| --- | --- | --- |
| spawn.probabilityFacts | 必填对象；kind为weighted-pool／chance-profiles／not-fixed；scopeId、noteText、sourceRefs必填 | 标识计算口径及真实证据，未知不填假定概率 |
| probabilityFacts.pool | weighted-pool必填完整候选数组，每项monsterId及非负有限weight；相对权重，无百分比单位；总权重必须为正 | FTM同版本MonsterGeneration／ValidateMonsterTypes与SpaceCore完整怪物选择器，不按显示候选削减已证分母 |
| probabilityFacts.profiles | chance-profiles必填；每项monsterIds、scopeId、noteText及0–1概率factors | 按明确合法季节／楼层分别展示，不跨互斥条件相加；火山普通桶使用专有原生ruleKind及四个原始数值字段计算两个分支，不引入表达式解释器 |
| drop.player | 必填familyId、scope(specific／common)、kind(ordinary／replacement／extra)、label、conditionText、noteText | 按原生规则族提供中文玩家说明；五项明确共用规则归common，怪物专属规则仍specific |
| roll.player | 必填monsterIds原生ID数组、conditionText、noteText字符串；independenceGroupId、configuredQuantity、configuredOutcomeId显式可空 | monsterIds明确该条奖励适用对象，FTM从真实候选上下文写入单个原生怪物ID，不能直接使用区域父规则的全部候选；其他规则复制自身明确范围。仅已证普通独立表设置组ID；配置数量是选中替换列表后的正整数件数；结果ID由原生父规则、明确结果规则、怪物及排序后保留重复的原生Loot物品ID组成，不将候选位置或数值概率当身份 |

roll.player.monsterIds空数组仅在原父monsterIds为空且locationIds非空的明确区域奖励路径合法，表示无怪物适用对象，绝不表示全部怪物；该奖励可在地点与物品来源中查询，不进入怪物筛选。启用内容投影须先判原始路径，不能把怪物被过滤到空的规则降级为区域奖励。怪物路径目标必为父范围的非空唯一子集，FTM恰为一个实际候选ID。

roll.player 还必须提供 locationScope（any／only）、原生 locationIds、mineLevelRange（null 或含端点的内部矿井层范围）、scopeRuleId（null 或明确原生范围分支 ID）。only 内容投影为空时退出，不扩大为全地点。纯 domain/combat/catalogue.validate_drop_location_scopes(drops, locations=None) 验证范围及完整地点引用，不读文件、环境或反向导入数据层。

Model 统一生成 rewardSummary：specific／common／all 分别含原生 itemIds、去重 itemCount、动态物品 queryCount 和 specialRuleCount，sharedItemIds 明确重合物品。all 取原生并集，不相加分区数。主表、spawnRows、locationMonsterRows、monsterLocationRewardSummary 与临时详情共用这一口径。指定奖励后统计对应范围；没有具体 ID 的规则不能称物品种数。

`Model.rewardTablePresentation`是奖励主行与展开内容的唯一展示投影。现有完整`row.displayCases`、`caseGroups[].cases/caseIds`及variant成员保留原生规则、roll、范围和身份；展示合组不修改事实、不合并独立判定、不累加互斥概率。只有同原生机制、数量／概率事实、原生条件与限定范围的case才可在展示层合组；不同怪物但同一规则语义可以并列关联到一个展示组，原生成员及来源继续完整保留。同一百分比或相同中文说明不足以证明机制相同。

主行消费`quantitySummary`、`probabilitySummary`、`inlineConditionParts`和`inlineNoteParts`。共同条件、独立判定次数及适用的重要备注直接完整显示，不仅为重复这几句话创建展开入口。地点表的怪物概率列表只说明实际差异，不取代共同条件。`detailGroups`仅包含主行尚未覆盖的情况映射、条件／备注差异和真实变体差异；数组为空时不显示规则展开入口。detail的`quantityText/probabilityText`为`null`表示该值已由主行表达，不能再次显示“同上”。完整case投影继续提供全部语义，视图不以DOM、中文文案比较或折叠数量判断是否存在额外信息。

单一变体且其数量、概率、条件及适用范围均由当前行覆盖时，不再展示空的变体详情；多变体只展示差异，来源原生ID仍供追溯。跨case的怪物／地点与条件对应关系未由主行表达时必须保留，未知或尚未解析的原生条件差异采用保守分组，不因玩家说明相似而隐藏。

## 地点、组合行和公开查询

地点 entryText 负责进入条件，entrySourceRefs 为独立进入证据；无证据时明确未收录，不能写无门槛。spawnContextText 保留真实刷新上下文。坐标、原生生成分支和生命周期属于对应来源／刷新资料，不将内部调查说明混入地点正文。locationFloorText 只展示，原始 floorRange 用于既有规则。

Model.rows的地点catalogue为location／monster组合，怪物catalogue为monster／location组合，row.id分别是带sourceKind的稳定原生复合ID，entityId仍指真实主实体。默认组合身份列相邻，locations的平级monster列以原生monster记录显示，monsters的locations只显示本行单地点；两者掉落来自同一pair。来源筛选指本模块主实体来源。已知空奖励行保留，区域独立regional、地点待补充unlocated和资料空缺empty不拿null代替全集。

Model.monsterDetailQuery(data,monsterId,{locationId,rewardItemId,sourceKind})及locationDetailRelations唯一管理范围。range仅通用查询／主动清空，monster必须真实pair，unlocated仅该怪物实际未定位规则，regional仅本地点独立奖励，empty没有奖励。View在现役单选控件中显示scope:*条件选项，条件ID不当作游戏实体ID；history携全部native范围和显示状态。自由文字只用于匹配／显示，不反查身份或改规则。

Model.rewardTablePresentation提供dropMonsters、dropLocations、数量／概率／条件摘要、actorProbabilitySummaries、caseGroups、variantGroups及原生case／member；View不再另建来源关联目录，保留完整规则成员并只展开差异。shared/search-text的normalize／matches／prioritize／matchContext是无领域依赖纯显示技术，append／set用Text及mark安全渲染。主表和详情消费显式搜索文字，隐藏字段命中才补有限摘录；列可见性属于有查询时的显示缓存条件，不使无查询的列设置重算业务。

locationInformation 含原生 locationId 及 name、description、entryText、areaText、floorText、spawnContextText、conditionText、variantText、source 和原来源引用。monster pair row 提供玩家概览 spawnSummary、非负 spawnRuleCount、布尔 hasSpawnRuleDetails；详细规则仍按 monsterId/locationId 查询，不把混合刷新方式算为一个总率。

| 公开接口 | 输入与输出 | 唯一职责及边界 |
| --- | --- | --- |
| `Model.promoteEntityPreview(records,selectedId='')`／`queryOverviewRow(data,row,{rewardItemId,monsterId,locationId})` | 明确记录与原生选中ID；返回有限entries／total或原行的呈现投影 | 匹配奖励、怪物或地点在概览中置首；Application在业务排序完成后应用，不改事实数组、行排序或规则。通用条件奖励置首时仍说明其范围，不称直接奖励 |
| `Model.monsterSlayerRows(data,monsterId)` | 未知ID为null；已知怪物返回slayer行数组，含record、requiredCount、results、conditions、rewardItemId／rewardItem | 只沿`slayerRewards.monsterIds`关联所有相关目标，要求为原生击杀数，奖励物品可空；不依据当前进度裁剪，不混入随机掉落 |
| `Model.monsterLocationRewardSummary(data,monsterId,locationId)` | 明确怪物及具体原生地点；返回rewardCount、rewardStatusText、rewardItemIds及惰性rewardRows；未知实体为null | 怪物刷新地点表与地点怪物表的唯一“本地点奖励”入口。count为该pair的奖励行数，rewardItemIds仅列明确物品；`locationId:null`表示未收录具体关联，返回空本地点奖励，不扩大成全怪物范围 |
| `Model.itemDropSourceRows(data,itemId)` | 未知物品为null；返回每个真实monster／location pair一行的数组，字段见下文 | 同怪物跨地点分别列，沿现有逐roll适用范围及统一reward case生成数量、概率、条件，不作笛卡尔积，不合并不同情况的概率 |
| `Model.locationDetailRelations(data,locationId,monsterId='',rewardItemId='',sourceKind='range')` | 原生地点和两个临时单选ID；返回monsterRows、monsterChoices、rewardChoices、状态及惰性rewardRows／specificRewardRows／commonRewardRows；未知实体为null | 已知但无关系返回明确空结果。monsterChoices始终为本地点完整怪物目录；rewardChoices为所选怪物的本地点奖励全集，未选怪物时为本地点完整奖励。独立区域奖励可使奖励表有结果、怪物表为空，不虚构怪物关联 |
| `Model.comparisonDifferences(rows,columns)` | 同类装备结构化行与语义列，返回differingColumnIds数组 | 按原始stat／unit、结构化效果／条件、原生动作及明确机制值比较；名称、来源、获取方式和操作列退出属性差异判断；不从DOM、格式化数值或中文标签恢复业务值 |

`monsterDetailRelations(...).spawnRows`与`monsterSpawnRows(...)`的地点行公开rewardCount／rewardStatusText；`locationMonsterRows`的对应行消费同一`monsterLocationRewardSummary`。两方向下钻均打开现有monster-drops私有详情，并携带同一个monsterId／locationId和当前rewardItemId。

来源行字段为`id/itemId/sourceKind/monsterId/monster/locationId/location/statusText`，及惰性getter `rewardRows/displayCases`；字段无概率或数量单位，原值与单位保留在case内。id由原生itemId、monsterId、locationId与明确sourceKind组成，不使用名字或数值概率。`sourceKind='monster'`为已知怪物及地点；`'unlocated'`为怪物已知但locationId／location为null；`'regional'`为独立区域来源，monsterId／monster为null。null不表示全部对象。每个pair内部保留各原生规则及完整case，getter只在消费时计算。View沿现有atlas分页交互每页创建40行，仅当前页读取displayCases；多情况折叠按需创建明细，翻页释放本页监听／测宽，返回时用私有history.itemSourcePage恢复该页及原折叠、焦点和滚动。分页只限制DOM，不裁剪数据或来源总数。

`Application.query({role,category,preferences,rewardItemId='',monsterId=''})`在monsters/catalogue消费临时rewardItemId，在locations/catalogue消费两者；ID为空串表示未选。地点两项同时选择按实际monster／location／reward交集匹配，不能仅分别命中地点怪物目录和地点奖励目录。主表`choices({role,category,preferences})`固定返回sources、effects、slots、weaponTypes、rewards、monsters、locations、targetKinds数组；地点monsters来自当前环境实际地点关联目录，rewards来自当前环境地点奖励全集并包含独立区域奖励，均不以详情局部结果充当全集。View拥有临时单选及输入文字，点击展开全部候选、输入动态匹配；不多选、不保存。名称详情、location-monsters、location-drops三入口共用地点双搜索，私有history保存monsterId／rewardItemId／locationId及呈现状态，逐层下钻／返回显式传递，不扩展shell协议。当前已选奖励不在换怪物后的候选范围时，奖励控件仍保留该原生ID的标签并注明“当前范围未收录此奖励”，允许明确空结果及清空；下钻接收此范围的奖励搜索遵守同一约定，不能隐藏仍生效的条件。

当前应用choices({role,category,preferences})按当前平级分类与其余筛选生成实际可匹配的效果及count；装备基础属性使用stat:<原生属性ID>，额外效果按明确stat／规则ID。当前合法已选但不可用的值标注unavailable并保留。itemSources提供有限summary、完整searchTerms及按地点的dropGroups；每组location可空，sources保留rule／rolls／monsters／spawns，主表与详情消费同一公开投影，视图不重建业务关联。获取列不列具体怪物，三个原生矿井区按明确ID汇总为矿井，骷髅洞穴、采石场及火山各保留真实范围，其他地点以名称显示，最多两范围及更多标识，全部具体关联放详情。

近战原生 weaponType 为整数 0／1／2／3，无单位。Definitions.weaponTypeId 按已证 ReloadData 的 0→3 规则提供筛选 ID：3 剑、1 匕首、2 锤／棍棒；远程 Type4 不进入近战。仅 equipment:melee 保存 weaponTypeId，默认 all。原生值保持，不从动作文字判断。近战效果目录不重复基础数值属性筛选，衣物 slotId 和衣帽 attribute:none／attribute:present 来自显式事实。

Model.monsterDetailRelations(data,monsterId,locationId=null)返回明确全局或原生pair的locations／spawnRows／状态，未知主体为null，已知无关联pair为空，不裁减概率候选池。Application组合奖励与地点时消费唯一rewardRowsFiltered的真实交集。详情的rewardItemId／locationId／rewardSectionOpen仅属View私有history，不写偏好或公开路由。

## 工艺、附魔和重铸

完整operations采用primaryView forge／enchant／rings／reforge／workshop，具有targetIds、targetKinds、stageText、retentionText、facilities；inputs为itemId/quantity/conditionText，costs为id/amount/unit/text，results为id/text/itemId/quantity/effects/conditionText。数量为明确原始数值，规则可变时允许null但须有完整条件；不把null当零。一次操作全部投入／成本／结果同记录，多设施不复制，随机候选和同时结果明确区分。所有material／产出引用闭合；缺关键资料的整条操作退出正常目录并进入真实覆盖说明。

SnS ArsenalMenu.ApplySlots实际一次确认同时处理宝石、涂层、合金槽，因此是一条workshop操作。inputGroups逐组记录稳定slot/choice身份、optional、完整条件及材料数量，各results说明对应组结果和合法槽消费规则；不能把三槽当互斥操作。主表和详情均完整显示组投入与结果，不枚举所有组合或提供实例模拟。

results[].text与inputGroups[].choices[].text是独立摘要，effects[].text拥有对应完整效果说明。摘要没有额外信息时为空字符串，由效果承担唯一说明；六种普通宝石结果及Arsenal十七项槽候选按此约定生成。钻石的随机选择摘要与六个候选效果各有职责，仍完整保留。视图不按文字相等去重业务规则，也不从效果文字恢复数值或身份。

operationRow.resultItems 为 {id:原生物品ID,name,quantity:number|null} 数组，resultSummary 只表达本次操作与条件。itemSources.operationSources 携带原生 operationId、完整 operation、当前物品的 results 和原生 skillId/level 的 unlockRequirements。真实获取限制由结果条件完整提供，不复制装备规则。

附魔结果的name、effectText、targetText均为非空字符串、无数值单位；name按原生效果ID取得已采集游戏语言名称，effectText从本结果完整effects唯一生成，targetText来自原生CanApplyTo适用说明。targetKinds为非空且无重复的现役分类ID数组，必须是所属operation.targetKinds子集；sourceRefs为非空稳定证据ID数组。五个主武器结果和八个先天结果为melee，其余十二主结果为tools；每行与选中结果详情均消费本结果范围，不能继承父操作较宽范围。上述字段不接受null，当前版本缺失或非法值直接拒绝，不恢复旧字段。新增resultId仅用于身份和引用，不自动参与自由文字搜索。

Definitions 按当前分类完整 profile 的原生来源、效果与适用对象提供锻造筛选政策，State 与 Application 同消费。工坊无效果筛选；单值或无取值控件退出呈现且规范为中性。部分内容投影不清除仍合法的多值选择。目标枚举来自 primaryView 及附魔结果 targetKinds；tools 只是适用对象，不新增装备类别。

Model 生产共同设施、原生操作摘要及显式 search 的候选命中／稳定置前，全部候选和一次三槽操作保持。View 阅读顺序为结果、消耗、覆盖变化，共同说明按真实操作 ID 分组，重要覆盖与未生效耗材就近显示。主页面与详情复用同一呈现；候选导航只定位，不反查名称。

工坊 operation.workshopKind 明确工艺或 null；inputGroup 有 selectionRole、unlockRequirement、effectStatus，choice 有自身 unlockRequirement／effectStatus。等级来自原生 skill ID 与非负整数，inactive 仅表示已证当前效果未生效，实际消耗和原效果事实仍保留。筛选决定工艺可见性，不截候选。

饰品重铸由 OutputAnvil 拥有 reforge.targets 与成功随机结果，适用性明确 eligible／conditional／ineligible／unknown。鹦鹉收入低于原生门槛是拒绝且不耗材，不能计为成功结果。Content 按真实依赖闭包投影，Model.itemReforge 统一物品、逐物品表与私有详情入口。commonText／summaryText／parameterColumns／parameters／groups／appearance 由适配明确生产，Model 纯投影；收入组每次渲染收起，搜索仅排序与高亮，不自动展开或恢复旧披露。概率只在明确条件内成立，实际外观来自原生资源。

## 技能与怪物资料

每个skill.levels[].unlockRefs是非null数组，单项id由skill／level／kind／recipe或operation／item原生ID组成；kind为recipe-output或equipment-option，itemId是实际可见qualified原生ID，recipeId／operationId依kind为原生键或null，sourceRefs非空。已证引用直接复用item详情，内容依赖关闭时同时裁剪引用；无依据的弓制作产物为null，作者手册意图不当作运行产物。

配方按原生 recipeId＋itemId 连接已有技能 recipe-output 授予。text 表示制作配方，conditionText 唯一负责学习限制；原生 null 且无授予证据时明确未收录，材料／数量／来源保留。

技能`branchColumns`固定四个语义键：`branchFirst`／`branchSecond`为完整原生根节点或`null`，`branchFirstAdvanced`／`branchSecondAdvanced`为其完整子节点数组。节点保留`id`、`parentId`、`name`、完整`description`、`conditionText`及`effects`，不截字，不从列位恢复身份；默认沿原生分支顺序，搜索只作稳定显示优先且整棵父子关系共同移动。四列对应的文本不添加等级前缀，等级由列标题说明。前置未收录节点仍保留在progression，不伪造父关系。

`Model.monsterInformation(data,monsterId)`只消费明确怪物事实，返回`monsterId`、`description`、`basicStats[{id,value,unit}]`、完整去重`notes[]`、`variants[{id,conditionText,text,stats[{id,value,unit}],sourceRefs}]`及`effects`。玩家属性网格只显示明确的health／damage／defense／speed／experience，以及单位为ratio或probability且原值在0–1内的missChance／jitteriness；内部追踪参数和超出概率区间的原生参数仍完整留在raw facts，不反推布尔值，不冒充百分比。原生变体身份及引用保留。中文玩家说明由真实证据适配生产，不在View用正则删除研究词句或把英文名反查为身份。名称详情只显示基础属性、真实条件变体及相关讨伐，不创建刷新／奖励搜索控件、子表或重复入口；主表及地点／物品消费者仍复用既有公开关系入口。

怪物主表复用现役临时`monsterId`单选参数和`monsterChoices`，选项来自当前有效环境全部怪物，包括尚未收录地点者；地点主表继续只提供其完整关系中实际存在的怪物。两者均按原生ID筛选，与来源、地点、奖励和自由搜索取交集，不入用户偏好。实时单选、清空和释放复用现役共享控件；独立手机不消费这些 PC 控件。

每个物品`heldEffect`必须为`null`或`{effects,usageText,sourceRefs}`，`effects`复用当前完整Effect，`usageText`为非空玩家说明，`sourceRefs`为非空稳定证据ID数组；无数值单位或旧字段别名。Content仅按原生`effect.requires`筛选有效效果；Application物品实体公开`heldEffect`，普通物品详情消费它，不为手持效果伪造饰品分类。原生物品、效果、获取关系及真实饰品的完整来源保持。

技能的`unlockText`负责完整解锁事件、配置替代路径及其玩家说明；`conditionText`只负责解锁之外额外的技能整体适用限制，无额外限制时明确为空字符串。两者保持各自展示职责，原生技能、事件和证据引用保持，不新增设置或迁移。当前五套剑与魔法技能只有已核实的解锁路径，没有独立的技能整体额外限制，因此适配器只在`unlockText`生成这些事件和配置说明，`conditionText`为空；不能把同一事件分别复制到两个字段。技能分支和具体效果自己的条件仍由各自记录完整负责。

`Model.skillRow.conditions`继续组合这两个不同职责的明确输入；详情分别消费原字段。新增真实额外条件时仍完整呈现，不在模型或DOM通过中文相似度、删字或通用字符串去重猜测两条规则是否相同。锻造目标枚举使用原生ID筛选，`Definitions.targetKindLabels`统一负责包括`tools`在内的中文展示标签，Model与Application共用该映射，不把“工具”添加成装备分类。

锻造的`Model.resultProjection`继续复用产出装备的完整效果；这些效果文案仍由`data/combat_equipment`唯一适配，不在锻造另存副本。操作自身的文案由`data/combat_rules.operation_facts(package, profile, item_facts)`统一组装，真实build与验收共同消费；`item_facts`为`combat_equipment.build`提供的完整原生资产物品数组，保持其明确原生顺序，不能以最终目录裁选并按ID重排后的`combat.items`替代。中文化只修改展示字段，原生身份、属性数值与单位、条件、材料数量及来源引用保持原值。消费者闭包内确有代码泄漏的装备效果应在原负责人处修复，不能在视图删除或屏蔽。

Model.skillProgression 与 skill 实体 progression 提供逐级原生 level 复合 ID、parentId 树及未收录前置列表；不按中文名称或列位推测父关系。

### 技能经验来源详情

技能必需提供 `experienceDetails`，为 `null` 或含 `sources`、`exclusions` 数组的对象。`null` 表示尚未提供结构化经验明细，不能解释为该技能没有经验来源。当前法术之道提供完整现役施法、阅读和起步经验，其他技能继续消费各自 `levelingText` 摘要。增加此字段的原因是原摘要漏掉定位施法公共入口、技能书及起步经验，并把变形／放逐的施放奖励与成功奖励混为一条；影响限于 PC 技能查询，不改游戏规则、职业选择或偏好。

`sources` 每项含 `id/kind/nativeId/name/experience/additionalExperience/conditionText/additionalConditionText/noteText/sourceRefs`。`kind` 仅为 `spell/book/initial`；`nativeId` 为原生法术 ID、qualified 书本 ID 或明确原生起步规则成员；`id` 为紧凑 JSON 数组 `['skill-experience',skillId,kind,nativeId]` 的字符串，不含显示名或数值。`experience`、`additionalExperience` 均为非负整数，单位 XP，不允许 null；前者为该动作的基础奖励，后者为满足额外条件时追加的奖励。追加值大于零时 `additionalConditionText` 必须非空，等于零时为空。`name` 仅展示；三个条件／备注字段为展示字符串，空字符串表示无该项说明。`sourceRefs` 为非空稳定来源引用数组，绑定同版法术注册、定位确认、成功效果及读书处理证据，不从说明文字推算数值。

`exclusions` 每项含 `id/nativeId/name/text/sourceRefs`，以原生法术 ID 及 `['skill-experience-exclusion',skillId,nativeId]` 复合身份记录现役不授予本技能经验的动作；`text` 必须非空，说明零经验或经验归其他技能，不把停用的研究条目混入正常目录。领域与浏览器入口严格校验身份、非负整数、追加条件及来源引用；正式构建仅读取登记证据，不访问游戏安装。

`Model.skillExperience(data,skillId)` 为唯一分组与合计投影，按明确 kind 提供施法、阅读／起步及排除项；成功合计只对同一次动作的基础和追加 XP 相加，不跨来源累计。Application 的技能实体公开此投影，技能搜索同时覆盖来源名称和完整条件。主表“经验获取方式”及完整技能详情均可进入私有 `skill-experience` 详情；沿用同技能原生 ID、现役返回历史、焦点／滚动恢复、停用与释放，不新增实体、全局路由或持久化字段。详情表的 XP 按数值语义右对齐并采用等宽数字，条件完整左对齐。适用验证包含原生证据与纯数据回归、严格错误输入、模型／视图以及 Windows Chrome 的 file／HTTP 实际产物和生命周期。

## 页面、偏好和比较

公共角色 equipment、locations、forging、monsters、skills、info，category 独立于 season。CombatContent.resolve 提供明确有效事实与元数据；CombatApplication.create({input}) 公开 query、choices、comparison/changeComparison/endComparisons、item/monster/location/operation/skill、navigation/resolveRoute 与 dispose。itemFacet 是不消费表格偏好的只读查询。

路由为 #/combat/<role>/<category>，默认 equipment/melee；公开实体类型 combat-item／combat-monster／combat-location／combat-operation／combat-skill 使用原生 ID。外壳从已登记 frame 的 GuidePage.navigation() 取元数据，不读私有 DOM；失效路由通过现役消息 replace:true 替换，避免历史循环。

内容关闭后保存仍合法的偏好、应用有效回退：不可用护甲／盾或技能入口回 equipment/melee，不可用工坊回 forging/forge；消失的详情关闭并保留父上下文，不自动启用 Mod。未知 ID 明确未找到，零筛选结果保留分类。临时详情历史保存明确范围、折叠、页码、焦点与滚动，按生命周期释放，迟到结果不能复活。

偏好 schema11 按 vanilla／modded 保存合法分类、各组筛选／搜索、排序及列设置。monsterId／rewardItemId、比较篮及 highlightDifferences 不持久化；skills 无 effect 字段，装备 comparison/name 为前两固定列且 comparison 不排序。PC 即时提交，表格设置即时提交；桌面分组与列设置见[PC 运行时](pc-runtime.md#pc-公共呈现)，不表示独立手机复用该 UI。

Application.comparison(category)与changeComparison({category,action,itemId})拥有临时2–4同类篮，action为add／remove／start／stop／clear；endComparisons结束模式保留同应用候选。query比较时从完整有效同类base取原生itemId，再沿原排序；退出恢复原筛选，移除不足2结束，环境重建或dispose清空。

`Application.comparison(category)`继续拥有每类2–4件同类临时篮，增加布尔highlightDifferences及differingColumnIds数组；`changeComparison({category,action:'highlight',enabled:boolean})`明确设置，只有active、开启highlightDifferences且至少两件时返回差异列。停止比较不突出，清空／环境重建／释放清除；不写偏好。effects中部分触发概率和持续时间仍仅有作者原文，所以比较显示还统一比较raw effect.text，不解析其中文或把文字用作实体身份。限制是仅译文不同也可能突出；后续应由结构化机制字段消除此呈现噪声，当前合同不据此猜测新机制。视图只按语义列ID加标记，不自行解释效果或按列位置比较。

当前语义列fixedWidth是可选的正有限number，单位CSS像素，无单位转换；缺省undefined表示内容测宽，null／0／字符串／非有限值不合法。当前唯一生产者为equipment comparison=52；共享table-autowidth独占初始、内容／容器变化、span和伸展预算，Columns只按同一声明设置名称偏移。该元数据不进入用户存储，不是旧数据兼容；未声明的现役定义及原测量公式保持。

## 维护验证

结构变更同批更新真实生产者、消费者、构建输入及有效检查。概率检查保留完整池、区域奖励、实际 pair、替换与独立判定，主表、来源和详情方向复用同一范围。工艺检查完整操作、候选、投入、覆盖及未生效状态。界面验收使用实际当前产物，覆盖激活、停用、恢复、取消路径。
