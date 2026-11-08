# 鱼类、加工状态与语义列

> 类型：领域接口合同；适用：PC 鱼类与加工页面、公共详情及独立报告；状态：现役。

本页维护当前数据、应用、状态和交互合同。独立手机接入范围由[手机合同](mobile-development.md)维护，不使用本文的 PC 页面实例或偏好。“旧共同窄屏”仅说明尚在 PC 共享代码中的历史呈现实现，不表示继续维护旧手机或适用于新 Taro 工程。实现和验收阶段以[当前状态](../status.md)为准。

## 当前分层与状态所有权

鱼类的 Python 数据/领域层生产捕获、价格、鱼塘和钓点事实；`fish/application.js` 组合公开纯模型，统一图鉴、熏鱼、鱼塘经济/材料、钓点及详情查询。加工的 Python 规则/页面模型生产 registry/index/chains 与目录；`processing/application.js` 统一路线及比较矩阵的数值投影、筛选、推荐、排序和缓存。两个应用均显式接收数据、规范偏好与全局条件，不读取 DOM、文件、环境或 localStorage。

`state.js` 负责默认值和合法性；`storage.js` 负责注入式 I/O；鱼类 `runtime.js` 和加工 `controls.js` 负责应用实例、唯一状态与生命周期。领域视图消费应用输出，不从中文标题、`cropKey` 字符串、DOM 行序或格式化金额重建业务数据。PC 与旧共同窄屏使用相同应用、条件和语义列；设备/来源隐藏只属于内容投影，不丢弃完整目录中仍合法的当前选择。

职业、事件、煤价和运气由外壳全局条件维护。领域偏好不保存其副本。`profile` 只有 vanilla/modded，Susan 是全局事件情景并共用 modded 偏好；不读取旧键、不迁移、不设字段别名。

| 领域 | 唯一当前键与版本 | 当前顶层结构 |
| --- | --- | --- |
| 鱼类 | `stardew-guide-fish-v9:<profile>`，`schemaVersion:9` | `groups`、`pondSeason`、`columns`、`visibleColumns`、`atlas` |
| 加工 | `stardew-guide-processing-v8:<profile>`，`schemaVersion:8` | `filters`、`view`、`devices`、`routeOrder`、`matrixOrder`、`visibleColumns`、`sorts`、`equipment` |

目录中未知 ID 删除，新列按明确定义补齐；固定 name 保留。当前键缺失、坏 JSON 或非法版本回默认；I/O 读取失败保留最近规范内存，未保存会话优先于磁盘旧值。读取失败与未保存分别提示，后续实际成功读取/保存分别解除对应状态，返回对象不污染存储内部快照。

## 鱼类数据、纯模型与应用

### 身份、单位和来源

同批 `fish-data`、`pond-data`、`fishing-sites-data` 与来源选项是应用输入。鱼类、鱼塘、来源和规则使用原生鱼 ID、稳定 contentPack 与规则身份；显示 pack/name 只用于呈现、文本搜索和名称排序。`allFish` 保持完整竞争池，局部来源/搜索不得移除真实竞争者或重新归一化概率。

| 字段/记录 | 类型、单位与空值 | 来源与真实消费者 |
| --- | --- | --- |
| `contentPack` | 非空稳定字符串，无单位；V 或明确内容包 ID | 资产所有者与已核实来源；内容闭包、主表来源查询及 Rivera 适用条件 |
| habitat `locationId/locationAreaId` | 原生地点 ID；区域为 `string\|null`，null 表示规则未指定区域；无单位 | 原生 Locations 规则；地点分组与摘要，不使用译名去重 |
| habitat `habitatId`、鱼塘奖励 `rewardRuleId` | 必填稳定字符串，无单位 | 当前生产者基于原生来源/规则生成；应用详情行、引用和稳定身份 |
| habitat `capture` | 契约1：`schemaVersion:1,method:rod\|trap,times:int[][],weatherId,eventIds,inherited,unsupportedPatchConditions,ruleKey`；钟点为游戏 HHMM 600–2600，保留原结束边界；trap 的 times 为 []、ruleKey 为 null，rod 规则 ID 非空 | `domain/fish/habitats.evaluate` 接明确规则、定义及条件；钓点资格、季节/日期/时段/天气和事件，不解析显示说明 |
| 钓点 entry | `weatherId:all\|rain\|dry\|unsupported`、`issueCodes:string[]`；与显示 issues 同序配对；无单位、数组可空 | 明确捕获事实；12 类稳定原因决定可计算性，未知天气明确 unsupported/weather-unmodeled |
| 原始价格 | raw 为 3×4 职业/品质整数矩阵；熏鱼另有工匠首轴，金额 g/条，无职业/普通索引均显式；不以列位置作为业务身份 | `domain/fish/prices`；图鉴和熏鱼，品质/职业取整及 float32 阶段保持 |
| 鱼塘数值 | 数量份、日均份/塘/日、概率 0–1、金额 g/塘/日、加工游戏分钟/天；`quantityMean:null` 表示无成功产出均值，等待 `Infinity` 是内存“不会产出”表达，不能改为真实 0 | `domain/fish/ponds` 与 `FishPondModel`；经济、材料和详情。`canPond:false` 是明确不适用 |
| 钓点数值 | `p:number\|null` 为 0–1 时间加权概率，`raw/smoked/best:number\|null` 为 g/条；范围未完整建模时保留 null 与覆盖原因 | `FishingSiteModel` 的完整鱼池与时间加权；列表/详情只投影可见原值，不重新归一化 |

