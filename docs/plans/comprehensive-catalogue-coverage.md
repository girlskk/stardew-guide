# 综合图鉴完整实体覆盖清单

> 类型：持续覆盖计划；适用：PC 综合图鉴与来源维护；状态：既有目录已接入，完整类别按本页分批推进。

本页维护后续覆盖工作的类别、资料缺口和验收口径。产品总体范围见[产品说明](../product.md)，当前交付／验收入口见[项目状态](../status.md)。独立手机的界面实现进度另行记录，不能从 PC 目录覆盖推定手机功能已完成。

## 覆盖依据

以下类别数量与问题说明是 2026-11-07 现有实体详情批次的接受快照，用于解释后续工作；精确当前集合由 `outputs/checks/current/entity-coverage-inventory.json` 与对应 `entity-coverage-validation.json` 维护。构建身份和实际验收见[该批记录](../review/entity-detail-completeness-2026-11-07.md)。

未建立全集的类别仍以 `targetCount`／`missingIds=null` 表达未知。公共详情可打开不代表资料完备；未核实的额外用途和完整类别调查按下文优先级推进。

## 目标与计数边界

- 综合图鉴目标仍是一张总表：**名称、类型、来源、获取／出现、简要说明**；名称点击复用已有详情。
- 来源只表示原版或具体Mod的内容归属。获取／出现单独表达；证据文件地址也不是产品“来源”。修改者与内容归属不得混为一谈。
- 所有已支持实体在当前内容环境内完整列出，不受其他模块的季节、设备、搜索、页码、列显隐、比较或收益规划影响。全局职业／事件只更新适用条件和数值。
- 原版与Mod环境分别核对。Mod环境包含原版，两个数量不能相加；某原版实体在Mod环境被替换或不出现时，保留各环境差异。
- 当前已枚举**原版1595、Mod3757个覆盖身份，跨环境并集3758、交集1594**。其中公开物品命名空间身份为1386／3216，按角色分为inventory-object1291／3111及world-object95／105；其余包括植物定义、动物、地点／钓点、怪物、工艺、自定义技能、磨坊建筑和30个职业条目。Mod另有1个明确内部对象独立记录、不计玩家实体。此总数只是该批台账规模，不是将来主表行数、全游戏实体数或完成百分比。
- 未建立目标全集的类别，`targetCount`、`missingIds`为`null`。当前模型没有记录不能解释成游戏中不存在；不能据此宣称“完整覆盖”。

2026-11-01详情链接修复曾按合同2刷新本清单，[该批记录](../review/detail-links-repair-2026-11-01.md)的56功能／6图／40性能和38模型原字节相同保持其执行身份。本次合同4按新接受模型和真实describe重新核对，不继承旧摘要未知结论；原生实体集合及20类未知全集边界保持。

## 维护合同4与既有归属约束

2026-11-01复审确认旧台账不能直接换构建路径刷新：原生成器校验料理6／战斗10，硬编码动物、设备缺公共桥接，且隐式读取过期通用交付回执。当时已更新维护合同和真实生产消费者；当前C9在统一构建验收并正式交付后刷新机器结果，历史清单的通过身份没有冒充本轮接受依据。

- 输入必须显式指定`--acceptance-receipt`、`--build-root`及正式`--index`。回执须已通过、明确同一buildRoot及indexBytes，并与正式功能基准相同；不读取旧`deployment-validation.json`，不把候选构建成功等同正式接受。
- 仅消费当前料理13／战斗13／设备4、作物页面模型5／植物catalogue5／views5／加工catalogue6、descriptor2及完整接受模型；公共facet9和战斗规则10保持各自合同，结构变更直接更新消费者，不加入旧schema兼容。动物与processing-device已有公共entityFacet，分别登记`common/ready`；钓点及30职业也已登记`common/ready`，基础技能明确提供nativeSkillId，不靠配置code猜身份。普通BC通过owner describe证明真实设备目标，磨坊仍为building身份，不创建(BC)Mill。
- 归属只消费统一原生内容owner，获取覆盖另行读取结构化证据；无配方不推导无获取，已知购买／奖励也不推导可制作。原8项跨域分歧暴露的同根因范围已修181个料理归属（81AM／100MF）；原生声明与当前对象交集182项中，仅已正确的SeaSaltRock不计入修正。Salt／WheatNoodles／CornFlour／SeaSalt的料理包Early完整备用定义不覆盖当前生效的AM归属，不能把补丁有Entries等同最终创建者。战斗中实际收录的四项也同步消费真实归属。内部支持对象保留原生身份和证据，按明确政策与玩家目录候选区分，不虚构具体Mod或计入未知待办。
- 现役普通O对象创建归属统一消费现役原生声明及所属manifest的完整创建定义。提取与料理两生产者完整807／2442个原始对象归属一致，Mod其中553个CR对象的原生ID集合与料理包创建证据相等；未按前缀推测，Holder原始记录明确为EMC，仍只属于内部集合。此前181项AM／MF修复保持原执行身份。
- Type／Category保持两条独立原生轴，台账实体仍用kind/native ID；同口味品质、提前收获模式和规则记录不增加基础实体数。未知目标全集的数量和缺失ID继续为null，不计算总完成率。
- 验证分开记录：维护工具的纯fixture单测、最终接受模型上的台账集合／状态复核，以及由本轮产品验收拥有的功能结果；台账通过不代替浏览器验收。

