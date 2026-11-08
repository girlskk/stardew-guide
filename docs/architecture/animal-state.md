# 动物状态与生命周期接口

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

## 实体资料与当前结果

`animalDetail(animalId,{conditions})` 按有效动物原生ID读取本体与全部普通/豪华产物和条件，不消费养殖结果行/表格列。`lookup`只用于明确结果，不能承担动物实体；`routeDetail`按显式原料ID、品质与稳定路线结果ID查询单个场景。原料名称只进入公共物品详情，原名称专用的四品质全设备`inputDetail`接口随唯一消费者退出。

`itemFacet(reference,conditions)`直接读取原生产品来源、当前口味各合法品质售价、完整品质候选和有效原生产物变体；不再生产跨路线加工关系表或其专属全集收益缓存。来源section以`acquisitionStatus:known`表达实际已知获取，不从显示文字判断。动物产物规划与加工图鉴继续保留完整路线计算，动物本体介绍、明确路线/压蛋场景和现役矩阵样式不变。原料及成品名按qualified id、quality及qualified preserve（无风味为null）使用公共物品视图。接口与单modal返回见[实体详情](entity-details.md)。

## 猪的全年平均单季规划

动物状态使用下方唯一当前偏好合同。加工图鉴的Atlas环境／分类上下文由其规范化接口管理，动物状态只持有该明确子结构，不复制另一套图鉴规则。

猪与其他动物共用计算天数；猪另输入`planning.pigForageDaysPerSeason`，类型为0–28的有限小数，单位是全年平均后的天／季。其含义为全年预计可觅食天数÷4，领域按`计算天数÷28×平均单季觅食天数`计算本周期有效觅食日。季节选择和旧`pigDays`退出，不保留别名、旧键或冬季强制归零分支。用户可以为特殊天气、Mod及实际放养情况输入自己的估计，产品不读取当前存档来裁剪查询。

数据适配`data/pig_planning.py`只从独立`data_sources/pig-planning-2026-10-28`包的明确ID读取当前原版证据，调用纯`domain/animals/planning.py`计算天气参考，投影为动物事实`D.pigPlanning`。领域不读取文件、安装目录、环境、DOM或存储。证据包记录1.6.15.24356原生资产、必要方法、来源与真实消费者；其他有效语义证据按[维护清单](maintenance-inventory.md)及manifest保留，不升级旧快照。

`D.pigPlanning`当前合同为schema1、稳定身份`Pig:annual-average-foraging`，`animalId`固定使用原生`Pig`。`seasonDays=28`、`seasonsPerYear=4`为正整数；`defaultForageDaysPerSeason=17.3`为天／平均季，`referenceAnnualWeatherDays`、`firstYearAnnualWeatherDays`为天／年，`referenceWeatherDaysBySeason`按spring/summer/fall/winter原生季节ID给出天／季；`defaultTrufflesPerForageDay=3`为个／只／有效觅食日，`continuationFriendshipDivisor=1500`为原生好感续产分母。字段均必需且不接受null，`sourceRefs`为非空、唯一的稳定证据ID数组。

17.3是原版自然天气参考的一位小数近似：正常年春23.425、夏22.484、秋23.425、冬0，全年69.334÷4≈17.3；首年教程天气参考约69.066÷4≈17.3。计算包含月初、传统节日、夏13／26雷雨与绿雨覆盖；绿雨不设置IsRaining标志，原生猪觅食判定不将其当普通雨天。该参考不包含祈雨、婚礼、修改天气的Mod、关门／缺勤、幼年、饥饿、时间不足或场地堵塞，不能称为每季固定天数或所有场景的实测平均。

`planning.truffles`继续是用户明确输入的非负有限小数。默认3只表示满好感、活动时间及空地充分，并把续产机会视为独立时的理想参考`1÷(1−1000÷1500)`；实际原生随机数还以猪ID、日期和时刻重新播种，同一时段的尝试可能相关，不能声称精确游戏日平均。原生0.2%松露蟹替代及放置失败不另伪造一个通用折扣。当前好感的同口径理想参考可以说明，不能偷偷覆盖用户输入。收集者的额外拾取仍独立乘1.2，品质与植物学家规则保持原负责人。

应用缓存明确依赖平均单季天数，移除旧季节／pigDays依赖；筛选、产物加工及史莱姆不因猪参数改变而重算。PC即时提交与旧共同窄屏规划草稿共用相同字段、范围、重置和存储，视图只显示应用提供的有效日及参考说明。