`GuideFishContentModel.create(selected)` 公开 fish/ponds/sites/allows/partial，selected 为 null 或当前包 ID 数组；部分内容仍保存完整竞争池。`FishSmokingModel.project(records,qualities,{profession,artisan,rivera,coalPrice})` 输出 raw/smoked/net/gain；`FishPondModel` 提供 population/economy/materials/detail/compareQuantity，0 鱼群请求表示满塘。`FishingSiteModel.combinations/potentialFish/queryRange` 分别提供场景、潜在鱼和完整范围值；地点资料由应用按原生地点／鱼区关联现役捕获事实，`FishingSitePresenter` 只生成时间、说明和显示记录。

### 公开应用出口

`GuideFishApplication.create({input})` 接收 `GuideFishContentModel.resolve` 的唯一有效输入，建立页面应用；传输适配在 runtime 读取明确 fish／ponds／sites／processing／sources 后完成，应用不再次读取 DOM 或重投影内容包。`catalogue()` 返回完整规范状态目录，`datasets()` 暴露明确 allFish/projectedFish/projectedPonds/projectedSites/visibleFishIds，`allows/partial/conditions` 提供当前投影及全局条件派生。主查询为：

- `prices(preferences,global)`、`smoking(preferences,global)`：返回有序记录数组，带稳定 rowId/fishId、原值价格或扣煤增值、明确地点数组等呈现字段。
- `pondEconomy(preferences,global)`、`pondMaterials(preferences,global)`：返回有序行及明确对象季节；奖励按稳定物品/规则关联，保留原概率及不适用状态。
- `sites(preferences,global)`：返回 `{rows,status,scenario,quality}`；非法时间范围返回空行和 `invalid-range`，不能猜测有效范围。`siteScenario` 只组合规范查询和全局条件。
- `habitatDetail(fishId,{season,magic,search})`、`siteDetail(siteId,{search})`、`pondDetail(fishId,{population,search},global)`：返回明确 status/rows 与必要来源/条件/说明；`entity({kind:'fish',id})` 提供显式定位。目标当前不可用时返回 unavailable/null，不从显示名反查。

查询、排序、适用性和数值缓存均归应用；完整模型/详情输出不进入用户偏好。`dispose()` 清缓存并终止应用使用。图鉴品质列显式映射 `price-normal/silver/gold/iridium` 到原矩阵品质 0/1/2/3；语义定义 getter 在明确职业上下文中取值。null 排在已知值之后，文本排序只用允许的显示文字；对象季节/来源查询只筛结果。

### 鱼类当前偏好

`groups` 包含 raw、smoking、pond-economy、pond-materials、sites。五组的 `contentPacks:string[]` 默认完整目录、空选零匹配；raw 有类别、搜索、对象季节，smoking 有类别/品质/搜索/对象季节，鱼塘两组各有数量/搜索及经济或材料条件，sites 有季节/日期/时段/天气/等级/水深/完美率/浮漂/鱼竿等合法查询。职业/煤价不在这里。排序是稳定 `sort:string` 和 `direction:1|-1`，各组默认由 FishState 明确声明。`pondSeason:all|spring|summer|fall|winter` 为经济/材料共用对象季节，默认 all。

