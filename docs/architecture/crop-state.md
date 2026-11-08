# 作物状态、生命周期与语义列

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

本页分别维护作物页面模型、catalogue、views及用户偏好的当前合同；各自版本由实际生产者和消费者校验。原生描述见[轻量实体合同](entity-descriptor.md)，局部种植条件见[详情试算](conditional-detail-controls.md)。下文维护当前职责，不把原批次验收状态作为现役结构。

## 当前分层与所有权

Python 数据适配与领域规则提供同批 canonical facts，`render/crop_inputs.py` 负责页面模型投影，模板只组装明确记录和宿主。前端 `season-calendar.js`、`planting-model.js`、`processing-costs.js` 计算单项规则；`application.js` 归口全部作物视图的查询、投影、排序及依赖缓存。`planting-state.js` 只规范当前偏好，`storage.js` 只执行注入式 I/O，`runtime.js` 组合唯一规范状态、全局条件订阅、应用实例和生命周期；`controls.js`、`transition.js` 只绑定真实控件与呈现结果。

PC 与旧共同窄屏呈现消费同一个 `CropApplication`，独立手机是否接入作物由手机合同另行维护。职业、事件及煤价属于外壳全局条件，不复制到作物偏好。中文名称、`kind`、路线文字、格式化金额、DOM 属性和物理列位置均不能反推业务身份或计算输入。DOM 中的种苗/实体 ID 只用于把应用输出关联到实际视图节点。

## 当前数据与偏好

### 页面模型与最小事实

`crop-page-model.json` 的当前版本为 [schemaVersion:5](../../pipeline/src/stardew_guide/render/crop_inputs.py "docs-fact:python-key:schemaVersion")，由 `render/crop_inputs.prepare(data,crops,unlocks,methods,acquisitions,content,*,views)` 在渲染前生成。字段为 `unlocks`、`methods`、`acquisitions`、`content`、`views`、`transition`、`visiblePlants`；该对象是构建中页面模型，不是用户设置。独立页和嵌入页均提供一份 `planting-method-data`、`planting-unlock-data`、`plant-acquisition-data` 和 `crop-view-data`；嵌入页另有换季与内容投影输入。不能从已渲染表格重新提取这些事实。

`planting-catalogue-data` 采用 **schemaVersion:5**。`profile` 为 `vanilla|modded`；`sources/kinds/produceTypes` 为 `{id:string,label:string}[]`，`plants` 为完整场景的 `{id,nativeSeedId,harvestRuleId,label,pack,kindId,produceTypeIds,produceTypesByItem}`。种苗 `id` 是原生 ID，提前收获变体使用现役稳定复合 ID；`kindId` 必填且只取 `crop|fruit-tree|bush`。`produceTypesByItem[itemId]` 保存实际每个产物的 `category:<原生整数>` 及适用的 `tag:herb_item`；`produceTypeIds` 是所有真实产物按序去重的并集。以上身份和分类无业务单位、不可为 null；名称只用于显示、文本搜索与名称排序。目录中的 `devices/fertilizers` 声明当前合法选项；devices为{id,label,chain,machines}，单步为原生机器ID，多步为chain:按顺序以|连接的机器ID，raw为空机器数组的显式直卖规则。methods状态目录已退出，`machines`仍是比较视图支持的单步设备。完整目录不随局部内容投影裁减。

新增 `crop-view-data` 对应 `views`，当前 **schemaVersion:5**，精确包含 `plants/memberships/honey/aging` 四张映射。plants新增seedItem，其id为原生qualified种苗ID，name／description为已声明本地化源的真实显示资料，contentPack为稳定归属ID，均为无单位字符串；没有种苗事实时不伪造对象。methods.fertilizers的三个生长肥料采用同形item，none.item为null。获取记录新增methodIds数组与coverage状态，仅投影已证方法；混合种子能长出作物不视为取得其独立种子。它只补真实共同消费者需要、此前仅在模板中绑定的事实，不复制 PC 全表或全量职业派生结果。