猪规划的原实施边界与执行证据见[规划与设备验收](../review/planning-atlas-controls-2026-10-28.md)；本页维护当前规则，当前交付状态见[项目状态](../status.md)。

## 当前分层与所有权

`data/animal_data.py` 负责证据读取、稳定来源、名称及同批 `animal-data`；Python `domain/animals/routes.py` 负责该领域独立的机器路线规则。前端 `model.js` 是动物价格、品质、产量、燃料、工作量及史莱姆公式的唯一规则实现；`presenter.js` 只把显式结果格式化为显示字段；`application.js` 组合内容投影、规则、状态、筛选、排序、缓存和详情查询。应用输入为明确数据、规范偏好及全局条件，不读取 DOM、文件、环境或 localStorage。

`state.js` 规范当前偏好及模型条件，`storage.js` 只处理注入式 I/O，`view.js` 组合唯一应用与 `GuidePageLifecycle`，维护真实控件、领域呈现草稿、行/列节点和临时详情。PC与旧共同窄屏消费相同应用和结果；独立手机按[手机合同](mobile-development.md)接入，不共享页面实例或端内状态。外壳统一维护职业、事件、煤价、干草价格和运气；动物偏好不保存这些条件副本。

## 当前数据与稳定身份

输入来自同批 `animal-data`，适用于原版、Mod两个基础环境；苏珊等事件通过现役全局条件进入实际适用计算，不据界面重构升级证据快照。动物使用 `Data/FarmAnimals` 原生稳定键，物品、步骤 machine/rule 和燃料均使用原生 ID；加工行采用模型公开 `productId` 的稳定复合身份。名称、翻译和 path 只用于显示、文本搜索及名称排序，不作为去重或关联身份。

| 数据字段 | 类型、单位、空值与来源 | 真实消费者 |
| --- | --- | --- |
| `animals[].id/contentPack` | 原生动物 ID、稳定内容 owner，非空 string、无单位；owner 为 V 或明确包 ID | 内容闭包、来源查询、动物/建筑和产物关联 |
| `products[].animalIds` | 原生动物 ID 有序去重 string[]，非空、不可 null；由正常/豪华产物字段直接登记 | `productOwners`、建筑筛选、内容闭包、显示名称取得；无旧 animals 名称数组恢复 |
| `products[].id`、对象/路线引用 | 原生物品与规则 ID，无单位、不可空 | 售价、产物定位、详情与各步加工关系 |
| `buy` | number|null，g/只；null 表示没有直接购价 | 获取展示；利润不摊购入动物、建筑和设备的初始投入 |
| 路线 `amount/fuels` | 每份主原料的产物个数，以及 `[物品ID,用量][]`；数值不由文字或 DOM 提取 | 规则模型的收益、燃料成本及投入呈现 |
| `steps[].input/count` | 份/单步批次，数值由真实规则产生 | 单步批量说明、详情、加工量 |
| `minutes/calendarDays/days/work` | 分别为游戏分钟、明确日历天、设备占用天及单位原料设备工作量；不能把四者互换 | 原始路线工作量和显式 `batchMinutes` 投影 |

`GuideAnimalContentModel.project(data,selected)` 接 null 或当前包 ID 数组，先校验 owner、animalIds 和路线关系，再产生内容闭包；完整选择也校验并保留原数据身份。完整原始数据负责当前状态目录，可见数据只限制实际计算和呈现，合法但暂隐藏的选择不被删除。

## 纯模型与表示记录

`AnimalModel.create(D)` 提供 sale/price/routeValue/eligible/best/qualities/forageQualities/produceChoices/animal/slime/productOwners/productId/productRows。所有支持环境和合法职业仍可查询；猪当前按用户明确的平均单季觅食天数折算周期产量，不再读取季节。参考天气中的冬季0只参与全年平均依据；用户输入0导致的零产量仍为有效数值，不裁剪入口或把它变成未知。售价先按各品质的现行游戏规则取整，再乘期望数量，不能把最终期望金额再取整。