## 状态与责任

| 标记 | 已有能力 | 仍需做什么 |
| --- | --- | --- |
| A | 已有公共详情调用 | 登记综合目录及摘要；逐字段资料完整性仍独立评估 |
| B | 已有领域内独立详情 | 增加明确公共调用／返回适配，复用已有模型和呈现 |
| C | 已有纯模型或场景专题 | 明确独立实体与专题边界，再决定复用方式 |
| D | 已有基础物品资料 | 按类别补获取／出现或必要专属事实，不重做基础资料 |
| E | 只有引用、条件或配置 | 补原生实体身份、独立所有者和详情 |
| F | 尚无独立可枚举目录 | 查明目标全集、补数据适配及详情所有者 |

机器明细分别记录`details.owner/level/access`、`ownerStatus`、`bridgeStatus`、`acquisitionCoverage`、`descriptionStatus`及`contentOwnership.status`，schema4另消费实际descriptor及独立coreFacts。`domain-available`只表示现役领域模型／视图可用，**不是逐字段完整性认证**。`collected-empty`只说明模型描述字段为空，不冒称原生资产本来为空。获取状态由descriptor正向事实提供，unknown或unrecorded均不表示游戏中无法取得；known只表示owner已核实取得途径，不代表所有途径均已列完。

设备直接读取schema4的`craftingStatus=recipe/construction/not-craftable`及`acquisition.coverage=known/partial/unknown`，保留完整channels与原生规则条件，不再从空recipes/offers推导获取未知。Holder由料理13的`internalItems`明确登记为`EMC/technical-placeholder`；`internalObjects`保留原生ID和证据，不进入玩家entities／ordinary-objects或未知归属问题。`objectCounts.raw/public/inventory/world/internal`分别计数；公开O对象为807／2441，其中inventory712／2336、world95／105、internal0／1独立记录，Type／Category两轴继续覆盖全部raw对象，包含已明确的内部对象；不能把2442个原始对象直接当玩家普通物品数。

## 已收录类别覆盖表

下表为上述接受快照及维护合同4／descriptor2口径。重叠集合不可累加；“数量”不包含星级／口味的重复行或收益方案。