| 字段 | 类型、单位、空值与来源 | 消费者 |
| --- | --- | --- |
| `plants[plantingId]` | `{nativeSeedId:string,harvestRuleId:normal|early-harvest,seedItem:ItemMetadata,itemId:string,kindLabel:string,yield:number,dates:number[]}`；主产物原生 ID、显示分类、份/次收获、月内生产日 1–28；日期无适用项用空数组；产量非负有限数，不能用 null 代替 0。来源为同批明确植物结果 | 所有普通植物记录及生产说明 |
| `memberships[role]` | 稳定种苗 ID 数组，或按 `spring/summer/fall/winter/all` 分组的数组；陈酿为路线 ID 数组。顺序来自生产者的实际视图成员；空数组表示该视图无记录 | 种植、比较、木本、全年、花蜜、陈酿入口的成员、原始顺序和最终稳定排序；换季成员使用独立transition事实 |
| `honey[plantingId]` | `honeyName:string` 为按原生花卉产物 ID 与游戏花蜜命名模板解析的成品中文名，无单位、非空、不可 null，只作显示／文本搜索／名称排序；`base:number` 为花卉基础价 g/个；`values[mode].sale:number` 为蜂蜜 g/批，`extra:string` 为显示说明；四职业事实与仅有变化的 `bear:` 覆盖；`extraOutputs:[{ruleId,itemId,probability}]` 保留规则/产物 ID 与 0–1 概率；`extraPacks:string[]` 为副产物来源要求。没有额外产物用空数组与明确说明 | 蜂蜜售价、g/蜂房/日及副产物展示；日均为蜂蜜售价÷4，不把副产物期望混入此列 |
| `aging[routeId]` | `plantingId/itemId`、显示 `name/path`、`rawCount:number` 份/批、`days:number` 天、`values[mode].{gross,perRaw,extraPerCaskDay}` 分别为 g/批、g/原料、g/酒桶/日；另有 `contentPacks`、`coalUnits` 个煤/原料、`coalReferencePrice` g/煤。来源为同批真实陈酿路线和职业规则；熊知识仅保留变化项 | 陈酿应用投影、煤价调整、来源覆盖和排序 |

陈酿 `routeId:string` 使用 `domain/shared/recipe_identity.py` 的 canonical 元组：种苗、原料及各步 machine/rule/output/quality/input/count。它不含中文路径或位置；同种苗不同路线仍独立。页面 `data-entity-id` 仅保存该显式引用。陈酿保留其明确来源覆盖，不因来源植物在普通可种表被禁用就裁掉真实加工信息。

### 规范方法载荷与单项评价

`report.py` 通过 `planting_methods.build(data,*,profession,bear,times)` 得到 `(methods,facts)`，内存 facts 供肥料及所选设备适配使用，不进入静态 JSON。`farming_professions` 维护四职业和熊知识变体。页面模型剔除顶层 `plants/selectionPlans/selectionRoutes` 及所有职业变体中的派生 `plants`；只保留职业 canonical `selectionPlans/selectionRoutes`、熊知识稀疏覆盖、方法/设备目录、`machineNames`、`plantingMetadata`、`growth/agriculturistGrowth` 与肥料。Python 完整规则返回值不因此裁剪。

`CropPlantingModel.professionMethods(data,{farmingMode,bearKnowledge,susan})` 选择当前规范计划/路线；`evaluateSelected(methods,seed,selectedMethods,{coalPrice})`以明确方式ID Set计算全部作物、果树与灌木、温室／姜岛的所选最优，三视图共用当前规范偏好的顶层devices；路线通过selectionId关联。raw只在明确选中时参与，空选或任一真实产物没有候选返回null。推荐方式与对应收益由同一个评价值产生；木本保持成熟产季口径，全年保持稳定经营口径。单步选择不暗中启用未选链。未知身份/方法拒绝；指定方法缺任一实际产物路线时返回 null；直接出售与加工同价保留直卖。`CropProcessingCosts.harvest` 输出 `perHarvest`（g/次收获）、`selections:[{itemId,amount,routeId,machines,perItem}]`（份/次收获、g/份；直卖 `routeId:null`）、`workPerHarvest`（设备天及批次）、`batchDays`（单次加工天）及只用于展示的 path/time。`seasonal`、`summary`、`growthCalendar` 与 `stableGrowthResult` 保留单季事实或长期经营职责。室外经营改由 `seasonalCalendar(growth,seasons,{season,startDay,mode})` 和 `seasonalResult(value,calendar)` 明确计算，未知金额与真实 0 分开，旧plantingWindow入口退出。