`columns` 和 `visibleColumns` 按五张表 ID 保存完整顺序及可见列 ID：raw-fish-table、smoking-table、pond-table、pond-material-table、fishing-sites-table。地点详情是固定六列资料表，不进入排序或列配置。默认显隐取各表明确的 `defaultVisible`，鱼塘等表有合法默认隐藏列，name 固定；合法隐藏选项继续保留，列隐藏不改变价格、概率和排序。

详情无局部来源筛选、来源目录或来源草稿；打开时搜索清空，必要季节/鱼饵条件按入口初始化，详情消费当前全局内容投影，不把主表局部来源条件传入竞争模型。熏鱼增值与鱼塘产出状态作为结果列，不据此另设筛选状态。

`GuideFishPage` 与 `GuidePage` 是同一 runtime，公开 `configureApplication/application/preferences/conditions`、`group/register/bind/watch`、`pondSeason/setPondSeason`、`columns/setColumns`、`visibleColumns/setVisibleColumns`、`sort/setSort` 及共同生命周期。group 提供 `read/update/save/restore/begin/apply/cancel/isDraft`；PC 即时更新规范状态，旧共同窄屏 begin 保留基线和草稿，apply 只提交与基线不同的字段，cancel 恢复应用值；钓点 end≤start 时拒绝应用。真实控件由共享面板移入/还原，草稿不持久化。主表 search、临时详情查询与列面板各自拥有明确呈现范围。

## 鱼类与地点资料

鱼类详情售价为quality/raw/smoked三列（g/条），不另展示扣煤收益区；基础价摘要与逐条捕获条件分开。总详情的获取查询显式包含magic，与当前habitatId集合一致，重置恢复入口初始条件。地点详情使用 siteDetail(siteId,{search})，只消费当前地点／鱼区与原生捕获事实，固定展示鱼类、季节、时间、天气、方式和附加条件；不使用外部收益场景，不提供概率、售价、收益、品质分布、排序或列设置。外部钓点收益规则与资料查询职责分开；地点详情不拥有收益缓存或偏好。

`fishDetail(fishId,global)` 以原生ID组合当前环境鱼类事实、完整捕获记录、现役四品质售价矩阵与鱼塘详情，不接受主表筛选。无当前鱼返回unavailable，无鱼塘规则由pond.status明确表达。金额g/条、概率0–1与原habitatId／rewardRuleId保留；详情仅为应用输出，不新增事实版本；地点资料不保存列配置。公开字段、输入与应用所有权按本页维护。

`fish/details.js` 为公共物品客户端适配，鱼名与跨域fish实体进入同一物品资料；`itemFacet`保留鱼类本体、完整品质候选、当前品质售价、捕获条件和自身鱼塘基础事实；公共物品不生成跨路线生产／加工关系表，也不调用 processingFacts 生产完整加工收益行。合法品质/风味候选直接枚举有效原生input/routes产物元数据。真正鱼塘获取来源仅列来源鱼和最低鱼群门槛，不重复全量收益生产表；捕获与实际鱼塘获取section以`acquisitionStatus:known`标识。完整加工收益行及 processingFacts 缓存由加工图鉴消费；详情自身的成品短价表复用原领域单位价规则，见[详情内容合同](entity-detail-completeness.md)。名称入口由公共详情唯一呈现。钓点专题明确称“钓鱼资料”；鱼塘、获取条件查询等明确专题与GuideFishHabitats.open仍保留，父子返回/滚动/焦点按现役生命周期。

## 鱼类筛选与鱼塘获取