| 稳定清单类别 | 原版／Mod | 当前状态 | 数据／详情所有者 | 综合图鉴接入／后续缺口 |
| --- | ---: | --- | --- | --- |
| `item.ordinary` 公开O对象 | 807／2441 | D；全部已有基础公共详情，场景角色另分 | extracted.objects减internalItems；cooking.ingredientItems | 按inventory712／2336与world95／105区分，逐类补必要专属事实 |
| `role.world-object` 场景对象（与上行重叠） | 95／105 | A／D；明确appear及证据覆盖 | cooking.sceneObject／describe／itemFacet | 86／96项已有真实出现事实，两环境各9项保留not-assessed，不伪造获取或生成渠道 |
| `item.cooking` 料理专题物品 | 110／893 | A | cooking.items／itemFacet | 总表登记和简述；不是全部品质／口味数 |
| `item.equipment` 装备 | 567／769 | A | combat.equipment／itemFacet | 已纳入总表；已包含于战斗物品集合 |
| `item.fish` 鱼类专题物品 | 71／155 | A | fish-prices／fishDetail／itemFacet | 登记捕获摘要；保持完整捕获条件详情 |
| `item.animal-product` 动物产物 | 17／27 | A | animal.products／itemFacet | 总表登记和获取摘要 |
| `item.harvest` 作物收获物 | 55／279 | A | visiblePlants.yields／crop itemFacet | 登记全部产物；不只取主产物第一项 |
| `plant.crop` 作物定义 | 46／202 | C；收获物公共详情已有种植事实 | crop application.detail | 前置合同定为linked-fact；原生种苗与全部收获物保留关联，不额外复制植物主行 |
| `plant.fruit-tree` 果树定义 | 8／58 | C | 同上 | linked-fact；果苗与果实分别为物品，生长定义是明确关联事实 |
| `plant.bush` 灌木定义 | 1／17 | C | 同上 | linked-fact；生长定义、种苗与全部产物关系登记 |
| `animal.farm` 农场动物 | 14／21 | A | animalDetail／entityFacet | 已纳入总表；已有公共打开与返回 |
| `item.production-machine` 生产机器 | 39／52 | A；制作与获取分别登记 | processing.entityFacet／equipmentDetail | 已纳入总表；40／53设备获取均已核实正向渠道，仍不声称穷尽全游戏渠道 |
| `building.mill` 磨坊 | 1／1 | A | equipment entityFacet／buildingId=Mill | 作为建筑一份身份；不能生成(BC)Mill |
| `monster.definition` 怪物定义 | 49／67 | A | combat.monsters／entityFacet | 已纳入总表及出现摘要 |
| `place.combat-area` 战斗地点／区域 | 12／37 | A，领域专题范围 | combat.locations／entityFacet | 不冒称全地图；与地理地点建立明确关联 |
| `place.fishing-site` 钓点／鱼区 | 31／83 | A，已有公共捕获资料 | fishing-sites／siteDetail／entityFacet | 总表直接用native target；locationId＋locationAreaId关联；进入资料原版29 known／2 partial，Mod42 known／40 partial／1 unknown |
| `rule.combat-operation` 工艺定义 | 17／20 | A | combat.operations／entityFacet | 作为知识条目登记；目标及结果不另算实体 |
| `skill.custom` 已建模自定义技能 | 0／5 | A | combat.skills／entityFacet | 五条均为SNS SpaceCore技能，不代表基础五技能 |
| `profession.base` 原生职业分支 | 30／30 | A，已有公共资料及自然入口 | professions纯模型消费global-conditions.skills/professionEffects | 原生ID0—29；展示技能、等级、前置分支与效果，不改变职业选择 |
| `skill.base` 基础五技能 | 5／5个明确nativeSkillId映射 | E，尚无独立完整技能百科主行 | global-conditions.skills | 配置code到原生ID已明确；完整经验与逐级解锁资料随后补 |

设备目录合计40／53，已经包含上述机器和磨坊。公开O对象、combat.items与生产机器按qualified native ID求并集为1386／3216个公开物品命名空间身份，其中inventory-object1291／3111、world-object95／105；它们之间也有重叠，不用机器数量直接相加。装备、料理、鱼、产物等已经在物品集合内，不可再次累加。当前详情能力为公共1540／3480、model-only55／277；钓点与职业已包含于公共计数，不再另加或列为无桥接。

## 原生分类轴与玩家规则

| 原生筛选依据 | 原版／Mod | 处理原则 |
| --- | ---: | --- |
| Category=-26 | 23／152 | 工匠物品的明确类别口径，不等于全部加工产物 |
| Type=ArtisanGoods | 0／4 | 不能替代Category=-26 |
| Type=Minerals | 53／53 | 与矿物类别口径分别保存 |
| Category属于{-12,-2} | 53／54 | Mod环境与上一集合不同 |
| Type=Arch | 42／49 | 古物；这些记录Category为0，不能只靠Category发现 |
| Category=-74 | 68／295 | 种苗相关类别口径 |
| Type=Seeds；Type=Seed | 52／79；0／132 | 保留原值，未完成语义审计前不暗合并 |
| Category=-4；Type=Fish | 71／155；83／168 | 后者大于当前鱼类专题集合，不能当同一目录 |
| Type=Quest | 18／22 | 任务物品，不是任务实体 |
| Type=Forage | 0／3 | 不能代表全部采集物；完整采集分类仍待定义 |