`CropApplication.create({input,embedded})` 建立页面内纯应用；所有输入均显式传入，不读 DOM、文件、环境或 localStorage。`query({role,season,preferences,conditions})` 支持 `seasonal/comparison/woody/year-round/honey/aging/transition`，返回 `{role,season,rows,definitions,sort,empty,status}`。每行有稳定 `id/plantingId`、适用的 `itemId/routeId`、`originalOrder`、明确数值、`display` 与必要的结构化利润/获取记录；不适用的方法和未知报价保持 null 及明确 `applicability`，不以显示“—”参与计算。经营季节全选对同一种植方案去重，利润／收获／工时为各适生季平均；木本成熟回款不扣首次种苗，全年日均采用稳定经营口径。

查询条件组内 OR、组间 AND；对象季节只筛适用对象。`sortRows(rows,definitions,sort)` 用语义 getter 的原值排序，null 在两个方向均末尾，同值以 `originalOrder` 稳定收口；季节收益仍按实际净收益及原顺序稳定排序，已退役的rank显示序号不恢复。职业/熊知识/煤价变化清方法缓存；设备变化只清当前Symbol标识的所选最优缓存；室外日历缓存依赖农学家、肥料、种植模式、所选日期及明确经营季节，键含原生种苗ID和season；稳定日历只依赖农学家，不与室外缓存共用。缓存归应用内存，`dispose()` 清空。`controls.js` 不再持有另一套业务查询或方法缓存；旧 `farming-bindings`、content `fields` 派生投影及 `data-farming-values` 数值绑定已退出生效链。

### 两种室外种植模式与现金归属

纯 `domain/crops/season_calendar.evaluate(growth,seasons,*,season,start_day,mode)` 与 `CropSeasonCalendar.evaluate(growth,seasons,{season,startDay,mode})` 消费同源成熟事实。growth精确使用 `days:int>0`、`regrow:int`（非正表示单收）、`seedCost:number>=0|null`；seasons为非空、无重复原生季节ID数组，season为明确单季或all，startDay为1–28整数。mode为必填稳定ID `new-each-season|continuous-regrowth`。成本单位g/粒；null仅表示存在购买路径而报价未知。不读取DOM、环境、文件、显示名称或存档。

每季新种在每个适生季的startDay播种，首次成熟日为startDay＋调整后的生长天；复收按原生间隔，单收仅在下一批能于当季28日前成熟时补种。初种即使不能成熟仍计一粒。跨季连续种植的连续区间首季正常新种；后续相邻适生且regrow>0的季按已成熟植株估算，harvests=floor(activeDays/regrow)，seeds=0，不额外加起始日可收一次。不追踪前季是否成熟或末次收获日，晚种未成熟也不改变后季成熟估算，这一假设必须可见。非复收作物每季新种；不适生季打断，冬→春相邻，四季作物以春季作为有限首年起点。肥料和农业学家只影响新种初熟，温室长期模型保持。

单季两模式均采用所选startDay，activeDays=29－startDay，包含当天。全部每季新种对每个适生季采用所选日期；全部跨季连续对每段首季采用所选日期，后续成熟复收季固定从1日计算28天，非复收仍各季新种。控件分别标识“播种日／每季播种日／计算起始日／首季播种日”，常驻一句当前口径，避免用户从较高利润猜测已种前提。

返回 `days/regrow/seedCost/mode/season/startDay/seasonCount` 及 `harvests/seeds/activeDays`，另有 `totals`、`bySeason`。每季条目精确六字段：harvests/seeds为非负整数次，activeDays为1–28经营天，calculation为new或regrowth，startDay为本季有效起日，runStart为新种当季或成熟复收连续区间首季的原生ID。bySeason仅包含当前查询窗口，单季一项，all为全部适生季；totals只汇总这些条目。单季顶层为本季值，all顶层除以适生季数，允许分数。旧runs与绝对plantingDays/harvestDays退出，不能把估算写成真实跨季日程。除seedCost外字段非null；合法查询季不适生返回null，未知季节或非法输入失败。

领域 `seasonalResult` 用明确每次收获净回款结算，返回net/daily、相同seasonPlan、seasonTotals、分季金额bySeason及加工量；all金额和work均为季均值，daily为总净利÷总实际经营天。只有seeds>0且种价未知的季净利为null；后续无播种季仍可计算，all只要有未知实际投入便保持null。回款包括该季收获物后续加工最终价值，不要求加工在季末完成。视图可以说明连续范围和平均分母，不能根据说明重建日程。