- 熏鱼 `groups.smoking.kind` 使用 `'' | 'normal' | 'legendary'`，默认空表示全部，归 filters。按同一原生鱼 ID 对应事实的 `legendary:boolean` 筛选，先保留明确品质、职业、煤价计算结果，再筛记录；不得根据名称或捕获地点猜类别。PC即时更新，旧共同窄屏用当前组草稿应用／取消。
- 鱼塘材料 `groups['pond-materials'].item` 保持 `special | all | roe | 原生奖励物品ID`。前三项是明确查询范围，不是游戏实体。视图复用 `GuideSearchChoice`，点击先列候选、输入实时匹配、单选后保留标签；输入文本、弹出状态和键盘高亮不保存，只有选择／清空动作更新物品ID。清空回明确默认 `special`。来源、季节和搜索不改变完整候选身份；合法但当前环境无产出的已选ID应明确提示，不能从显示标签反查ID。旧共同窄屏选择先写同一材料组草稿，取消不写入。
- `pondDetail` 继续消费原生 fishId、鱼群和全局条件，新增 `acquisition` 展示投影：`fishId:string`、`summary:string`、`available:boolean`、`locationIds:string[]`，无单位；无已收录鱼类／钓点时明确空态。数据从应用现役 `visibleMap`、`habitatDetail` 和原生地点／鱼区关系取得，不复制捕获模型或按名称关联。摘要不声称已穷尽所有获取渠道。
- 鱼塘获取方式按钮调用鱼视图公开入口 `GuideFishHabitats.open(fishId,{season,onReturn})`。入口只以原生ID定位当前鱼，复用已有钓点详情、季节／鱼饵／搜索、空态和旧共同窄屏呈现。先关闭鱼塘弹框再打开钓点，关闭／返回恢复原鱼塘主体、目标页、临时产物查询及焦点；停用／释放清除回调，任何时点不叠开两个 modal。
- 鱼塘详情直接消费结构化容量、繁殖、产物、概率与扩容请求，不生产额外 `sourceInfo` 展示字段。原 `ruleId/source` 保留在事实与核查链；每日概率／满塘概率口径及金色动物饼干仅增数量的真实规则由普通说明呈现，页面不展示资产路径、原始规则编号或核实声明。

直接依赖为：事实适配 → 纯鱼应用及现役模型 → 唯一偏好与 runtime → smoking／ponds／habitats 视图；共享单选只管交互和显示。新增公共资源必须同时接入 Python 鱼页资源清单和真实独立报告；当前 PC 定点检查覆盖原版／Mod、部分内容、空匹配、类别与品质交集、弹框返回及停用释放；旧共同窄屏原验收只在历史执行中追溯，不扩展本轮验收范围。不得据采集者存档或当前进度裁剪资料。

## 加工数据与应用

### 当前 catalogue6 与 canonical registry

`processing-catalogue-data` 当前 **schemaVersion:6**，包括 profile、完整 sources/kinds/produceTypes/plants、独立设备来源 `equipmentSources`，以及 `devices:[{id,label,chain,machines}]` 和明确的 `sectionDevices:{[sectionId]:string[]}`。植物分类与[作物 catalogue5](crop-state.md)一致；每条实际原料按 `plantingId` 定位种苗，再以 `itemId` 读取 `produceTypesByItem`，不把种苗所有产物的并集套到单条路线。单步及多步设备选择目录均来自全部有效路线；`sectionDevices` 由 Python `priority_report` 记录各季真实单步和多步选项，再与偏好/内容取交集。字段无单位、不可 null；没有设备为 []，不能扫描 DOM 选项补业务成员。

registry 的 `id:string` 是种苗、投入物品及 machine/rule/output/quality/input/count 的 canonical JSON 身份；全部单步和多步记录均绑定种苗。`plantingId/itemId` 必填非空字符串，无单位；整数 ref 只用于 registry/index 的紧凑运输，不是持久化实体身份。`cropKey` 是不透明稳定分组键，不能拆解取物品 ID。真实 net／gross、明确条件和当前设备选择各由现役所有者维护，registry 不表达个人拥有或进度。

| 字段/应用结果 | 类型、单位和空值 | 来源与消费者 |
| --- | --- | --- |
| `rawPrices/salePrices/auxiliaryCosts` | 按职业映射的 g/原料，熊知识为稀疏覆盖 | Python 同批公开规则；ProcessingModel.evaluate 的原始事实，应用不改写 |
| `coalUnits/coalReferencePrice` | 个煤/原料、g/煤 | 路线辅料与参考价；全局煤价只调整真实煤成本 |
| `timings` | 有序步骤，稳定 machine、批量 input/output；minutes 为游戏分钟或 null，days 为明确日历天，bulk 为批量完成标识 | 原路线；应用输出当前晾晒架位置已规范的分钟数，视图/语义 duration 直接消费，不再重乘 |
| `work/rackWork` | 设备天/原料 | 原路线工作量；室内晾晒架增加明确 rackWork，批量路线不伪造逐件效率 |
| `raw/sale/auxiliaryCost/net/gain` | number，g/原料；无路线时 net/sale/gain 为 null，原料 raw 仍保留，辅助成本为 0 | `ProcessingModel.evaluate`；路线、矩阵、详情、推荐和排序 |
| `efficiency` | number|null，g/设备天；bulk 或无有效工作量明确 null | 模型 score；不适用不能写成 0，净回款及增值仍可比较 |
| `batchInput/batchOutput` | number，份/批；无真实路线可缺省，语义 getter 返回 null | 原批量规则；完整路线表和详情 |