| 模型输出 | 类型与业务单位 | null/不适用语义 |
| --- | --- | --- |
| `animal(a,s)` | 稳定 id/house；interval 为日历天/次，units 为个/只/当前周期，raw/net/feed 为 g/只/当前周期，daily 为 g/只/日，work 为设备天/只/当前周期，mature 为天，buy 为 g/只 | raw 已扣当前饲料成本，net 为择优后扣饲料；合法零产出为 0，不改成 null |
| `animal.products` | `{itemId:string,probability:number}[]`，概率 0–1，保留模型有序项，包括原始零概率项 | 无候选用空数组；不改成显示字符串 |
| `animal.choices` | `{id,itemId,quality,quantity,route}`[]，数量为当前周期期望个数，quality 为明确原生品质值 | `route:null` 表示直接出售；choice.id 按 itemId 和原生路线签名去重，不能按显示名合并 |
| `productRows(quality,house,s)` | id/itemId/quality/animalIds、`inputs:[{itemId,quantity,kind:product\|fuel}]`；raw/gross/net/gain 为 g/原料，work 为设备天/原料，`preferred:boolean` | `route:null` 是直卖；主原料和同 ID 燃料仍分别表达；并列最高加工增值保留多个 preferred=true |
| `product.batchMinutes` | number|null，game-minute/route-batch；逐步优先 calendarDays×1600，其次 minutes，否则 days×1600 后求和 | 直卖无加工耗时为 null，不能冒作 0 天加工规则 |
| `slime(s,days)` 的日均值 | balls 为球/日；slime/mineral 为份/日；raw/pressed/byproduct/**gain** 为 **g/日**；work 为设备天/日 | gain=pressed−raw，是日均压蛋增值；不是一次投入100史莱姆的增值 |
| `slime.periodTotals` | raw/pressed/combined 为明确 1–112 整数 days 的期间 g；combined 含压蛋与石化史莱姆副产物 | 期间值由模型显式计算，视图不从卡片文字或日均格式恢复 |
| `slime.eggValue/eggGain/eggs` | eggValue 为 g/蛋；**eggGain 为 g/100史莱姆** 的一次压蛋期望增值；eggs[].probability 为 0–1，price 为 g/蛋，gain 为 g/100史莱姆 | 单个蛋和概率加权期望使用同一100份投入比较，不能与日均 slime.gain 混用 |

`AnimalPresenter.create(D)` 公开 animal/products/slimeCards/slimeEggs，`equipmentDays/stepTime` 只归表示层。它不计算价格、数量、概率或工作量，不读 DOM 和存储。当前表示记录保留原始结构，显示文字放在独立 **display** 中：

- 饲养记录保留 `products` 概率数组与 `choices` 路线结构，新增 `display:{name,paths,products,obtain}`；`display.products` 是文字，不能覆盖原数组。
- 产物记录保留 `route:object|null`、`preferred:boolean`、inputs 和金额，新增 `display:{name,searchText,animals,path,equipment,batch,input,preferred}`；显示路线或“回款最高”不得覆盖原路线与布尔值。
- 史莱姆蛋保留 itemId/probability/price/gain，显示名为 `display.name`；单项身份 `slime-egg:<原生蛋ID>`，汇总 `slime-egg:expected` 带 summary=true，始终位于四种真实蛋之后。

## 当前纯应用出口

`AnimalApplication.create({input})` 接收 `GuideAnimalContentModel.resolve(data,context)` 的唯一有效输入；`input.facts` 保留完整 data 与明确 visibleData 内容闭包，应用不读取 DOM 或再次执行内容包投影。`query(kind,{preferences,conditions,entity=null})` 支持 farming/products/slime，返回 `{schemaVersion:1,kind,modelKey,queryKey,allRecords,records,slime,cards}`。`allRecords` 是当前模型条件下的完整适用结果，`records` 是局部来源/建筑/搜索/排序及合法目标过滤后的有序结果。products 的可选 entity 使用 `{kind:'product',id:<原生物品ID>}`，不从名称定位。

`key(kind,request)` 返回明确依赖签名；`planning({preferences,conditions})` 提供当前模型条件和逐品质松露概率；`lookup(kind,id,request)` 用稳定结果 ID 查询 allRecords，当前品质、建筑或设备已使记录不适用时返回 null；`dispose()` 释放应用缓存，之后不再查询。公开 `order(kind,records,allRecords,sort)` 用语义 getter 原值排序，null 两个方向均末尾、同值按完整记录原序稳定收口，史莱姆汇总固定末位。

缓存按 farming/products/slime 分开：modelKey 只含其真实数值依赖，queryKey 另含来源、搜索、建筑、排序和目标。无关视图、全局 revision 本身或仅列顺序/可见性变化不重算数值；同条件重复 query 复用 result。状态与规则输入都显式传入；view 只据应用 key 标记可见视图失效、关联稳定行并呈现，不另做业务筛选、推荐或排序。

## 当前状态与存储

唯一当前键为 **`stardew-guide-animals-v10:<vanilla|modded>`**，偏好 [schemaVersion:10](../../web/pc/features/animals/state.js "docs-fact:js-const:schemaVersion")，结构 `{planning,filters,devices,sorts,columns,visibleColumns,atlas}`。原版独立，Mod/Susan 共用 modded；不读取任何旧版本数据，不迁移旧字段/别名。

| 字段 | 类型、范围与默认 |
| --- | --- |
| `planning` | days 1–112整数默认28；friendship 0–1000默认1000；hayDays 为0至当前days整数，默认不超过28；pigForageDaysPerSeason 为0至D.pigPlanning.seasonDays的有限小数，默认取D.pigPlanning.defaultForageDaysPerSeason；truffles 为非负有限小数，默认取D.pigPlanning.defaultTrufflesPerForageDay；foragingLevel 0–30整数默认10；slimes 0–20整数默认20；water 0–4整数默认4；slimeDays 1–112整数默认28；quality 为 expected/0/1/2/4，默认expected；无season或pigDays字段 |
| `filters` | house 为 all/Coop/Barn，默认all；animalSearch/productSearch/slimeSearch 默认空；productQuality 为0/1/2/4，默认0；farmingSources/productsSources/slimeSources 为完整合法owner ID多选，默认全选、空选零匹配 |
| `devices` | 完整原始路线设备ID→boolean，新设备默认true；实际计算与可见设备取交集，合法false和暂隐藏选择保留 |
| `sorts` | farming/products/slime 各为 `[稳定列ID,1\|-1]`；默认 daily降序、gain降序、probability降序 |
| `columns` | 三表完整列 ID 顺序；name 固定首位，未知列退出、新列按默认补入，非法结构回当前默认 |
| `visibleColumns` | farming/products/slime 各为列 ID 数组；默认取领域columnDefaults/defaultVisible，产物表work/input/preferred默认隐藏，name 固定保留；只影响呈现，不能裁剪查询、模型或可访问详情 |
| `atlas` | 加工图鉴的来源、类型、品质、设备、排序、列及contextId/contextKind范围状态；由完整领域目录和共享Atlas规范，具体默认范围见[加工图鉴契约](processing-atlases.md)，不复制养殖规划或原产物加工偏好 |

`AnimalState.normalize/defaults/patch/updateDevices/resetFilters/resetPlanning/modelConditions` 都是纯接口，不读取控件属性定义业务范围。建筑 house 是饲养/产物共用条件；产物只要任一当前可见 owner 属于所选建筑就保留对应全部适用路线，显示动物名再由这些原生 ID 正向取得。旧 positive/pigQuality 等筛选已退出。

`storage.js` 显式注入 getItem/setItem、完整数据和状态接口。读取 I/O 抛错保留最近规范会话；首次没有已知值才用默认。写入失败后激活继续用未保存会话，成功保存才允许重新实际读取；缺失、坏 JSON、非法版本只在成功读取路径重置默认。isReadFailed/isUnsaved 分别展示与清除，返回值及传入值都不污染内部内存。

松露品质保持游戏 1.6.15 build24356 的 game.farm-animal/game.game-location 证据：植物学家固定铱星，其余按 float32(等级/30) 金星、失败后 float32(等级/15) 银星，剩余普通；采集等级30时金星饱和，收集者额外拾取独立作用，运气不改变品质概率，金色动物饼干排除猪。所有职业下仍可维护合法等级，当前无影响不意味着裁掉功能。

## 生命周期、旧共同窄屏草稿与详情

`view.js` 直接复用 `GuidePageLifecycle.create`，不恢复已删除 animals/lifecycle.js。共同生命周期只有一次初始化/条件订阅和一个规范状态；revision/isCurrent 使过期绘制失效。公开 `GuidePage` 为 `init/activate/updateConditions/deactivate/dispose/isActive/isDisposed/current/registerCleanup/storageKey`，另有领域 `query(kind)`、`lookup(kind,id)` 和 `change(patch)`；不将共享内部 updatePreferences 错写为另一份领域公共业务状态。

合法视图为 farming/products/slime/info，activate 拒绝隐藏 frame 或已释放页。外壳验证当前 ready 后显示并顺序发 conditions、route，子页消费上下文后单一激活；外壳隐藏前停用、淘汰前释放。当前导航消息只有 protocolVersion:1，全局条件使用独立 schemaVersion/revision，不能混用。非当前 ready、迟到路由和旧条件不复活隐藏页。同条件重复激活幂等；停用期间不画表、不保存新操作；BFCache pagehide停用/pageshow恢复，普通离开释放。

旧共同窄屏配置使用 `GuideMobilePresentation.create`，移动同一真实控件组，不复制隐藏 PC 控件。领域 view 持有 query、planning、slime-filters、slime-planning 四组呈现草稿；begin 复制该组字段，控件操作暂存在草稿，apply 检查真实输入有效性并通过共同 change/State.patch 提交该组字段，cancel 删除草稿并同步已应用值。PC 控件即时提交，其他组状态不因面板操作被整份覆盖；草稿不保存为用户偏好。render 后 refresh，切换实际视图或停用调用 deactivate，释放调用 dispose。

详情保存 `{kind,id}` 临时引用，每次呈现通过 application.lookup 取得当前记录，按语义列和原 products/choices/route.steps 构建详情；记录不适用时有明确说明。关闭/停用恢复合法触发点焦点，弹框、备注、临时行选中及产品定位不进入偏好。释放取消全局订阅、事件、设备选择、移动呈现、列适配、尺寸观察及应用/视图缓存；外部保留旧节点和迟到事件不能绘制、保存或重新激活。

## 语义列、原值与触摸操作

`AnimalState.tableColumns` 是三表字段定义，提供 `id/label/kind/unit/width/defaultOrder/fixed/getValue/format`。getter 对结构化数值直接取原值，对显示字段明确读取 record.display，不从中文标题、表格列位置或格式化路径恢复计算。金额和数量先按原值排序后格式化。

饲养表 interval 为日/次，units 为个/只/周期，raw/net/feed 为g/只/周期，daily 为g/只/日，work 为设备天/只/周期，buy 为g/只。产物表 raw/net/gain 为g/原料，work 为设备天/原料，batch 的排序值是明确 batchMinutes；史莱姆表 probability 为0–1，price 为g/蛋，gain 为g/100史莱姆，不能与日均卡片 gain 混同。

`initSemanticTableColumns` 接完整顺序及可见列 getter/提交动作；PC与旧共同窄屏仅通过共同表格设置写同一 columns/visibleColumns，拖动和Alt移列已退出。固定name不能隐藏或移走；表内完整横向滚动不减少字段和详情能力。列显隐、上下移和内部恢复默认即时提交；外点/Escape/离页关闭，停用 close、释放 dispose，行/表头按稳定ID复用。纯列操作不重建数值结果或丢失当前焦点。

Python动物路线引擎保持四步遍历、完整状态防环及连续木桶去重；适配器只补名称、path和contentPacks。原生animalIds和choice.id完成关联与去重，同译名不合并。模型独立例子为：28天鸡蛋50g/个、每日饲料50g时直卖净值为0g；190g蛋黄酱路线净值为3920g、日均140g，例子不取代完整产物检查。

原阶段决策与历史功能／性能数字见[历史架构计划](../plans/architecture-remediation-2026-10-12.md)。当前PC检查范围由[检查指南](../development/testing.md)维护；独立手机范围见[手机合同](mobile-development.md)，不将旧共同窄屏专项套到新手机或继续增加其验收。

## 成品售价展示

产物加工以gross语义列展示“成品售价 g/原料”：原生最终产物经过当前品质和职业售价规则后乘路线累计产量，按1份主原料折算；多产出为全部最终成品合计，直卖行gross等于raw。gross为非null有限数字，单位g/input。内部net=gross−全部辅料，gain=net−raw；gain与养殖收入仍扣真实成本。主表、排序与详情消费同一gross，推荐按加工增值与直卖0基准比较。products默认列使用gross表达成品售价；金额含义与上述偏好版本分别维护，不读取旧设置。


公共物品同口味的合法品质合并对照，动物提供者保留完整候选及实际获取事实；不以普通品质售价冒充其他品质。口味选择、精确引用、首次默认与无匹配处理统一遵守[公共详情](entity-details.md)，不在动物合同维护另一套变体选择规则。