Python静态季节表显式采用连续模式与首季1日，完整results的单季基础事实继续服务价格、方法参考和长期消费者；不把跨季均值写回整数基础harvests。收获列显示“收获次数/季”，all下可为小数。来源、设备和查询筛选不会改变日历；经营季节改变明确场景，温室／蜂蜜／陈酿的对象适应季仍只筛行。零收获统一说明“本期无收获”，不能把成熟复收窗口不足误称无法成熟。偏好使用下方唯一当前版本，旧键不读、不迁移。

### 当前用户状态

唯一当前键为 **`stardew-guide-crops-v10:<vanilla|modded>`**，偏好 [schemaVersion:10](../../web/pc/features/crops/planting-state.js "docs-fact:js-const:schemaVersion")。Mod和Susan共用modded，原版独立；不读旧键、不迁移或恢复旧列字段。

| 字段 | 类型、单位与默认 |
| --- | --- |
| `planning.startDay/fertilizer` | 1–28 整数季内日期，默认 1；肥料稳定 ID，默认 `none` |
| `planning.plantingMode` | 稳定规则ID，`new-each-season|continuous-regrowth`，默认 `continuous-regrowth`；无单位、不可null；来源为明确规划规则，适用于室外收益总览和加工对比 |
| `groups` | crops、machines、woody、year-round、honey、aging 六组；各有 `sources/kinds/produceTypes:string[]`、`search:string`、`sort:{key,direction}\|null`；无收益方式method字段，种植统一按已选方式择优 |
| 多选与搜索 | 目录稳定 ID，默认完整目录、空数组零匹配；搜索默认空，只有文字搜索可以读取显示字段。`seeds` 种苗筛选已删除 |
| `sort` | 合法稳定列 ID；方向 `ascending\|descending`，默认由角色列定义给出；无默认排序的角色允许 null |
| `devices` | 全部作物、果树与灌木、温室／姜岛共用的完整加工方式 ID→boolean，包含raw及明确单步/多步方式；新方式默认 true，当前合法 false 及暂不可见选择保留，计算才与实际可见方式取交集；任一这三处规划参数恢复默认会恢复共同设备全选；筛选重置保留设备，加工选择页的设备状态仍独立 |
| `panel` | `all\|machines\|transition`，默认 all，经营季节共用 |
| `transition` | 独立三组多选、搜索和排序，默认全选、空搜索、成本升序 |
| `objectSeasons` | year-round、honey、aging 各自 `all\|spring\|summer\|fall\|winter`，默认 all，不改变全年口径 |
| `columns` | 七类角色的完整列 ID 顺序；固定 name 在首位，局部隐藏的合法设备列仍保留 |
| `visibleColumns` | 同七类角色的列 ID 数组；默认取领域静态defaultVisible，name 始终保留；只改变呈现，不改变应用查询、排序值、数值和完整列序 |

`normalize/defaults/patch` 返回规范新对象；未知 ID 删除，新列按当前定义补齐，非法列序采用明确默认。当前键缺失、坏 JSON、错误版本回默认；I/O 读取失败保留最近规范内存，写入失败保留当前会话且不让磁盘旧值覆盖。读取失败和未保存分别提示，只有各自实际恢复才解除。

## 视图与生命周期

`CropPage` 与 `GuidePage` 指向同一运行时。公开生命周期为 `init/activate/updateConditions/deactivate/dispose/isActive/isDisposed/current/storageKey/registerCleanup`；领域操作为 `commit/query/detail/preferences/conditions`、`objectSeason/setObjectSeason`、`columns/visibleColumns/setTableSettings`；参与者通过 `register({restore,render,deactivate,dispose})`、`bind/watch` 登记。

运行时复用 `GuidePageLifecycle`，只有一次初始化和全局订阅。外壳验证 ready 后显示当前 frame，按 conditions、route 顺序发送，子页显示目标区域后激活；外壳隐藏前停用、淘汰前释放。隐藏 frame 拒绝迟到激活；停用只更新内存，不能绘制或提交偏好；缓存重入读取当前合法状态和最新条件；同值激活幂等。BFCache pagehide 停用、pageshow 恢复，其他 pagehide 释放。释放清应用缓存、订阅、事件、观察者、设备/查询选择器、列适配与尺寸资源。

静态表先登记描述符，首次可见才建立查询控件和记录绑定；动态 `mountSeasonTransition(host,season)->{table}` 只接受当前未释放、同季节的明确空宿主，首次打开后复用。表和搜索宿主由 `render/crop_layout.py` 与模板明确声明，桌面不反向拆解 HTML 建业务模型。运行时之后装载详情视图，再装嵌入页 transition/panels 与主 controls；独立页保留完整直接表格。