机器明细`nativeObjectFacets`保留每个原生Type／Category的完整ID集合。当前玩家分类由descriptor明确规则产生，primaryId和角色／标签分别保存；Fish Type不单独证明鱼类，书籍Category=-102、料理饮品等明确角色按合同处理。不从名称或现有表格中文标题判断；该分类不证明采集物等目标全集已建立。

## “所有内容”目标尚缺的类别

以下类别必须留在总目标清单中。数量未知写“待枚举”，不能填写游戏数量0。已有部分物品或条件引用可复用，但未完成整类覆盖。

| 稳定类别 | 目前已有部分 | 待补内容／建议事实所有者 |
| --- | --- | --- |
| `tools.full` 完整工具 | Mod4件冥钢工具 | 普通镐、斧、锄、水壶、鱼竿等完整目录与升级／作用资料；所有者待定 |
| `big-craftables.non-production` 非生产大型物件 | 自动抚摸机及部分生产设备 | 箱子、装饰等完整BC目录；不能以机器目录代替 |
| `furniture.full` 家具 | 2个M类型诅咒假人 | 完整F家具目录和资料；假人不代表家具全集 |
| `buildings.full` 建筑、升级及设施 | 磨坊；动物住房引用；鱼塘方案 | 全建筑原生目录、建造升级和用途；鱼塘方案不是建筑本体 |
| `animals.pets-mounts` 宠物与坐骑 | 未有独立目录 | 原生定义、获取、作用与适用资料 |
| `world.locations` 全地点与地图 | 战斗地点、钓点及地图引用 | 地理实体、子区域、进入与交互信息；地点和鱼区明确关联 |
| `world.npcs` NPC | 友谊、邮件、商店等条件引用 | 人物实体、居住／出现及已有可核实资料 |
| `world.shops` 商店 | 商品、报价和货位规则 | 独立商店目录、营业／地点／经营者资料 |
| `world.festivals` 节日 | 日期及商店条件 | 完整节日目录与活动资料 |
| `world.events` 事件与剧情 | 部分已解锁事件及条件 | 事件实体、触发和影响；开关不代表事件全集 |
| `world.weather` 天气 | 捕获和规划条件 | 类别范围及是否独立主表条目待定，资料按真实规则补 |
| `progress.tasks` 任务／特别订单 | Quest物品、邮件和条件 | 任务原生身份、前置、目标、奖励和领取资料 |
| `progress.skills` 基础技能百科 | 5个明确原生映射、30职业公共资料 | 完整经验、逐级解锁及技能本体百科 |
| `progress.collections` 收集与捐赠 | 古物、矿物等物品身份 | 博物馆／收集规则及记录目录 |
| `progress.bundles` 社区中心／组合 | 未有独立目录 | 组合、需求、替代条件与奖励 |
| `progress.achievements` 成就 | 未有独立目录 | 原生目录与达成条件 |
| `progress.permanent-effects` 书籍／永久能力 | 部分物品与全局开关 | 完整能力规则、获取和实际影响 |
| `rules.recipes` 完整烹饪／制作配方 | 烹饪81／791、设备配方及其他工艺 | 跨域配方目录和学习范围；配方与产物是不同身份 |
| `classification.forage` 全部采集物 | 普通对象基础资料 | 完整可核实分类、出现区域和条件 |
| `classification.consumables` 肥料／鱼饵／钓具／特殊功能物 | 大量普通对象基础资料 | 最终分类与必要专属事实逐项审计 |

以上20类完整新增内容已按用户安排后续建设；本批实现现有已收录实体的总表与查询，不批量创建空领域。各类targetCount／missingIds仍为null，不据当前清单计算总完成率。

## 已修问题与仍有的具体缺口