`ProcessingModel.valuesFor/evaluate/score` 继续负责显式条件定价。`ProcessingApplication.create({input})` 提供 `query({sectionId,preferences,conditions})` 和 `dispose()`。输入 facts 显式包含 catalogue、registry、index、acquisitions、deviceAcquisition及schema4 equipment，内容归属由 resolve 处理。query 返回 `{records,routes,matrixRows,matrixDefinitions,routeDefinitions,availableDeviceIds,usedDeviceIds,selectedDevices,costs,matrixSort,routeSort,criterion,rack,emptyRoutes,emptyMatrix,renderKey}`；records 保留该节完整 canonical 记录，routes 是有序可见路线，matrixRows 按稳定 key 分组并保留原料价、来源、byDevice 路线和当前最佳值。`best` 是矩阵的当前评分排序键，不要求生成一个虚构实体列。catalogue6另提供严格conditionCoverage:{schemaVersion:1,status:complete|partial,unresolved:[]}，registry条件路线完整保留；推荐只使用unconditional，未支持条件不生成假价格，详见[加工条件合同](processing-route-contract.md)。

应用统一处理来源/种植类型/实际原料类别、搜索、设备、bestOnly、推荐及并列（明确 1e-8 阈值）；推荐要求正增值。默认辅料说明按当前环境全年同批路线的最常见成本产生，不随某次搜索或季节临时改变。无设备仍能比较原料直卖；仅多步及混合选择在两种视图使用相同完整路线。价格条件、晾晒架位置变化使数值缓存失效；同条件重复查询与仅排序复用已评价 records/group，视图不再重复算推荐或按 DOM 排业务值。

### 当前加工偏好与呈现

`filters` 只含 `sources/kinds/produceTypes:string[]`（默认全选，空选零行）、`criterion:sale|gain|efficiency`（默认 sale）、`rack:outdoors|indoors`（默认 outdoors）、`search:string`（默认空）、`bestOnly:boolean`（默认 false）。`view:compare|routes` 默认 routes，页签按“加工路线明细”“加工方式对照”排列；当前版本合法保存的compare仍恢复；`devices` 完整稳定 ID→boolean，新增单步默认 true、多步默认 false；`routeOrder/matrixOrder` 保存完整列序；`visibleColumns:{routes:string[],matrix:string[]}` 默认显隐来自当前明确的columnDefaults目录且 name 固定；`sorts` 两组 `{key,direction:1|-1}`，路线默认 sale 降序、矩阵默认 best 降序。

路线默认语义列顺序为 name、products、source、device、raw、sale、gain、efficiency、recipe、batch-input、batch-output、duration、device-acquisition，最后一列默认隐藏。sourceLabel 为按 plant.pack 原生 ID 定位 catalogue.sources.label 的非空字符串，无单位，只供显示、文本搜索与排序，不写入 registry。路线表不含 acquisition 列；矩阵 acquisition 及其真实获取数据继续保留。products为结构化产物的名称排序，无数值单位；数量在数组中为item/原料。金额 g/item，效率 g/device-day，批量数量 item/batch；duration 使用应用规范 timings 换成游戏分钟排序，不能从“次日”文字恢复。矩阵列为 name/raw/完整设备 ID/acquisition，设备数值单位随 criterion 明确为 g/原料或 g/设备天。改中文、显示精度或列位置不改变身份、推荐或排序。

`comparison.js` 只载入明确运输数据和呈现矩阵/路线详情；`controls.js` 持有唯一应用及规范状态，通过内部共同 commit 更新。对外 `GuidePage` 提供 `init/activate/updateConditions/deactivate/dispose/isActive/isDisposed/current/storageKey/registerCleanup`，不公开另一套 DOM 查询结果。旧共同窄屏配置组移动同一 `.priority-controls`，begin 建带基础 revision 的领域呈现草稿，apply 经共同动作提交 filters/devices/sorts，过期 revision 拒绝并提示重开，cancel 还原当前值；PC 控件仍即时提交。矩阵与路线的列动作都更新同一 visibleColumns/顺序合同。

