# 料理模块历史方案与验收

> 类型：历史方案与执行记录；适用：当时 PC 与共同窄屏料理模块；状态：原批已完成，停止维护现役合同。

保留用途：料理从初次交付到目标加权、页面收敛的决策依据，以及第 9、10 节的原预算、首败、分次验收和清理限制。当前开发从[料理领域合同](../architecture/domains/cooking.md)与[实体详情](../architecture/entity-details.md)进入，当前状态见[项目状态](../status.md)。

第 1 至 8 节保留原方案快照，版本、字段和“当前”只指原更新时点；不作为现役接口规范，不继续追加新批进度。后续已替代的结构不恢复兼容。

## 原方案公共出口（2026-11-06 快照）

料理/原料名称使用统一物品视图，旧本地item详情及其独占配方视图helper退出；组合与获取途径专题仍由料理拥有。application.itemFacet(reference,conditions)以ID查询食用/恢复/售价、全部变体、配方学习/材料候选、获取和制作用途，不接受表格偏好；全部显式变体属性同时匹配，未收录变体保留本体/候选且选中为空。runtime公开只读GuideItemFacet.query，隐藏ready查询不激活/绘制/写偏好。跨领域只组合公开事实，不复制料理公式。见[实体详情](../architecture/entity-details.md)及[本批计划](entity-details-2026-10-31.md)。

原方案更新日期：2026 年 11 月 6 日。当时的料理功能合同，页面事实为 schema12，公共详情为 facet8，偏好为 schema8／唯一 cooking-v8 键。搭配持续时间与场景预设维护见[当前专项](cooking-duration-presets-2026-10-31.md)。2026-10-18直接原料展示、商店来源辨别及目标弹层重置的实施、验收、交付与清理分别记录在[当时计划](cooking-detail-source-reset-2026-10-18.md)，未执行项不写通过。前一批[原料搜索与共同控件](ingredient-search-and-table-controls-2026-10-18.md)的 schema4、正式产物和验收数字保留其历史身份；更早 schema2／schema3 也不构成当前 reader 或用户设置的兼容路径。