1. **综合目录已实现。** 原版1540／Mod3480个当前主实体按kind＋原生ID唯一列出，名称、类型、来源、获取／出现、简要说明一表；主类型／来源多选、五字段搜索、完整排序后40分页和列设置保持。点击复用公共详情，不新增第二份正文；品质／口味不拆主行。该批维护与验收仅覆盖 PC Windows Chrome；旧共同窄屏停止维护，独立 H5／微信的实际状态见项目状态。
2. **钓点和职业公共入口已接通。** 钓点复用全季siteDetail，鱼→钓点→鱼沿同一modal历史；职业面板按钮复用公共资料，不改选择。动物、设备已有公共打开与返回，不再列为缺桥接。植物完整模型存在，但旧名称专用植物UI已按用户要求退出；清单不把恢复旧弹框列为待办。
3. **原8项归属分歧已解决。** `Cornucopia_EgglessEgg`、`Cornucopia_Kimchi`、`Cornucopia_PickleSpears`、`Cornucopia_PickledEggs`、`Cornucopia_PickledFish`、`Cornucopia_Sauerkraut`、`Cornucopia_StinkyTofu`、`Cornucopia_Umeboshi`均为AM；同根因181项按明确原生归属声明修正。当前两环境台账归属均known，disagreement与unknown-specific-mod均0；这不替代未知类别的目标全集调查。
4. **Holder已明确为内部支持对象。** `(O)selph.ExtraMachineConfig.Holder`按现役框架证据登记为EMC／technical-placeholder，退出玩家查询目录；原始对象与来源证据保留，单列`internalObjects`，不再占未知Mod问题或玩家物品名额。
5. **原设备6／7项获取缺口已修。** 117汽水机、127无尽财富之雕像、128蘑菇盒子、160完美雕像、246咖啡机、280真正完美的雕像，以及Mod珠宝雕像均为`not-craftable/known`，不再用unavailable混合“不能制作”和“获取未知”。设备channels保留购买、剧情／订单、设施、领取及符合原生资格的遗失补购。珠宝雕像12000齐币；264配方／265成品各20齐钻，费用币种与原生兑换物保持。280首次领取由主机保存、联机全农场共享一次，补购单独按领取资格数与现有数量判断。
6. **获取证据不等于基础详情数量。** 料理ingredientSources仅187／699个键，其中非空182／643，明确空5／56；其他领域还有自己的获取事实。既不能说所有807／2441个公开O对象已具备完整获取／出现，也不能说未在料理来源中登记的物品没有获取方式。
7. **环境集合并非处处包含。** 钓点并集84；原版`Backwoods|`不在Mod83项中。台账分别保留环境存在性，不以Mod集合代替两个环境全集。
8. **派生模式和多产物必须保留正确关系。** `Cornucopia_MungBeans__early`是opaque种植记录ID，明确携带`nativeSeedId=Cornucopia_MungBeans`及`harvestRuleId=early-harvest`；不解析ID后缀。它是同一种苗的提前收获模式；Mod278条种植记录只有277个原生种苗定义。彩椒种苗可有4个原生产物，不能取第一项后遗漏其他产物。

此前原9项partial设备已按原生证据补齐：13熔炉剧情、163木桶农舍升级、182晶球破开器／231太阳能板／90碎骨机订单奖励信、254鸵鸟孵化器岛屿办事处完成剧情、Anvil铁砧／HeavyFurnace重型熔炉精通奖励，学习native原值l 2／null保留；211碎木机原生Price=-1的商店报价由对象基础价500×2核为1000g，条件与原生报价不改。当前设备known40／53、partial与unknown均0，不代表全游戏全部获取渠道已穷尽。制作状态仍为原版recipe30／not-craftable9／construction1，Mod42／10／1。前批known31／44＋partial9／9仅保留其当时执行身份。

2026-11-06批次已确认苏珊制作技巧事件1000083仅改变Keg／Cask／Preserves Jar的制作材料，平衡机制独立覆盖19设备。该批在料理12为发酵法事件5407917按任意玩家完成显式提供348原味Edibility20→60及四品质两态，普通50／22→150／67，非空preserve果酒保持原水果规则；原版布料428提供普通470g及牧场主564／工匠658，Mod权威价格不重复。上述数字保持[原批实现与复审](../review/comprehensive-catalogue-2026-11-06.md)的执行身份。当前料理13继续消费这些已证规则，guide_context价格通道只投影四个真实价格字段，食用规则留在料理，不恢复生产关系大表；C9的局部开关与实际内容验证见[现有实体详情完善](../review/entity-detail-completeness-2026-11-07.md)。

## 分批推进与验收