设备图鉴状态 `equipment` 单独保存 `sources/search/sort/order/visibleColumns`：来源默认完整 equipmentSources，搜索默认空，默认按name升序；列显隐与完整顺序按 equipmentColumns 规范，name 固定。应用的 `equipment(preferences)`／`equipmentDetail(id)` 提供设备查询与完整事实，不能复用路线筛选的来源或从表格逆推事实。公共`entityFacet(reference,conditions,preview)`与自然设备专题共用`equipmentPreview(id,preview)`：只显示当前明确组合的一套材料及适用局部开关，原始recipes／recipeVariants完整保留，不写equipment偏好、全局条件或游戏配置。设备材料的合法组合与原生规则见[当前效果合同](conditional-detail-controls.md)。

鱼类 `atlas` 使用共享 `GuideProcessingAtlasState` 规范加工图鉴的筛选、设备、排序、列及明确范围标记，实际领域目录和默认范围见[加工图鉴契约](processing-atlases.md)。它不覆盖原鱼塘、熏鱼或钓点的偏好。

### 设备快捷操作与矩阵列动作

`ProcessingState.deviceSelection(data,scopeIds,action)`接受完整catalogue、当前应用可选设备ID与all/none/single/multi，返回仅scope内的设备布尔patch；分类只读catalogue的明确chain:boolean。`availableDeviceIds:string[]`是当前section和内容支持的单/多步目录ID，无单位、不可null，空数组表示没有选项，非个人解锁状态。scope之外的合法设备选择保留，旧共同窄屏快捷操作只修改现役草稿，应用后才写规范偏好。

`usedDeviceIds:string[]`按当前完整matrixRows的非空byDevice路线归纳并以selectedDevices顺序去重。契约1，无单位、不可null，空数组表示没有实际使用；真实路线的零值、负收益或效率null均不改变用途判定。State.matrixVisibility(data,current,selectedIds,usedIds,action)返回完整可见列ID：show-selected-devices补入当前已选设备列；hide-unused-devices只移除已选且不在used中的设备列。原始选择、基础列、未进入当前矩阵设备的显隐、列序和排序保持，动作是一次明确操作而非长期自动隐藏规则。

领域controls提供getColumnSettings，在点击时读取最新projection和preferences并调用纯State；comparison登记两个label和回调。column-order只透传settingsActions，mobile-presentation通过现役perform/onSettings即时提交一次并刷新，不关闭弹层；空动作不建空容器，失活/释放后不读回调、不提交，释放解绑按钮监听。用户要求新按钮仅保留文字，无title、tooltip及附加说明。共享层不读取设备/路线、不持有领域查询或偏好副本。

### 加工行首次装载

嵌入页五个 `priority-route-priority-{season}` 只存有序 registry ref；`priority-row-sources` 以 text/plain 保存每个原始 ref 的一份明文行，manifest 契约1为 sourceId/unit/newline/ranges，单位 JavaScript UTF-16 code unit，单 LF 分隔。Python `deferred_rows_sink` 按已知 ID 直接交付，不从 HTML 反推身份。只在打开实际季节路线时切片解析该季、投影内容并关联应用记录；重复 ref 按原序保留，各季 DOM 独立。矩阵不解析延期行。