旧共同窄屏使用 `GuideMobilePresentation.create` 移入同一真实配置组，不复制隐藏 PC 控件。PC 控件即时提交；旧共同窄屏 `begin` 建呈现草稿，`apply` 经共同 `commit` 提交组/规划/设备补丁，`cancel` 恢复已应用值；作物/换季草稿记录基础 revision，发生外部修订时拒绝应用并提示重新打开。草稿不属于持久化状态。render 后 refresh，停用/释放分别调用面板对应生命周期；备注、详情和设备选择同时关闭。

`CropColumns.definitions(role,{devices})` 是语义列定义：id/label/kind/unit/fixed/defaultOrder/defaultVisible/getValue/format。`initCropTableColumns` 把完整顺序及可见 ID 的 getter/提交动作交给 `initSemanticTableColumns`；PC与旧共同窄屏仅通过表格设置写同一规范列序，拖动及Alt移列路径完整退出。共享层仅按显式 `data-column-id` 操作 DOM；共同小表格设置的列显隐／上移下移／内部默认恢复即时提交，外点／Escape／离页关闭，不设列草稿应用／取消。停用调用列控制器 `close()`，释放 `dispose()`。结构缓存只记行对象与列序，单元格正文变化不触发业务重算。

## 当前列范围与默认值

现役表格角色由上述规范状态及CropColumns定义；真实growth/regrow、灌木dates及其他游戏规则由当前页面模型与views提供结构化原值。领域静态目录只保存原生列ID的order/hidden；shared的纯applyDefaults(definitions,{order,hidden})与defaultVisible(definitions)使定义显式提供defaultOrder/defaultVisible，State缺值与表格内恢复默认消费同一合同。defaultOrder为整数、无单位且非null，defaultVisible为布尔值、无单位且非null；适用于两基础环境和有效事件条件。物理定义数组顺序不决定用户列序；固定列始终可见，新列按明确默认加入，当前版本合法选择保存恢复，不读取历史采集文件或旧键。

陈酿使用明确routeId；木本同价来源按shopId+ruleId去重，来源适配使用sourceAsset/sourceModPath，不解析译文。原生499的规划种苗现金成本为0g，参考成本及真实获取来源独立保留，不计水果机会成本。普通对象、茶苗材料、制作配方及真实多产物按实际消费者保留；已无消费者的旧野生种子组合不恢复。

默认列采集、身份治理及首次性能优化的原决定与执行数字见[历史架构计划](../plans/architecture-remediation-2026-10-12.md)。当前PC验收范围见[检查指南](../development/testing.md)，独立手机按[手机合同](mobile-development.md)建设；旧共同窄屏仅说明保留代码的历史职责，不新增其验收要求。

## 数值与设备耗时呈现