| 优先级 | 工作 | 完成标准 |
| --- | --- | --- |
| 已完成 P0 | 综合目录身份、分类与摘要合同 | 同ID跨域一份、同名不同ID保留；沿用已核实归属，来源与获取分列 |
| 已完成 P0 | 综合模块接入现有动物／设备／钓点／职业公共桥接 | 已有实体入口直接复用；当前总表关闭／返回已保持查询状态 |
| 已完成 P0 | 综合入口与单总表 | 完整目录搜索、类型／来源筛选、稳定排序分页；当前其他模块偏好不裁剪集合 |
| P1 | 普通对象的分类、获取及专属事实 | 逐类定义必需字段，明确已知／未核实／不适用；不凭能开详情标完整 |
| P1 | 完整工具、建筑、家具、NPC、任务及地点等 | 先提供原生目标全集及所有者，再逐ID核缺失与多余，不以总数相等代替集合相等 |
| P2 | 剩余进程／世界／规则知识项 | 明确独立实体或附属专题，再补完整事实与调用 |

阶段顺序不缩减“所有内容”总目标。主表不按星级和口味拆物品；同口味各品质在详情合并、不同原料口味在详情选择。数值最多一位小数，原始计算精度保持。公共物品详情中已退出的反向料理用途、跨路线生产／加工关系、物品区域掉落和弹药大表不作为待恢复功能；料理原料反查等主模块继续保留。

2026-11-06综合图鉴批次曾完成原版／Mod×file／HTTP×PC／390触摸八身份：新目录48＋首页48有效用例、5图root实看、独立13环境全量目录、8种关联实体实际名称点击，以及共享详情40原预算和新目录40预登记预算。这些手机及PC结果保持[原批次验收](../review/comprehensive-catalogue-2026-11-06.md)身份，不改写为本次新测。C9的112项PC功能、36项生命周期、两目标各40性能样本及完整内容复查见[本轮验收](../review/entity-detail-completeness-2026-11-07.md)；旧共同窄屏不在该批维护范围。目录枚举与产品交互分别验证，不把维护台账通过冒称浏览器验收。20类全集未知和具体资料缺口继续按本清单推进。

## 更新方法

```powershell
$coverageReceipt = '<本次已经接受的交付回执路径>'
$coverageAuditDate = 'YYYY-MM-DD' # 替换为本次实际核对日期
$coverageBuild = (Get-Content -LiteralPath $coverageReceipt -Raw | ConvertFrom-Json).buildRoot
py -3.12 -B -X utf8 tools/checks/entity_coverage_inventory.py --acceptance-receipt $coverageReceipt --build-root $coverageBuild --index index.html --output outputs/checks/current/entity-coverage-inventory.json --audit-date $coverageAuditDate
py -3.12 -B -X utf8 tests/integration/check_entity_coverage_inventory.py --inventory outputs/checks/current/entity-coverage-inventory.json --acceptance-receipt $coverageReceipt --build-root $coverageBuild --index index.html --output outputs/checks/current/entity-coverage-validation.json
```

此为更新操作模板，回执和核对日期必须替换为本次实际值；执行结果见对应机器回执。后续仅在新一轮正式回执接受后更新对应回执参数，不能对开发候选执行。工具只接受显式回执指向的构建、当前schema和正式index；正式字节须等于功能基准，两baseline gzip实际解压须等于相应完整bundle。设备读取`profile-bundle.assemblies.processing.inputs["data:processing-equipment-data"].text`的结构化JSON，不从HTML反推。基础职业通过已声明纯模型生成，nativeSkillId直接来自现役技能契约，不解析中文或按数组位置补技能ID。

schema4 命令的最近已记录执行见对应验收记录；文档整理不重新执行该数据核验。桥入口为[entity_descriptions.cjs](../../tools/checks/entity_descriptions.cjs)，由生成器一次调用，不产生额外持久结果；职业纯契约也从同一接受bundle的显式资源读取。独立checker另外重建原生集合、逐项核对nativeType/Category、roleIds、sceneObject的原生角色／说明／出现证据及raw/public/inventory/world/internal分轴、植物双身份和类型／种苗brief精确语义、种苗seedItem及typed获取方法、BC物品与设备详情目标、植物linked-fact、多产物、权威元数据、职业与钓点公共目标、两种怪物生成关联、设备学习／报价证据、归属及获取状态。

输入批次或覆盖定义变化时，在同用途文件原位更新机器清单，并同步本页的类别、缺口与快照归属；旧数字只在当次 review 保留执行身份。比较输入由当前接受回执声明，不为本清单额外保存旧产物；core／mobile／tooling 等现役树按真实消费者保护。此工具不复制进产品、不改变规则或偏好，不自动提交、推送或发布。