料理首次 B48 交付、其后四模块手机接入和上一轮[料理查询调整](cooking-query-refinement-2026-10-18.md)均已完成，历史验收数字保持原批次身份，分别见[架构计划 B48](architecture-remediation-2026-10-12.md#b48-料理与筛选维护)、[手机接入计划](mobile-integration.md)和各批记录。上一轮[权重与应用计算](cooking-weighted-ranking-2026-10-18.md)已交付；本次保留全部目标正值匹配和整数权重排序，删除“制作与获取”独立页，突出原料与目标必选入口，并把目标配置改为紧凑单列弹层及只读权重±步进。优先属性、主属性排序／差值、查询／取消查询按钮保持退出。此前手动搭配、补给与品质筛选不恢复。

上位约定：[架构说明](../architecture/README.md)、[迁移映射](../architecture/migration.md)、[架构修复计划](architecture-remediation-2026-10-12.md)、[全局条件](../architecture/global-conditions.md)、[手机接入架构](../architecture/mobile-integration.md)。

## 1. 功能范围与共同原则

料理与作物、鱼类、动物保持相同领域入口和外壳层级，包含料理图鉴、原料反查、搭配查询和集中数据说明四个子入口，只有 catalogue、ingredients、pairingCandidates 三张表。“制作与获取”独立 view、菜单、路由、表格和专属状态退出；真实配方原料、产出和获取资料仍在图鉴详情及原料反查中使用。PC 与手机共用领域应用、纯模型、业务状态和运行时；手机筛选及搭配目标采用现役草稿应用／取消，不建立第二套料理规则。

| 项目 | 当前要求 |
| --- | --- |
| 通用查询 | 面向所有用户，不根据采集者个人存档、季节、职业、设备或解锁进度限制可查询范围 |
| 身份 | 物品、配方、原料、来源、Buff 与状态使用原生 ID；口味／品质记录使用原生物品与明确规则构成的稳定变体 ID |
| 名称与中文 | 使用游戏／Mod 实际语言配置；同义原料按语义等价和明确 labelSourceRef 统一措辞，不猜译名或由显示名反查身份 |
| 品质 | 不提供全局品质筛选；所有真实普通与金星变体独立成行，普通名称正常显示，金星在实际名称后附配置品质标签 |
| 属性 | 每种数值属性独立列，保留负数、小数、原始倍率和单位；恢复、售价及属性均按原始值排序 |
| 特殊效果 | 当前 17、23、24、28 不建立独立列或必须具备筛选，效果名称、时长及限制在备注／详情展示；其附带数值仍进入真实结果 |
| 持续时间 | 主要时间栏只表示普通效果；普通多时长、特殊效果、当天或未知状态在备注／详情明确表达 |
| 价格 | 分别展示售价、购买报价、货币／兑换材料和供应条件；不提供制作与直接购买的成本、差价或划算程度比较 |
| 暂缓范围 | 隐藏、未解锁且资料不完整的内容可暂缓；不新增专项商店重建、学习可用性占位或缺原料可用性框架 |

不包含自动读取存档或库存、自动操作游戏、跨页面施加临时 Buff、批量库存管理、大型全年供应链规划、PWA、其他浏览器承诺，以及自动提交、推送或线上发布。真实普通学习／获取条件和原始来源异常继续保留。

## 2. 页面、筛选与列顺序

### 2.1 共同筛选与表格能力

来源在前、类型随后，属性条件使用与来源／类型相同的现役多选呈现，默认全选；来源和类型各自内部为 OR，不同条件之间为 AND。属性全选表示不限属性，空选无结果，选择部分时匹配任一非零所选属性，负值仍是合法事实。属性目录由 `Contract.targetAttributes(data)` 提供，含实际数值属性以及持续生命恢复、持续体力恢复。

保留“全部／有 Buff／无 Buff”效果分类和共同简单文字搜索。已删除制作页及其专属控件；图鉴与原料反查继续消费现役共同筛选。排除负面属性、必须具备特殊效果、属性最低值编辑器和全局品质控件均退出控件、状态、查询分支及专属说明。

名称列固定；列显隐、列顺序和原始值排序沿用现役语义列接口。未知／不适用值与零区分，数值排序后置空值；全局条件变化保留合法排序列和方向。默认列序由 `CookingState.columnDefinitions` 唯一声明，视图不按中文标题或物理列位置识别业务。

每张表只保留共同“表格设置”一个入口，PC／手机均使用小 details 弹层。勾选列、上下移动及适用的排序立即提交领域操作，弹层内的“恢复默认列设置”只恢复默认列序和显示列，不清筛选或修改当前排序；没有表格设置的应用／取消、独立显示列入口或表外恢复列按钮。内部操作保持展开，外点、Escape、离页关闭；停用后禁止写入，释放时移除监听。

普通筛选栏最后提供“重置”，从 `CookingState.defaults` 恢复 `filters`（含简单搜索），保留必选原料、搭配目标／权重／排除、排序及列设置。手机重置只改变现有筛选草稿，应用才提交，取消恢复原已应用条件。目标弹层内部另有“重置”，只重置该弹层草稿中的目标、权重及整菜／变体排除，点击应用才共同提交；取消／外点／Escape／离页均保持原已应用规划，没有弹层外即时重置搭配按钮。

### 2.2 料理图鉴

覆盖普通烹饪产物、有实际消费用途的食品、饮品和药用物品；不能仅按 `Type=Cooking` 或 `Category=-7` 筛选，否则会漏掉咖啡和部分药剂。

默认列顺序：**名称、配方、类型、售价、恢复生命、恢复体力、持续时间、运气、速度**，再依次是攻击、防御、免疫、耕种、钓鱼、采矿、采集、体力上限、磁力范围、攻击倍率、武器速度倍率、暴击几率倍率、暴击威力倍率、击退倍率、其他真实新增数值属性、持续生命恢复、持续体力恢复、来源、成品获取、备注。未在当前数据场景出现的属性不凭空补值；属性列的实际标题取语言配置。

每个合法变体分别展示自己的恢复、售价、效果和图标。普通料理、金星料理、不同实际口味均通过稳定变体 ID 区分，金星名称不靠改写原生物品名实现。无 Buff 料理仍可在图鉴及反查中查询，配方与获取资料由图鉴详情承载。

### 2.3 图鉴中的配方与获取详情

“制作与获取”不再作为独立页面。图鉴详情继续展示真实配方、原料、每次产出、学习来源及成品获取条件；获取方式区分烹饪配方、设备加工、制作配方、购买成品、购买配方和奖励。这些资料继续服务图鉴详情与原料反查，不生成已退役的完整制作表投影。

制作原料始终直接展示，不提供折叠控件，不再显示“原生来源与条件”JSON。每个原料只有一个“查看来源”，普通原料名称同样打开来源；已是料理的名称仍可打开其真实配方。来源在同一详情弹框内按原生原料 ID 查询全部当前内容选择允许的已知通用途径，返回上层恢复原详情，不跳转其他页面或修改反查条件。没有记录时明确“未记录”，不按当前存档是否拥有或解锁裁剪资料。来源包含同批作物、捕获、动物、配方、商店、设备、制作及奖励事实；原生规则和数量、品质、时间、报价、条件保持结构，描述只供展示。

商店来源仍保留逐 offer 的平面事实，Application 先按每项真实内容依赖过滤，再由视图按显式原生 shopId 分组为一个店标题；不同店即使配置同名也不合并，同店不同随机槽不删除、不累加或误改成全部必要依赖。店名取实际语言配置或已核实原生关联；配置未提供名称时明确标识，附实际商店台词及必要的“商店编号”辅助，代码不冒充中文店名。供货方式分别说明固定货品、按条件枚举和随机供货，随机不保证每次出现；候选池抽取数、MaxItems 最多生成货品种类与 AvailableStock 库存份数分开，未推定每日更新或概率。

- 配方按每次制作显示原料与产出，不将配方份数当作单份恢复量。
- 指定物品、类别任选、标签 AND／OR／排除条件保留独立原生谓词与合法候选；前置料理和循环／缺失采用明确关系。
- 普通与金星、实际口味分别形成产出记录。齐氏调味料金星明确增加原生 `(O)917 × 1 / 次制作`，不按产出份数乘算；指定口味把对应原料槽限制到真实原料，不另加一份相同口味材料。
- 固定金星机器只关联其真实金星输出；复制投入品质的金星机器记录明确主投入须为金星，辅助原料沿用其自身真实数量和品质要求。
- 金星口味酒的熟成投入为同口味普通酒，使用 `candidateVariantIds` 限定实际普通变体；不能把通用果酒、任意水果或金星辅助料误作指定口味熟成投入。
- 获取详情保留报价、货币与兑换双支付、库存、日期、随机／轮换和前置条件。普通商店不因物品存在金星变体而显示出售金星。
- 商店标题按明确 shop ID 查真实语言或 NPC 来源，不把原生代码当中文。没有真实标题时列表用通用“商店”，原生 ID 和条件在详情保留，不猜译。

### 2.4 原料反查

默认列顺序：**名称、原料、每次产出、类型、获取方式、来源、原料用法、配方中使用的原料、备注**。“原料用法”直接显示“配方直接需要此原料”或“需先做成其他原料”；后一列保留实际配方投入与数量，避免只显示抽象的直接／间接关系。列出的是实际制作／获取产出记录，普通与金星分开，`direct` 布尔与原生 ID 可达集合不因文案变化而改变。

原料是该页必选条件：控件独立位于 main 页首必选查询区，显示“先选择原料”及必选标识；手机也直接外显，不收入普通筛选面板。初入没有原料时结果区提供操作引导，不将缺少条件称为无匹配。

原料搜索目录仅取当前可见配方、合成与机器投入候选，以及合法金星配方的明确调味原料 ID 并集。没有任何真实投入用途的普通物品、古物、杂草等不进入选项。完整原始 `ingredientItems` 目录仍供实际口味、来源和其他引用查询使用，不能为了缩小搜索选项而删除这些真实消费者所需的数据。`project.catalogue.ingredientItems` 与 `exclusionItems` 分别提供实际原料与具有有效持续 Buff 的可排除料理，均为显式五字段目录，不再向视图提供原始 `catalogue.items`。

原料及“暂不使用料理”均为搜索单选：focus／click 立即显示全部合法备选，输入按配置名称、来源、描述和实际展示的歧义编号匹配，清空搜索恢复全部，无 TopN 裁剪。点击原生 ID 对应的列表项，或主动上下键高亮后按 Enter 才提交；不会自动选中首项。原料当前选择另有摘要和“清除选择”，清搜索不清业务；暂不使用沿现役排除／恢复及自动重算。query、高亮和展开仅属临时呈现，Escape、Tab、外点、停用或释放时关闭，不写入偏好。

## 3. 全部目标匹配与加权排序

目标是搭配查询的必选条件，入口独立位于 main 页首必选查询区，显示“先选择目标属性”及必选标识，手机同样直接可达。未选择目标时展示操作引导，不显示空匹配表。用户通过 PC／手机共同的“目标属性与权重”紧凑 details 弹层选择目标，为每项目标设置正整数权重，默认 1；外观复用来源／类型的 device-picker-filter 和 device-picker-panel，领域通过公开挂载及 close/dispose 生命周期接入，不扩展共享业务状态。`Contract.targetAttributes(data)`在实际数值属性之外增加`regenHealth`、`regenEnergy`，单位为生命／秒、体力／秒；完整Mod当前为16个数值字段加2个持续恢复目标。

1. 当前内容、来源、类型和排除条件内，所有已选目标最终严格大于0的有效组合全部保留；倍率与持续恢复按其原始单位判断，不要求达到整数1。各成员可分别贡献不同目标，每个保留成员最终须正向提供至少一项目标。
2. 加权得分为Σ所选目标原始数值×对应正整数权重。点数与像素沿用原值，倍率采用原始加成值，持续恢复按每秒值；不从格式化文本读取、不按最大值归一化、不把未选属性加入分数。默认按`weightedScore`降序，同分按稳定原生组合ID排序。权重只排序，不按分数、主值档次或Pareto剔除任何合法完整匹配。
3. 退出优先属性选择、`primaryAttributeId/primaryMaximum/rank/primaryGap`及主属性排序／差值列。名称之后展示可排序的“加权得分”，其他属性、时长、来源和备注保持。每行仅11字段，结果包为`{rows}`，字段见第7节。
4. 弹层一行一项目标，左侧复选属性、右侧权重框外为“−／只读权重／+”；没有权重输入框，每次点击增减 1。未选目标的步进按钮禁用，最小值 1 时减号禁用，达到 Number.MAX_SAFE_INTEGER 时加号禁用。草稿按原生目标 ID 关联，应用一次提交合法选择和权重并开始计算。取消、点击外部、Escape、离页关闭均放弃草稿，原已应用条件与结果保持；无目标应用清空结果并回到必选引导。
5. 高级目标按稳定 ID 默认折叠：Immunity、AttackMultiplier、WeaponSpeedMultiplier、CriticalChanceMultiplier、CriticalPowerMultiplier、KnockbackMultiplier、regenHealth、regenEnergy。点击“查看更多”展开，再点击“收起”恢复紧凑呈现；折叠不清除已选目标或权重，不限制计算覆盖，已选高级数量在摘要或展开入口可辨识。属性标签继续来自当前多语言配置。
6. 页面退出查询组合／取消查询按钮。fresh载入已有保存目标进入搭配时自动计算，业务未变的完整结果回访可复用缓存；来源、类型、全局条件及料理排除恢复等实际影响变化在有目标时自动重算。内部查询取消和修订令牌继续阻止迟到结果覆盖当前条件。目标弹层和其他手机筛选草稿共用领域状态所有者，不增第二套规则。
7. 完整结果每页最多挂载40行，提供前后页、当前／总页数、匹配总数和合法整数页码跳转。分页只改变DOM呈现，不减少完整集合，不引入更多备选或深度。主页面搜索排除整道料理全部品质／口味；“搭配详情”每个成员仅有“暂不使用此料理”单按钮，使用该条实际 variantId 排除，普通与金星互不影响。两种范围均沿原有 excludedItemIds／excludedVariantIds 保存、重算与恢复，不新增偏好版本或重复的“暂不使用此品质”按钮，不读个人库存。
8. 无持续Buff、后来被完全覆盖、仅负向或零目标收益成员不加入组合。真实Buff ID的整体替换、动作及必要顺序保持；互不影响的顺序不重复，覆盖顺序仅在最终Buff及贡献来源相同才归并。详情显示最终属性和加权得分，成员继续沿现役物品／配方／获取接口查看，不新增搭配详情API。

9. 搭配查询的持续时间筛选采用常规游戏小时，1小时＝42,000毫秒；具体变体按Buff ID覆盖与移除后，所有对所选目标有正贡献的最终Buff均须达到阈值。0为不限，正阈值不接受无法证明固定时长的day／unknown；不相关短效果不截短，原ordinaryDuration多段显示不变。字段归pairing，筛选重置清0，规划重置及预设切换保留。手机沿筛选草稿应用／取消。

完整顺序评价仍由纯`evaluateSequence`承担，不为每条结果复制完整Buff历史或原始物品对象。紧凑行、完整分页及应用计算是共同PC／手机合同。手动选择食物／饮品、固定一侧、追加步骤、拖动顺序、最低阈值和兼容补给查询继续退出。组合不改写全局职业、每日运气或其他页面的临时Buff。

## 4. 名称、恢复与持续时间

料理、原料、Buff、属性和效果标签由当前游戏中文字符串、Mod i18n 与实际汉化来源按 asset／mod ID／语言／key 解析，嵌套引用保留作用域。中文配置本身仍为英文时保留游戏实际文字，例如 Joja 品牌不自行改译。来源名称在无法核实名称时用通用来源类型，原生身份在详情可核对。

等价原料先按原生类别、物品 ID、标签 AND／OR／否定语义确认，再共用规范 `labelSourceRef`。蛋、奶等使用已核实的 Cornucopia `Ingredient_EggAny`、`Ingredient_MilkAny` 等配置；不限鱼类与排除蟹笼鱼、普通蔬菜与排除豆类不能因文案相近而合并谓词。

同名物品保留各自原生 ID、配置名称和真实描述，不按名称去重或追加猜测品质。白／棕鸡蛋与雌／雄金色野鸡蛋由当前语言配置的描述辨别，“金色”名称本身不表示 qualityId=2。跨来源同名使用来源与描述辅助；仅名称、来源、描述仍完全相同的当前四种 MC 甜椒显示原生游戏编号，不自译颜色。该分组仅决定 `disambiguationId` 展示辅助，不改变选择身份、匹配或关联。真正金星料理仍使用配置品质标签。

即时体力、即时生命、体力上限和每秒持续恢复分别计算；正、零、负值均保留。全恢复使用明确动作，不伪造实际恢复点数。未输入角色当前状态时，恢复仅为标称值，不宣称实际净恢复。

| 情况 | 普通持续时间栏 | 备注／详情 |
| --- | --- | --- |
| 普通效果共用单一时长 | 该现实时间，内部毫秒 | 不重复说明 |
| 普通加特殊效果 | 普通效果时间 | 特殊名称、实际时长及限制 |
| 只有特殊效果或没有普通效果 | — | 特殊效果／即时行为 |
| 普通效果有多段时间 | 明确见备注，不任取最长／最短 | 各真实来源与时间 |
| 当天、未知或无固定倒计时 | 保留结构状态，不伪造数值 | 分别说明 |

当前特殊 Buff 17、23、24、28 只放备注／详情，没有独立特殊列或特殊必备筛选。Buff 17 附带的速度负值仍参加真实属性合计；特殊与普通的分类依据明确规则，不能仅看有无数值或 ID 是否 food／drink。

## 5. 来源调查与现役证据前输入

### 5.1 已实际读取的运行导出

用户通过 Content Patcher 手动导出，目录为 `C:/Program Files (x86)/Steam/steamapps/common/Stardew Valley/patch export/`。下列计数是 2026-10-18 的只读调查结果，不是产品覆盖数量或验收通过数。

| 文件 | 顶层记录数 | 用途 |
| --- | ---: | --- |
| Data_CookingRecipes.json | 791 | 合并配方、产出和部分学习条件 |
| Data_Objects.json | 2,442 | 物品身份、名称引用、售价、恢复、分类、标签及内联 Buff |
| Data_Buffs.json | 46 | 外引 Buff 名称、属性、时间及特殊效果 |
| Data_Shops.json | 142 | 商店、商品、配方、报价、货币与供应条件 |
| spacechase0.SpaceCore_CookingRecipeOverrides.json | 250 | 替代原料、标签条件和产出覆盖 |
| spacechase0.SpaceCore_ObjectExtensionData.json | 167 | 恢复覆盖、物品展示及消费扩展 |

791 个基础配方产出均能关联同批 Objects；基础配方有 32 条多份产出。250 条覆盖中 249 条与配方键精确对应，覆盖具有 Item 与 ContextTag 原料槽。数字仅用于本次证据核对，不硬编码成生成条件。

上述资料与同批中文、原版数据、机器／制作规则、图标和实际使用的语义记录已登记到 work/data_sources/cooking-2026-10-18/manifest.json。清单记录来源版本、场景、语言、用途及消费者；这六项历史采集计数不表示本期全部输入。正式构建只读取显式版本包，不直接读取个人安装目录、存档、SMAPI 当前状态或旧报告。

当前程序人工核对环境包括游戏 1.6.15 build 24356、SMAPI 4.5.2、Bear Family 1.1.1、SpaceCore 1.28.4、Item Extensions 1.16.0。SnS 清单为 2.3.10，代码程序集为 2.3.9.0，两种来源身份分别记录。以上不是对任意版本组合的承诺。

### 5.2 实施来源与当前边界

| 项目 | 当前处理 |
| --- | --- |
| 同批中文资源 | 已采集当前语言资产与 Mod 自身／汉化 i18n，按 asset 与 Mod 作用域解析；缺译保留真实原文 |
| 原版资料 | 使用同支持版本的独立原版数据与中文，不从 Mod 合并数据反推原版 |
| 配方学习 | 展示已登记电视、邮件、事件、物品使用与商店等实际来源；使用物品须由原生OnItemUsed／ITEM_ID／真实教授动作关联。同一来源的authored补丁是替代分支，无When来源存在时不把界面替代条件列为共同前置；真实GSQ和内容条件继续以可读说明保留，未适配技术键拒绝生成。详见[学习条件修正](cooking-detail-source-reset-2026-10-18.md)。资料未列途径时用普通说明，隐藏／未解锁内容不做专项重建 |
| 标签和口味 | 使用实际 ContextTag、SpaceCore 覆盖、8 类 EMC 口味与原生 Wine／Juice 查询语义；不根据 OverrideText 或显示名推断匹配 |
| 字段单位 | 即时／持续恢复、全恢复、普通／特殊时间、原始倍率及消费动作已有明确结构；表头中文单位说明与原始单位 ID 分离 |
| LadyFingers | 保留真实大小写差异，将不匹配覆盖登记为来源异常；不纠正大小写、按名称恢复或创建别名 |
| LukChup缺数量 | 保留原始缺数量和来源异常，明确无法据此完整制作，不默补原料数量；不新增解锁或可用性占位逻辑 |
| 图标 | 原版 XNB 与最终运行时纹理按原生 Texture／SpriteIndex 采集；染色使用实际原料与游戏颜色规则，构建只读取登记后的图标索引 |
| 规则证据登记 | 消费／替换、SpaceCore 持续恢复、SnS 返回动作、原生口味与设备规则按清单读取；来源核对、源测试与正式产物验收分别记账 |

补充采集只获取真实缺口，显式暂存于 work/.build；确认来源用途后登记 data_sources。数据来源升级与代码结构接入分别记录，不覆盖 2026-10-02 等既有不可变快照，不新增备份包、恢复点或文件哈希。

## 6. 已核实的效果与药剂规则

### 6.1 实际身份、应用顺序与时间

本节依据同批 JSON、现役语义证据和本机游戏／相关 Mod 程序的只读核对。对应固定事实、前端消费与必要独立回归已接入；最终同批产物和浏览器执行仍独立记录。

- 生效身份优先取明确 BuffId；为空时才由 IsDrink 选择 drink／food。Objects.Buffs[].Id 是数据条目标识，不是运行 Buff 身份。
- 同 ID 后应用者整体替换前者并重新计时；不保留旧属性、不逐属性取较大值、不累计时长、不取较长剩余时间。
- 一次食用包含多个效果时按实际枚举顺序推进；若多个条目最终生成同 ID，后面的效果也会覆盖前面的效果，不能先全部加总。
- 不同 ID 可同时存在，数值按游戏 BuffEffects 合并规则处理；所谓倍率字段也不能自行改成乘法合成，最终含义与显示须有证据。
- 无新 Buff 的普通消费不主动清空 food／drink；明确消除状态、传送等专属行为另按其规则执行。
- Data/Objects.Duration 是游戏原始时长参数，经过游戏换算才成为毫秒；Data/Buffs.Duration 已为毫秒。品质倍率与外引 Buff 的覆盖关系分别处理，不能给所有特殊效果统一乘倍率。

主要现役证据：[Object.cs 的消费效果](../../data_sources/semantic-evidence/game/Object.cs)、[物品上下文标签](../../data_sources/semantic-evidence/game/ItemContextTagManager.cs)、[矿井特殊效果](../../data_sources/semantic-evidence/game/MineShaft.cs)，以及当前来源包中登记的消费规则。具体核对入口为 Object.GetFoodOrDrinkBuffs／TryCreateBuffsFromData、Farmer.doneEating、BuffManager.Apply／GetValues、SpaceCore.SkillBuffPatcher 和 SkillBuff.OnAdded／OnRemoved。各入口按真实版本和用途登记，不通过替换函数源码字符串接入业务逻辑。

### 6.2 当前 43 项药剂／药用物品的分组

由 potion_item、medicine_item、gunnar_potion_item、sns_potion_item 标签定位 39 项，另由熊家族明确来源规则定位 4 个无上述标签的 SVE 药水。43 是本次审计集合，不成为未来产品的固定数量或药剂白名单。

| 路径 | 数量 | 当前覆盖 |
| --- | ---: | --- |
| 普通 drink | 30 | SVE 5：急速、沼泽滋补、投弹手、引力、闪电对应原生药水记录；熊家族常规 7、持续恢复 8；SnS 属性药剂 10 |
| 普通 food | 7 | 护甲药水、英雄药水、宙斯盾药水、野蛮人药水、冈纳的不死鸟之尾、冈纳的万能药、九香草韵拼盘 |
| 外引独立 Buff | 1 | 蒜油，物品 772，BuffId 23 |
| 使用动作独立 Buff | 1 | 怪兽香水，物品 879，原生使用动作施加 Buff 24 |
| 无 Objects 持续 Buff | 4 | 能量滋补水 349、肌肉回复药 351、生命药水 773、回归药水 DN.SnS_ReturnPotion |

当前普通药剂共 37 项。熊家族中 Id=Potion 或 Id=MadDog.Buffs.* 不会自动创建第三药剂槽；包括 8 种持续恢复药剂在内，仍须解析最终 food／drink 身份。未来新增药剂按同一规则和明确证据纳入，不按中文名反查或硬编码当前 43 项。

### 6.3 持续恢复与消费扩展

SpaceCore 对带有效持续恢复字段的效果构造 SkillBuff，仍使用明确 BuffId 或 food／drink。加入时增加生命／体力恢复率，移除时撤回对应贡献；在游戏允许时间推进时按现实经过秒数累计并处理恢复。因此同身份替换会同时撤掉普通属性与持续恢复，其他来源的独立身份按实际规则保留。

8 种持续恢复药剂：伟大福音药剂、天使之翼药剂、命运潮汐药剂、自由能量药剂、幻想药剂、数字思维波动药剂、长戟艺术药剂、北境发光药剂。当前均属 drink；互相或被咖啡替换后，旧药剂的持续恢复不能作为额外效果留下。

ObjectExtensionData 还明确覆盖：冈纳的古怪药剂生命恢复 -25，劣质药剂生命／体力各 -30，神秘药剂体力 -16。不能只按 Edibility 通式生成恢复属性。原游戏也有原生 ID 的恢复特例。

回归药水虽然没有 Objects 持续 Buff，SnS 的 OnItemEaten 监听仍会执行返回农场的传送；不能显示为没有特殊作用。Item Extensions 和 BETAS 的现役消费扩展未为这批药剂建立统一第三身份；将来发现新的触发动作或补丁时须补入证据与契约。

### 6.4 独立效果与场景

蒜油 23 与怪兽香水 24 可同时保留，普通食物／饮品不会仅因占用 food／drink 而替换它们。不同 ID 能并存不表示实际功能简单相加：矿井的怪物机会、生成与袭击分支分别检查这两个状态，普通矿井、危险矿井、骷髅洞的适用规则不同。适用规则保留于备注和证据，不提供手动场景／危险模式编辑器，也不把不同遭遇分支误合并成一个机会。

墨汁意面 921 同时携带普通 food 和独立 28。后吃新的 food 只能按实际身份替换其普通效果，不能顺便清掉 28；加入墨汁意面也不能只提取免疫而忽略它同时应用的普通效果。

当前乳品合法品质与结构化获取字段按[实体详情契约](../architecture/entity-details.md#玩家可读获取记录当前facet9)维护。

## 7. 原方案数据契约

料理页面数据唯一当前版本为 `schemaVersion: 12`，显式提供原料真实描述、配置来源引用、实际原料来源快照、原生类型／类别、sceneObject与局部detailEventRules，以及既有事件售价规则；恢复、品质、价格、Buff 与配方事实保持原规则。schema9引入的归属修正与内部对象排除、schema10的原生字段及机器引用在当前12单一结构中保留，场景角色／出现与局部事件详见[当前效果合同](../architecture/conditional-detail-controls.md)，见[实体描述契约](../architecture/entity-descriptor.md)及[当前验收](../review/detail-condition-placement-2026-11-05.md)。用户偏好采用 `schemaVersion: 8`，唯一存储键为 `stardew-guide-cooking-v8:<profile>`。不读取旧键、不迁移旧字段、不双读旧数据；退出 `alternativeDepth`、`primaryAttributeId`及其统计字段。原版／Mod 分域，苏珊沿用 Mod 偏好，场景差异由同批事实和外壳条件表达。

公共详情遵守facet8：事件控件直接由当前食用／售价章节的section.controls声明，非食用价格章节标题为“售价”。不输出顶层controls，不携带control.description，不增加试算标题、说明或状态重述；多来源重绘按section ID加control ID恢复焦点。局部preview通过公开第三参数消费并随历史／口味／刷新保留，关闭清除；料理12、全局conditions1及现有存储键不变，见[原位呈现实施与验收](../review/detail-condition-placement-2026-11-05.md)。

schema8引入的补充见[查询语义修复计划](player-query-repairs-2026-11-01.md)，这些字段在当前schema12继续使用：主图鉴 `items` 范围保持；`detailItems` 独立承载普通可食用原料与原生风味构造的食用资料。两者按原生 qualified ID 唯一，详情查询可用两者，图鉴／搭配仍只消费主目录。`unlocks[].acquisitionIds` 显式关联购买配方的费用，`recipe-shop` 不作为成品获取。

`items/detailItems[].priceSource` 为 `cooking|fish`（无单位）；鱼类／熏鱼只在营养表列食用效果，售价由现役鱼价表计算。各变体 `isEdible:boolean` 来自真实对象或已证风味构造，注册默认不可食用不覆盖已构造口味。`price/salePrices` 为 g 整数或 null；null 表示该原生引用不能唯一确定售价，不能当 0。`priceCases[]` 保留原生投入 ID、preserve、basePrice 与证据以说明已知差异，不从价格创建假变体。`bearSalePrices` 由现役销售规则生成，当前熊的知识事件只选择其结果，不复制公式。

机器获取的 `condition.machineCases[]` 和原料来源的 `production/outputVariants` 都消费同一有序原生分支结果；数量为每次产出的正数区间或明确 null，状态 `exact|conditional|unresolved` 不把动态条件当恒真。自动无投入触发仍保留已证品质、数量和产出。原始 rule/trigger/output、前置排除、主投入、辅助消耗及证据保持，候选与产物按 native ID 关联。

| 字段 | 类型、单位与空值 | 来源与用途 |
| --- | --- | --- |
| source／sourceRefs | 显式记录／稳定引用数组 | 游戏、Mod、语言、版本、用途及来源 key；profile 区分原版／Mod 两个构建环境 |
| items[].id／recipes[].id | 原生 qualified 物品 ID／配方 key | 唯一身份；文字只用于显示、搜索及名称排序 |
| variants[].id／qualityId | 稳定变体 ID／字符串 0、1、2 或 4 | 仅已证合法品质及真实口味分别成行，不由当前筛选强制套品质 |
| variants[].qualitySource | 普通为 null，其余为明确当前规则对象 | Qi 调味、熟成、原生机器固定品质或复制主投入品质；规则 ID、实际投入品质与来源完整保留 |
| recipes[].variantIds／acquisition[].variantIds | 必填、非空、无重复的变体 ID 数组 | 精确声明真实输出；无缺省通用来源或旧格式回退 |
| ingredients[].predicateId／candidateItemIds | 稳定谓词 ID／原生候选 ID 数组 | 指定物品、类别、标签和排除；规范文案不参与匹配 |
| ingredients[].count／qualityIds | 每次制作数量／可选原生品质数组 | null 数量明确未提供；辅助原料保留实际普通／银／金／铱要求，不能只因成品金星而改写 |
| ingredientFacts | 模型派生的实际原料槽 | 口味限制、Qi 附加投入、复制品质主投入和熟成普通口味变体由明确事实给出；复制品质使用显式 copyQualityInput 标记 |
| ingredientFacts[].candidateVariantIds | 可选稳定变体 ID 数组 | 熟成输入明确同口味普通变体，不从中文名反查 |
| ingredientItems[].id／name／contentPack | 原生 qualified ID／配置名称／来源 ID | 完整原料事实目录，供口味、来源等真实引用；原料搜索使用 Contract.ingredientIds 的实际用途投影 |
| ingredientItems[].nativeType／nativeCategory | string或null／integer或null，无单位 | schema10，当前原生Objects.Type／Category原值；未知为null，仅供显式分类投影，不作为实体标识，不把Type=Fish直接当作玩家鱼类 |
| ingredientItems[].description | 必填 string，无单位；真实空描述为 `''` | schema5引入、当前12保留；当前 Objects.Description 经现役 localizer.resolve 解析，不猜译、不拼接颜色或品质 |
| ingredientItems[].sourceRefs | 非空稳定来源引用数组 | 保留原生 Objects 引用，补充当前 Description 实际引用的语言／汉化配置 key；无旧字段回退 |
| project.catalogue.ingredientItems／exclusionItems | `{id,label,description,sourceLabel,disambiguationId}[]` | 实际用途原料／有效持续 Buff 料理的显式展示目录；前四项为 string，末项为原生 ID string 或 null，无单位。来源标签由当前 sources ID 映射，残余同名分组只决定编号辅助；原始 catalogue.items 退出 |
| ingredientSources | `Record<qualifiedItemId, SourceFact[]>`，无单位；已知原料无资料时 `[]` | schema5；键集合等于真实 `Contract.ingredientIds`。由 render/cooking_ingredient_sources 的显式同批 crops／fish／animals／cooking sources／processing routes 输入组成，不读其他 iframe DOM、不从中文反查 ID |
| SourceFact | 按kind严格校验：共同`id/kind/shopId/contentPacks/label/details/sourceRefs`；shop另有`offerId/supplyKind/tradeItemId/tradeItemCount/itemVariant`，animal另有`animalId/productItemId`，machine另有`machineId/outputVariants/production`；无旧7字段分支回退 | 当前schema12；shop 的 shopId 为真实 Data/Shops 原生 ID string，其他 kind 必须 null，不从派生 id 或 label 解码。id 由原生实体与明确规则稳定构成；kind 为 planting／fish／animal／recipe／shop／machine／crafting／reward；contentPacks 为逐路径全部必要依赖，sourceRefs 非空。任选投入按真实原料及来源分组，额外必需材料分别保留，不把 OR 候选并成 ALL 依赖 |
| SourceFact.details | 普通行为`{id,label,value}`字符串；price行为`{id,label,amount,currency,currencyLabel,priceInput}`，amount为非负数或未知null | 币种为gold／1／2／4；priceInput为原生报价输入或null，不解析格式化价格；shop.itemVariant为quality／qualified preserve或未知null，machineId仅原生Mill或严格(BC)ID |
| ingredientItems[].sceneObject | 必填null或`{kind,ruleId,brief,appearance:{methodIds,coverage,summary},sourceRefs}`，无单位 | 按已定位原生ID／Name／Category及明确证据确定场景行为；Type与Category不自动等同玩家分类，未知出现方法不推定为可取得；内部Holder仍独立排除 |
| itemEventRules | `{susan:{eventId,playerScope,contentPack,prices,consumption,sourceRefs}}`，原版为空 | 料理12唯一规则：事件5407917／SVE／任意玩家；价格三物品与原味348食用两态。consumption仅preserve=null，baseEdibility20、activeEdibility60，四品质显式variantId／qualityId与base／active的energy、health点数；非空preserve按原水果规则，原始快照不变 |
| detailEventRules | `{events:[{id,nativeEventId,playerScope,label,description,itemIds,sourceRefs}],items:[{id,eventIds,variantOverrides:[{when,name,description,variants,sourceRefs}]}]}` | 料理12；原版为空、Mod为明确原生有限事件。21对象／48相关合法组合，变体完整；仅itemFacet第三preview消费，不回写基础事实或描述目录，不改变全局条件或主表 |
| ingredientSourcePacks | 必填、不重复的来源依赖 ID 数组，含 V | 来源依赖全集独立于料理食品 sources 目录，避免给无料理内容的 Mod 增加空筛选项；Application.ingredientSources 只按已选内容投影，不读取当前存档状态 |
| ingredientRows[].direct／relation／matchedIngredient | boolean／显示 string／显示 string | 原生配方可达关系保持；列“原料用法”直述是否须先制作其他原料，“配方中使用的原料”保留实际投入与数量 |
| variants[].flavorType／preservedItemId | wine、juice、emc／原生投入 ID | 原生／EMC 口味身份、价格、恢复、真实名称与图标 |
| variants[].energy／health／actions | 有限数值或 null／动作数组 | 标称即时恢复；全恢复、消除状态、传送等有独立行为事实 |
| variants[].price／salePrices | 非负整数或 null，g／份 | 基础与职业／条件价格，苏珊由场景事实承接；不等于商店报价 |
| buffs[].id／effectInstanceId／kind | 真实效果 ID／稳定来源实例／ordinary 或 special | Buff ID 决定替换；来源实例保留溯源，不改变替换规则 |
| buffs[].attributes／regen | 原始数值映射／生命、体力每秒恢复 | 保留负值、小数和倍率；持续恢复随所属效果加入和移除 |
| buffs[].duration | kind＋milliseconds | timed 为正毫秒，其余 day／none／unknown 为 null |
| ordinaryDuration／ordinaryDurations | 单一普通毫秒或 null／分组 | 特殊时长不进入主时间；无单一时间不捏造排序值 |
| acquisition | shop／recipe-shop／machine／crafting／reward | 份数、时间、报价、货币、兑换、条件及原生来源分别表达 |
| filters | sources、kinds、buffMode、attributeIds、search | 不含品质、排除负值、特殊必备或最低值阈值 |
| recipe | ingredientId | 现役原料反查所选原生 ID；不代表已删除的 recipes 路由或独立制作表状态 |
| pairing | attributeIds、attributeWeights、minimumDurationHours、excludedItemIds、excludedVariantIds | schema8偏好；权重按已选目标原生ID映射，值为1至MAX_SAFE_INTEGER的整数，缺省或非法持久值默认1，未知／未选键丢弃；时长为常规游戏小时，有限非负数、不超过MAX_SAFE_INTEGER／42000，0不限，默认0；无旧键迁移 |
| sorts／columns／visibleColumns | 当前语义列 ID 与合法选项 | 三张表 catalogue、ingredients、pairingCandidates；名称列固定，无 recipes 表偏好 |
| Contract.targetAttributes／targetValue | 目标定义／纯数值读取 | 持续恢复作为 regenHealth／regenEnergy 目标，不改写已有 attributes 原始字段集合 |
| Application.combinations | `{rows}` | 全部完整匹配；每行含weightedScore。无主属性、maximum、hasMore或备选深度协议 |
| Application.ingredientSources(itemId,prefs,conditions) | `{itemId,name,description,sources}` 或 null；无单位 | 仅真实原料原生 ID 有记录；当前内容不可用或非原料为 null，已知原料无来源为 sources=[]。来源只按真正内容依赖投影，不受普通文本／Buff筛选或个人进度裁剪 |

搭配结果行的唯一当前结构为以下 11 个字段，不另附逐步历史或隐藏完整结果副本：

| 字段 | 类型、单位与空值 | 用途 |
| --- | --- | --- |
| id | 非空稳定字符串 | `pair:` 加按必要使用顺序排列的原生 itemId／variantId 引用；名称和排序号不构成身份 |
| name | 配置名称组成的字符串 | 组合显示与名称排序，合法金星使用实际品质标签 |
| sourceSteps | 非空有序 `{itemId,variantId}[]` | 真实必要使用顺序、成员详情及整菜／变体排除；每一来源最终仍对目标有正向贡献 |
| sourceLabel | 字符串 | 原生内容来源 ID 对应的显示标签，不能用于关联 |
| kindLabel | 字符串 | 结果类型的显示值 |
| attributes | 原生属性 ID → 有限数值 | 保留所有实际最终数值属性；所选目标逐项大于 0，未选属性的负值不删除 |
| regen | healthPerSecond、energyPerSecond | 最终持续生命／体力恢复，单位每秒；所选持续恢复目标也须大于 0 |
| ordinaryDuration | 毫秒数或 null | 普通效果单一时长；多时长、无普通效果、当天或未知时不捏造数值 |
| durationStatus | 现役结构状态字符串 | 配合普通时间列区分 timed、multiple、none、day、unknown |
| notes | 字符串 | 特殊效果、普通多时长及实际动作的展示说明 |
| weightedScore | 有限正数，用户定义的加权得分 | 所选目标原始数值乘对应整数权重之和；默认降序，同分按稳定组合ID |

当前 588 条料理来源清单另含本次追加的 `rules/quality-sources`，由同支持版本原生 `CraftingPage.clickCraftingRecipe` 完整 IL 证明 `(O)917 × 1 / craft`；不覆盖既有来源。原始 748 条 Cooking 对象的 16 个非零属性统计属于来源快照事实，不变成未来字段白名单。普通／金星之外的成品品质不在本次扩展范围；合法辅助原料品质条件继续保留。

## 8. 分层、应用与生命周期

| 所属层与路径 | 输入 → 输出 | 直接边界 |
| --- | --- | --- |
| data/cooking_sources、localization、acquisition | 明确来源、语言、查询 → 规范事实 | 文件／语言解析在适配，不读个人存档或旧报告 |
| domain/cooking/rules | 显式物品／条件 → 固定恢复、品质、售价、效果 | 纯规则，不读文件、DOM、环境或存储，复用公开价格规则 |
| render/cooking_model、cooking_ingredient_sources、cooking_page、templates | 事实／同批公开目录 → schema12 与页面 | 新来源适配为纯显式输入；不从显示文字恢复业务值，构建只组合已声明输入 |
| web/contracts/cooking | 当前数据 → 校验和目标／原料公开合同 | 错误版本、缺失身份或非法事实明确拒绝，无兼容路径 |
| web/domains/cooking/model | 事实／条件 → 图鉴、配方与获取详情、反查和全部目标匹配 | 全变体投影、品质原料、真实 Buff 顺序、最终正向来源贡献、全部目标正值匹配、原始数值加权得分及稳定排序均为纯计算 |
| application／state／storage | 规范偏好／条件 → 共同应用结果与注入式存储 | 合法当前状态规范化；不同呈现消费同一应用，不重复规则 |
| columns／view／runtime | 结构化结果 → PC／手机 UI 和共同生命周期 | 语义操作、共同控件、草稿应用／取消、错误与取消出口 |
| build／shell | 显式资源和同批页面 → 唯一 index | 不计算料理业务，不替换函数源码接入功能，不增加插件框架 |

表中 Python 路径相对 `work/src/stardew_guide/`，web 相对 `work/src/`。新资源同步纳入 `RESOURCE_FILES`、导入、真实消费者和有效检查；跨域关系仅使用公开 `{kind,id}`，不读其他 iframe 的私有 DOM 或持久筛选。

默认进入图鉴，来源、类型和属性全选，效果为全部、搜索及反查原料为空；搭配目标／权重映射及排除为空，没有备选深度或优先属性。其他表名称升序，搭配默认按加权得分降序，同分稳定原生ID；保存合法当前条件、排序和列配置。外壳维护当前四个子入口的路由与全局条件；不保留旧 recipes 路由别名或专用重定向。模型退出专属 project.recipeRows 和无消费者 recipeTree，Application.recipe/acquisition、recipeRow 与 productionRows→ingredientUses 仍由图鉴详情及真实反查消费。视图维护弹层、目标高级展开、焦点、滚动和临时页码，不保存已退役的原料折叠快照；不保留已退出功能的旧状态。

料理详情原料来源已退出 entityLinks 数据字段及 render_profile 的 add_link 导航组装，也退出 view 的唯一 navigate 消费与 runtime 无消费者注入；仍有消费者的其他领域公开实体导航保留。来源纯适配模块已纳入显式构建声明，当前每环境为282项生产输入，另7项构建入口；以显式清单为准，不按历史计数漏复制资源。匿名设备规则只使用原生配置事实与明确派生规则身份；没有实际设备实体的 Butter_Churner 残留来源按本轮已允许的不完整资料暂缓，不猜名称或引入解锁逻辑。

手机已接入共同应用和完整表格。普通筛选与目标在各自草稿中编辑，应用一次提交，取消不改已提交状态；外显的原料搜索点选与料理排除保持即时操作，清搜索只影响临时 query。表格设置即时提交，与普通筛选草稿及目标规划分开。这次修改继续使用现役 PC／手机同一应用和完整匹配集合。搭配表每页 40 条 DOM 结果行，前后页、总数／总页数和页码跳转不改变业务筛选；翻页仅改变当前表的临时页码，查询集合或排序变化返回第一页。分页操作行允许窄屏换行。手机搭配名称固定列通过呈现回调 `getIdentityWidth` 提供共同测量提示，限于滚动容器宽度的 45% 且不超过 160 CSS px，保证后续属性列可触达；PC 和其他表格保持原呈现，没有改变规则或共同测量算法。激活、停用、条件更新、返回与释放遵守共同 GuidePage 生命周期；查询修订令牌、取消、停用和迟到结果不得重新绘制旧页面。存储失败保留本次内存选择，不覆盖成上一次成功保存值。

业务传输仍使用唯一 `stardew-cooking-data-gzip-v1`，精确 wrapper 为 format／bytes／data。decoder 在模型校验和 ready 前恢复完整 schema12；HTML／CSS／JS 和原生页面宿主继续明文，完整 `cooking-data.json` 留在同批构建。传输格式与业务 schema 分别负责，不接受旧 raw 或旧 schema 回退。B48 传输调整的历史性能记录见历史计划，不冒称当前目标查询的新测量。

## 9. 原页面收敛批次的验收与交付

以下为 [cooking-detail-source-reset](cooking-detail-source-reset-2026-10-18.md) 历史批次，其当时料理数据直接采用 schema5，偏好保持 schema5；直接原料列表、按原生商店分组、明确供货及目标弹层内部草稿重置由当前计划记录实际执行状态。前一批原料来源模块、共同控件和自然学习说明的 schema4 与其验收数字保持历史身份，不作为本批新测。现役来源模块继续由同批显式输入提供，不从历史产物重建来源。

下表及随后数字为上一批 `cooking-query-simplification` 的验收合同与执行身份：该批以权重查询正式版为独立基准，数据保持 schema2、偏好升级5，当时实现、验收、正式本地交付及统一清理均已完成。其54模型、18报告和非料理页面原字节保护及214声明输入属于该批范围；本轮仅按新计划声明的字段、来源、文案和控件变化审查增量，未执行项不记通过。

| 类别 | 本次必要核对 |
| --- | --- |
| 变体与品质 | 图鉴、详情、反查和搭配所有合法 0／2 行；名称标识；Qi 每次 1；固定金星／复制主投入品质；同口味普通酒熟成 |
| 数值保护 | 全部 54 份模型原字节相同，恢复、价格、Buff、时长、动作、来源、品质和原生身份保持；本批不新增来源或品质 |
| 页面退出与筛选 | recipes view／菜单／路由／表格／专属投影和表偏好退出；图鉴详情与真实配方数据保留；来源／类型／属性现役筛选、默认列序和合法 schema5 偏好恢复 |
| 必选与紧凑目标 | 原料／目标页首必选引导、手机原料外显、来源／类型风格单列弹层、只读权重框外±、最小与最大禁用、8 高级默认折叠及展开收起、选中权重保留、应用一次计算、取消／外点／Escape／离页不变 |
| 真实原料 | 下拉只含当前实际投入并集，Qi 可反查，非原料排除，直接／间接关系和原生 ID 跳转 |
| 中文与备注 | 实际语言、同义条件、来源标题、原生规则详情；17／23／24／28 仅备注，数值与特殊时间不丢失 |
| 全部目标匹配 | 一／二／三及更多目标逐项大于 0、低分和被支配组合仍保留、不同权重集合不变、原始值加权及同分稳定、紧凑11字段、必要顺序与最终每源正贡献、整菜／变体排除与恢复、持续恢复目标、无 Buff 不加入、输入不变 |
| 叠加规则 | 43 项药用来源、同 ID 整体替换、不同 ID 共存、持续恢复随所属效果移除、特殊动作及带数值特殊效果 |
| PC／手机 | file／HTTP 三场景、真实构建数据、完整匹配可遍历、每页最多 40 行、总数／总页数和合法页码跳转、原值排序、手机视口／触摸模拟、草稿应用／取消、缓存返回、释放与迟到查询 |
| 原有领域 | 既有 12 页、全部 54 模型、18 报告及全部非本批生产输入的独立不变比较；当前源与 214 项冻结声明绑定，同批构建不以源码覆盖代替产物 |
| 正式交付 | 必要验收完成后才替换正式 index，逐项读回、推进同批比较输入，再按唯一 schema3 清理并独立核对 |

本轮已完成实现、受影响功能验收、本地正式交付和 current-strict；统一物理清理及删除后独立读回已完成。正式 `index.html` 为 39,621,704 字节，当前比较集合为 `work/.build/cooking-query-simplification/build2` 的 75 份（54 模型、3 完整 bundle、18 报告），删除后独立读回确认物理 `.build` 精确保留 75 份（57 JSON＋18 报告），其他临时执行材料已退出。数据保持 schema2，偏好为 schema5／唯一 cooking-v5 键。

初次构建 78.092 秒，关闭弹层的明确 CSS 呈现修正后最终构建 75.896 秒；14 个不同受影响登记由首轮 7 项未变检查和最终刷新 7 项实际产物检查组成，料理产物 35 子检查通过。最终同一候选的 PC 54／手机 30 共 84 个案例通过，Windows Chrome 155.0.8059.80／Node 24.19.0／Playwright 1.62.1 覆盖三场景 file／HTTP，page／console／request 错误均为 0；没有源码覆盖、真机或新性能采样声明。初次 10 张视觉与最终 3 张视觉分别保留实际候选身份，不称 13 张都是最终候选新测。

最终独立业务门禁 38.125 秒通过、28 个负例拒绝，保护 54 模型、12 非料理完整页和 18 报告原字节；每场景 214 声明生产输入与同批冻结源码一致。正式 21 输出已逐项读回，功能基准及 3 gzip 实际解压结果已推进最终 bundle。正式 current-strict 实际 59.780 秒通过，核对 75 比较输入、19 内容文件＋2 回执、15 页、210 完整有序表、132 业务 JSON，并拒绝 540 个负例。

初次手机流程中，关闭 details 后的面板可见性探测重复触发 Chrome Target crashed；保留真实失败与独占复现身份。最终仅新增 `.cooking-target-picker:not([open])>.device-picker-panel{display:none}` 明确关闭时不参与布局，原正式等待保持，未改规则、状态或以测试绕过。最终同一候选 PC54／手机30 已重新执行通过，初次诊断与视觉不冒充最终候选接受。高级折叠目录按各场景实际支持目标与固定8个ID交集，原版不凭空补不存在的倍率；两个持续恢复目标仍可选。

源码实现、构建、检查、浏览器、文档、本地正式交付和物理清理分别记录；未执行的检查不记通过。文档更新不触发无关完整重建或重复功能检查。本批不新增性能采样结论，不把旧 B48 或其他历史结果重标为全部匹配查询的新测。

上一轮权重查询的实现、构建、13受影响登记／35产物子检查、PC42／手机30和8视觉、正式21输出与基准推进、62.006秒／540负例严格比较、文档及唯一schema3清理当时均已完成。其正式index39,616,820字节，当时75比较输入在cooking-weighted/build；这些数字只属于[权重查询计划](cooking-weighted-ranking-2026-10-18.md)，不作为本次页面收敛的新测或清理结论。

## 10. 原分批验收与执行状态

本节以下执行数字均属于料理首次交付、手机接入或上一轮 `cooking-refinement`；不能作为当前详情与来源批次的通过结论。其后手机筛选、权重查询、页面收敛及原料共同控件批次保持各自正式产物与比较输入身份；当前实施和最终验收状态以[当前计划](cooking-detail-source-reset-2026-10-18.md)为准。

B48 料理首次交付已完成，实现／94 注册检查／487 严格负例／七套 326 独立 PC case／24 实际视觉帧、受影响性能、正式交付与清理的真实身份和分次来源保留在[架构计划 B48](architecture-remediation-2026-10-12.md#b48-料理与筛选维护)。其后四模块手机接入另有自己的 101 注册检查、PC／手机用例、正式交付和清理记录，见[手机计划](mobile-integration.md)。不把任何历史批次结果写成当前修订新测。

上一轮 `cooking-refinement` 的实现、验收、正式本地交付、文档与统一物理清理当时均已完成。三次构建保持实际身份，最终 build3 为 75.964 秒；当时正式 index 为 39,554,243 字节，与当时功能基准相等。15 个受影响注册检查、该批 PC 72／手机 36 个独立 case、第三轮业务门禁及最后正式 current-strict 全部通过。strict 实际 61.971 秒，540 个破坏性负例按预期拒绝，覆盖 15 页、213 完整有序表、132 业务 JSON、19 内容交付与 2 回执。

该批最终候选 PC 12／手机 12 的复核仅替换同名身份；当时全项目 458 个 case 由该批 108 与未影响 350 组合，不声称全量新测。视觉共 12 个实际帧，由初始 8 与最终 4 组成；最终 4 逐张核对通过，不冒称 12 全为最后候选新帧。检查预期首败与手机固定名称列遮挡的真实修复分别保留。

该批 21 份本地输出按 index 最后替换并全部读回，3 份 gzip 实际解压与完整 bundle 相等。当时比较集合为 `work/.build/cooking-refinement/build3` 的精确 75 份＝57 JSON（54 模型＋3 完整 bundle）＋18 报告，现已由后续批次替换，不再作为当前命令输入。统一 schema3 当时实际完成 Plan 3.082 秒、独立全范围预检、Apply 4.774 秒及独立删除后复核：197 目标、2,547 文件、1,096,761,805 字节已删除，残留／错误／保留和保护缺失均为 0；retained 75、protected 98、excluded 0，.build 当时精确只有这 75 份。正式 verify_inputs、3 gzip、588 料理来源／22 语义证据与 214 现役生产输入完整。浏览器均已关闭，未提交、推送或线上发布。具体首败、分次适用范围与执行见[料理查询调整计划](cooking-query-refinement-2026-10-18.md)。

上一轮最后的检查工具遗漏复核：当时料理性能工具已退出失效 `sequence-append`，配方详情、目标查询及全品质售价排序改用当时控件与原生身份；只修改检查工具一文件。语法及导出接口最小纯断言通过，6个有效操作的原预算与计时方法保留。合成36组／180条仅验证覆盖，不是实际采样；旧7操作／42组／210样本保持原历史方法，新旧操作合同不冒称同方法性能比较。未因此重建产品、重跑已通过的功能／strict或新增性能结论，无新临时文件。

料理图鉴会话对比采用[共同对比专项](cooking-comparison-2026-10-31.md)，数据schema6、偏好schema8；固定comparison动作列、原生变体ID、共享惰性面板和领域差异规则由该专项定义，对比选择不进入偏好存储。