数值仍以结构化字段和显式unit参与计算与排序，shared/semantic-columns.formatNumber只负责显示：g或g/*整数，其他数量／天数最多1位，不补.0。formatDeviceDays接已经折算的天数，0<天<0.1显示<0.1天；分钟由领域表示消费者显式除1600，原生天数不再换算。Pythonrender/tables同合同，Decimal HALF_UP与前端一致。季节比较的括号耗时、selected路线time、详情均来自原生步骤，不解析已有中文时间文字。纯processing_work.batch_days替代无消费者batch_hours，保留未取整原始等待及工作量，经营净收益公式不变。

种植设备呈现使用只读methodCatalogue2的selectionDevices/fertilizers；目录记录包含明确chain与冻结machines数组，名称仅显示。全选包含raw和全部方式，仅单步/仅多步均排除raw；动作只改当前可见scope，合法但暂不可见的选择保留。现役PC即时编辑与旧共同窄屏应用/取消草稿共用上述规范状态，不迁移旧配置。固定methods.options仍有真实消费者，显式machines参与内容投影，退出id字符串反解。


## 名称详情

收获物、果实、花源与陈酿原料名称统一按显式原生产物ID打开公共物品资料，普通原料明确quality0/preserve:null；花蜜按(O)340、quality0和真实qualified花源ID保留复合身份。不从名称或首个产出猜测身份，多产物记录使用现役views.plants.itemId明确主产物映射。陈酿“路线”动作继续打开明确aging场景；原名称专用的植物/花蜜本地UI随消费者退出，不新增替代的“植物资料”按钮。`CropApplication.detail(reference,{conditions,preview})` 与公开 `CropPage.detail(reference)` 共用完整有效事实，不接收表格/规划偏好；引用为 `{kind:plant|honey|aging,plantingId:string,routeId?:string|null}`，aging必须提供匹配种苗的现役路线ID。未知、未选内容或错误关联返回unavailable；禁用普通可种行不裁掉已收录陈酿资料，释放后拒绝查询。

ready返回reference、plant、outputs、maturity、acquisitionEntry、honey、aging和conditions。plant的id/itemId为种苗/主产物原生ID，seasonIds为季节，baseGrowth/regrow为天，dates为月内日期，yield为份/次，seedCost/referenceCost为g/种苗（未知null）。outputs逐项保留所有规范产物的itemId/name/amount/price，数量为份/次、价格明确为当前普通品质g/份。maturity为当前preview的{fertilizerId,fertilizerName,agriculturist,days,regrow}或不适用时null，天数由原生生长模型按当前组合计算；详情在原种植章节的section.controls提供完整合法肥料与农业学家开关，原位唯一“成熟（天）”随当前组合更新；不新增maturity章节、试算框或基础／当前成熟的重复说明。多来源共用控件按section ID加control ID恢复焦点；不适用的固定时间不添加无效控件。不一次铺开互斥组合，也不读取规划偏好；已选设备最优回款不再属于植物资料。honey与aging保留其原有花源和路线、金额/数量/时间单位，场景不适用时为null；不恢复逐项作物配方列表。页面事实与偏好使用上方各自当前合同；局部preview的单位、默认、历史与关闭规则见[当前效果合同](conditional-detail-controls.md)。

`itemFacet(reference,conditions,preview)` 按qualified物品ID关联全部已收录种苗，复用独立植物详情；蜂蜜340按真实花源提供全部复合变体。它不读偏好、不激活页面，运行时以 `GuideItemFacet.query` 公开。种植来源标记`acquisitionStatus:known`，基础种植/生长事实和真实获取保留。同一物品同时命中seed与harvest时，application按现役planting ID只呈现一次，并保留原crop-seed-plant章节身份；nativeSeedId／harvestRuleId继续决定明确来源与规则，不能从后缀、名称或相同数据推定同一植物。合并章节保留两角色完整事实并集及所有outputs／数量／普通售价、参考成本、成熟／复收、控件与去重说明；自身种苗fact不再生成自链接，当前物品产物名称为普通文本，其它产物仍可点击。获取摘要已在本节保留时，不再另出crop-seed-acquisition。不同种苗及normal／early规则继续独立；原始数据、计算、schema和偏好不变，执行见[原去重记录](../review/plant-detail-dedup-and-catalogue-readiness-2026-11-06.md)。公共物品不生成跨路线加工/生产关系表，主规划与明确陈酿场景继续拥有计算。物品名称和植物内收获物使用同一物品视图，关闭子物品后按原生身份恢复父资料滚动和当前按钮；停用/换实体/释放拒绝迟到返回。完整所有者、变体、provider与单modal合同见[实体详情](entity-details.md)。


公共物品同口味的合法品质合并对照，不以普通品质售价冒充其他品质；种植基础事实按自身明确规则保留。口味选择、精确引用、首次默认与无匹配处理统一遵守[公共详情](entity-details.md)，不在作物合同维护另一套变体选择规则。

## 生长事实与当前详情

普通作物的 growth／agriculturistGrowth 完整覆盖全部当前有效肥料；原生 paddy 作物还必须完整覆盖 paddyGrowth／paddyAgriculturistGrowth。成熟天数与复收字段严格有效，缺行／缺肥料直接失败，不能回退基础成熟并隐藏控件。木本不适用作物生长表仍合法。全部结果由现役 Python 规则生成，前端只选择明确场景，不另写生长公式。

views、catalogue 与 methods.plantingMetadata 中同一 planting ID 的 nativeSeedId／harvestRuleId 必须一致；seedItem.id 必须等于该原生种苗的 qualified ID，normal／early-harvest 不能按标签去重。详情 preview.paddyWatered 默认 false，只有已证稻类显示，其与生长肥料及农业学家同属局部试算，不持久化、不改全局。公共详情仅呈现当前组合成熟值，完整字段见[条件合同](conditional-detail-controls.md)。