部分内容可生成明确无路线 fallback，不能以投影后 registry 长度推断原源码池；fallback 保留原料/种苗 ID、清空辅料/工作量/批量事实。独立页直接含完整 tbody，不增加第二套业务实现。首次装载后移除本季待装载标记，缓存往返复用实际行，释放清源码缓存。完整载体边界见[明文行源码](plaintext-handbook.md#加工记录与明文行源码)。

## 路线产物、步骤与计价

加工 catalogue6 与统一 registry 以 `selectionId:string` 表示单设备原生ID或 `chain:` 加有序原生设备ID的组合，`machineIds:string[]` 按加工顺序列出真实设备；none 为 `selectionId:'none'`、空 machineIds、products/timings/auxiliaries 空数组。身份继续由种苗ID、原料对象ID及有序原生规则步骤组成。所有可加工收获对象按种苗 yields 的原生对象ID枚举，不只取首产物。matrix 与 routes 消费相同 registry、相同数量/职业/事件/煤价/晾晒环境求值和推荐集合，不另生产或拼入仅矩阵可用的链价格事实。链选择目录直接来自 catalogue.devices；matrix 和 routes 不维护另一套链价格载荷。

`batchInput:number`、`batchOutput:number` 为 route.rawCount、route.outputCount 所给完整路线末批折算投入/成品数量，单位份/路线批；`batchMinutes:number` 为各步骤原生单批等待分钟之和（一天按1600游戏分钟），用于明确的步骤等待排序，不表示凑批或并行后的日历完工时间。玩家时间单元格逐步展示等待；`work` 继续为每份主原料的总设备日，批量设备 efficiency 为 null。products 继续按每份主原料数量流生产 final/coproduct，保留实际原生对象ID、quality、preserve，不从路径反推。字段来源为同条明确 route.steps/rawCount/outputCount，适用于单步和多步；none 无批量字段。设备选择、列设置及保存遵守唯一加工偏好 schema8，无旧结构读取或迁移。

三类加工路线明细使用语义列 `products`（“产物”），与原料名称及原有路线／配方文字分别展示。作物由 `domain.processing.records.route_sale_details` 生产明确 `products` 数组，单步记录、链式记录与其价格变体共用该生产者；无路线为 `[]`，不从格式化路径或配方中文解析成品。`products[]` 字段为：`itemId:string` 原生物品ID、`preserve:string|null` 原生味型原料ID（null表示无味型）、`quality:0|1|2|4`、`label:string` 展示名、`count:number` 每份主原料最终可出售份数、`role:final|coproduct` 主成品／副产物。数组不可null，count为正的原始精度数量。数量沿原步骤 `input/count/coproducts` 正向累计；早期副产物不投入后续步骤，同一原生物品／品质／味型／角色的副产物合并数量。

现役作物 `FLAVORED_ITEM` 的输出规则类型 `Wine/Juice/Jelly/Pickles/DriedMushroom` 在产物显示投影中，明确规范化为对应游戏物品 `348/350/344/342/DriedMushrooms`，并保留原生preserve。该转换来自当前味型输出语义，不把规则类型当物品ID，不改写既有路线身份或数值。展示名只由已经按ID定位的产物与preserve对象生成。

作物 `timings[]` 保留每批数量与等待单位，并提供 `inputItemId/outputItemId:string` 原生物品ID、`inputName:string` 展示名、`quality` 和 `ruleId:string`；规则身份来自步骤原值，分钟／天仍允许现役null。应用／视图只呈现结构化产物、数量和已计算价格，名称仅用于文本排序和搜索。产物列紧跟原料，随后为来源与设备；完整默认列序由加工偏好章节维护。

三类路线的语义列 `recipe` 统一显示“产物明细”。作物应用与静态单步表格从明确 `timings[0].inputName` 和各步 `outputName` 正向连接 `A → B → C`，不重复中间产物，不拆解已有格式化 `path`。辅料、各步投料／产出数量和耗时继续在共用加工详情完整呈现，不拼在产物明细列。原生路线ID与金额不变。

作物路线筛选的 `bestOnly` 控件显示“仅推荐”，在来源、种植类型、果实类型、比较依据和搜索之后，作为筛选组最后一个条件。模板直接调整真实DOM顺序，PC 与旧共同窄屏的控制组复用此顺序；加工方式对照继续隐藏该控件。该行为使用本页唯一加工偏好合同。

加工比较依据sale明确读取既有salePrices经当前条件求出的sale，不扣辅料；路线sale列与矩阵sale模式的正文、排序和评分消费同一字段。gain=sale−auxiliaryCost−raw，efficiency仍为扣全部成本的增值/设备天，推荐始终要求gain>0。成品售价按每份主原料折算全部最终成品；默认比较依据为 sale，使用唯一加工偏好 schema8。鱼类熏鱼表显示 raw、smoked“成品售价”、gain“加工增值”；内部 net 用于计算 gain，不设同义展示列。钓点概率加权扣煤收益和鱼塘收益不是成品单价，继续保留其经济含义。

## 加工原料与产物的实体入口

原料名按应用显式itemId打开公共物品详情，产物名携明确quality和qualified preserve打开相同实体资料；内容由五领域公开facet提供，不以当前路线代替成品。加工步骤、矩阵金额和“产物明细”动作保留明确路线详情。作物加工原料列只打开公共物品详情，植物自身资料仍由作物领域提供。主手册及独立报告使用同一[实体详情](entity-details.md)协议。

`plant`公开实体深链仍按原生种苗ID验证，是明确的植物导航而非物品原料名称行为。实体/变体/返回/取消及独立报告物品宿主见[实体详情契约](entity-details.md)，无旧结构或导航兜底。

作物、动物与鱼类路线/方式对照中的原料名称统一公共物品详情；鱼类通过原生input.preserve传递风味，不按kind、显示名或首条来源鱼反推。引用携qualified物品ID、实际quality和qualified preserve（无风味null），同一物品状态从任意表打开同一资料。矩阵金额和明确配方动作仍进入完整路线/步骤场景，现役产物品质与矩阵样式保持。

公共物品按当前合法选中风味汇集全部合法品质的价格与自身事实，明确 quality/preserve 引用必须合法；候选目录完整，切换由详情自身动作决定。无匹配明确引用时selectedVariantId为null并停止展示其它品质/风味资料，不暗选首项。仅提供物品 ID 时，按公共详情的权威提供者和真实变体目录确定默认，不把未知或无效显式引用当作普通品质／无风味；鱼卵获取只关联所选preserve的原生来源鱼，不能列出其他鱼的产出收益。未携品质规则的种植基础事实可保留，但不得拿普通品质售价冒充其它品质价格。

## 加工导航与统一说明

加工入口按设备图鉴、作物加工图鉴、动物产物加工图鉴、鱼类加工图鉴、加工说明排列，默认进入设备图鉴；PC 与旧共同窄屏消费同一外壳菜单。唯一说明路由为 `#/processing/info/<season>/<topic>`，由加工页面承载，不读取旧路由或提供重定向兼容。各图鉴继续消费原领域应用和当前合法偏好，返回保留已选图鉴及筛选。

说明属于 render 层：`guide_help.py` 以显式模板资源与当前 profile 为输入，组合加工金额、设备时间、操作、动物产物、鱼类加工及环境／事件说明。动物加工与熏鱼段落由原领域和加工说明共用同一模板片段，不从已生成页面或其他领域 DOM 提取。外壳仅导航与传 topic，规则、领域事实、状态版本和计算不变。作物加工明确按每份原料比较，综合种植收益需结合成熟时间、收获次数和种植成本，到作物模块的种植收益规划查看。实际执行按[历史计划](../plans/processing-navigation-help.md)追溯，当前合同不复制执行数字。

## 共同生命周期与语义列

两域复用 `GuidePageLifecycle.create` 的唯一规范偏好、条件订阅、revision 和有效绘制边界。初始化幂等；快照 `isCurrent()` 拒绝过期绘制。外壳显示合法 ready frame 后顺序发 conditions、route，子页完成显示后自行 activate；父页只在隐藏/淘汰时 deactivate/dispose。隐藏或释放页拒绝迟到激活，停用条件变化不绘制，重新激活消费最新合法状态。BFCache 停用/恢复，普通离开释放；ready 等待 DOMContentLoaded 及真实尾部消费者安装。

`initSemanticTableColumns` 使用完整定义、`getOrder/onChange/getVisible/onVisible`，鱼类 `FishColumns.attach/refresh` 使用相同状态合同并接 `GuideMobilePresentation.mountColumns`。PC 与旧共同窄屏仅通过共同表格设置共享顺序、可见列和适用排序动作，拖动及Alt移列完整退出；表内完整横向滚动是呈现行为，不改变业务覆盖。普通配置面板仍由呈现层持草稿；列设置的显隐、上下移及内部恢复即时提交，不设列草稿应用/取消。停用关闭配置、设备、列设置及详情，释放取消监听、观察者、移动呈现及应用缓存。备注、详情搜索和临时分页不进入领域偏好。

列适配只按 `data-column-id` 重排真实节点，保持固定 name、现有排序按钮/焦点。`column-order.js` 的结构缓存只因单元格结构/语义 ID 变化失效，不把正文变化当业务输入。加工矩阵仅在实际 sort ARIA/文字变化时写入表头，按稳定成员集合变化刷新行高亮接线；纯排序保留未变表头、recipe、来源按钮及其按钮级临时情境、选中行和焦点节点。备注通过原来源按钮查看完整详情，获取列与语义备注列不提供行内展开；独立与内嵌报告停用时均由领域关闭详情，不依赖外壳代关。
