# 现有实体的详情内容合同

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

本合同覆盖当前已收录实体的自身属性、作用、操作与必要获取信息，不表示后续全部类别已经收录。详情依旧由既有领域提供，公共物品服务组合，综合图鉴只查询描述和调用公共详情。不恢复反向料理用途、全部生产关系、通用锻造、物品区域掉落或弹药大表。

## 数据与依赖

- `data/item_details.py` 是普通对象事实的证据适配器，读取现役原生对象、制作配方、商店和明确语义证据，只输出现有对象ID。料理数据通过 `itemFacts: {items}` 交付这些事实。每个 effect 提供必需的 `scope:{requires,excludes}` 原生内容包依赖，原版、完整 Mod 和部分 Mod 都按同一规则投影。`web/pc/features/items/facts.js` 纯消费该显式载荷，投影自身作用、基础售价、自己的制作和采购。它不反向读取料理应用或领域，不根据食材集合限定普通对象覆盖，不枚举消耗该物品的所有配方。
- 普通对象价格明确为基础售价，不假称已包含全部职业效果。已存在食用、鱼类等权威售价章节时，按结构化章节身份或明确的 `priceItemIds` 原生ID数组退出同义基础价章节；本体制作章节用 `nativeRecipeId` 精确合并；不用中文标题判重。未知售价／效果保持未知，禁止把未收录推断为无作用。
- 古物的鉴定指南在同一售价区提供 `event:artifactGuide` 局部开关；原生baseSalePrice不变，显示“未计职业”的事件后售价。料理应用显式调用现役公开纯 `FishPondModel.salePrice` 的Object规则，不重复乘3公式，不读取鱼塘状态。料理CONTROLLERS显式注册该已有资源依赖。
- 鱼类增加 `catchProfile`：原生捕获方式、难度、运动模式、基础体长参数（英寸）及来源；null表示未收录，不将原生参数误称所有情况下的绝对体长。钓点入口通过公开 `location_entry_fields(package, profile)`（每个原生地图含entryText、entrySourceRefs和明确entryStatus known／unknown） 以原生map ID关联，进入信息与战斗限定地点集合分离。
- 设备资料4增加 `operation`，表达摘要、输入、消耗和限制。数据适配消费原生机器／建筑定义，应用只显示短信息，不铺全部加工路线矩阵。
- 战斗数据14／规则11保留怪物 `behaviorRules`，每条 `{id,kind,text,sourceRefs}`，kind限movement/attack/protection/defeat，规则以原生类方法和明确分支复合标识。`data/combat_monster_behaviors.py` 消费现役规则源。服饰只显示其原生适用特征，false与null区分；技能逐级显示已收录经验曲线，累计含义必须有消费者证据。技能经验来源以必需的 nullable `experienceDetails` 提供独立详情，区分动作基础奖励、成功追加、阅读、起步及不授予本技能经验的动作；身份、字段、来源和私有详情生命周期见[技能经验来源详情](combat-inputs.md#技能经验来源详情)。
- 已在战斗物品闭包中的自动采集器 `(BC)165` 和自动抚摸机 `(BC)272` 不扩展设备目录。其 `placementEffect` 为null或 `{id,text,sourceRefs}`，由原生BigCraftables与FarmAnimal现役语义证据适配，公共物品详情显示“放置用途”；它与随身携带效果分开，不把放置设备误写成携带生效。
- 稻类近水机制使用 `game.crop-paddy` 和 `game.hoe-dirt-paddy` 的有限原生成员证据，由种植条件适配器消费。补采按当前声明的游戏程序集版本核对。
- 场景矿点复用 `game.mine-shaft` 的生成成员。`data/item_details.py` 读取 `game.volcano-resource-generation` 中 VolcanoDungeon 的 GenerateEntities／createStone／chooseStoneTypeIndexOnly，提供已收录火山矿点的典型区域。
- `data/item_details.py` 通过 `game.island-resource-generation` 读取 IslandWest.DayUpdate／spawnObjects 和 IslandNorth.DayUpdate／digSiteUpdate／isTileOpenForDigSiteStone，提供贻贝矿点与挖掘场语境，同一证据中的 IslandWest.checkAction 提供贝啼任务交付语境。`game.forest-gold-pot` 的 Forest.DayUpdate 提供金币罐的出现及移除条件。版本与证据路径见[公共证据清单](../../data_sources/evidence.json)。
- `detail.content.map-connections` 由[公共证据清单](../../data_sources/evidence.json)的 `entity-context` 集合登记，指向 `locations/connections.json`。它按原生 location ID 保留已收录钓点自身及指向它们的 Warp／Doors／Action 连接，从 Data/Locations 的 CreateOnLoad.MapPath 与 Content Patcher 的 Load Target／When 取得。`data/fishing_access.py` 读取有限静态连接并复用公开地点进入事实；解锁条件与相邻关系分别核对。
- 同一集合登记 `asset.game:Data/Quests`、`asset.game:Data/Quests.zh-CN` 及订单、交换、事件等有限证据。`data/item_details.py` 按原生 item ID 提取已收录任务物品的语境。明确修改任务的 Content Patcher 内容按原生 quest ID 与内容依赖投影，包括 SVE 的任务 100 斧头位置；部分 Mod 选择仍须得到对应合法分支。集合中的声明记录版本、文件和真实消费者，只覆盖相应静态证据。

## 公共详情与选择

公共 facet 的 preview 包含必需布尔值 `paddyWatered`，默认false，仅适用稻类显示。它与生长肥料、农业学家共同进入既有Python规则生成的结果，控件和唯一成熟结果仍在同一种植区域。局部选择不持久化，不改变全局条件。参与计算的资料按当前字段读取。

本批新增的详情表格用 `rows.columnKinds` 明确每列 `text`／`number`／`enum`，长度与columns相等。公共视图只按该声明排版，新材料名称左对齐、数量右对齐并使用等宽数字；不从中文列名、DOM或格式化数字判断列语义。既有表格的全面视觉统一仍按UI规范专项维护。

价格与职责的唯一所有权：肥料自身作用统一由普通物品事实提供，作物应用退出原3项生长肥料详情章节，种植计算及原位控件仍消费作物肥料模型。原生模板基础售价只用于未附加preserve的原物品，不能当作花蜜等已选口味价格。花蜜来源明确声明priceItemIds；鱼卵已有Cooking同口味全品质价时不再显示第二售价章节。

种植产物表采用facet内部明确单元格 `{type:'item-price',itemId,quality,preserve,amount}`，amount为g/份的有限非负数或null；它不是展示文字或位置推导。公共组合按当前物品、口味、原生品质的已有售价覆盖去重，将其正规化为最终primitive数值；被上方价表覆盖的单元格留空，整列已覆盖才退出该列，保留其它收获物及无其它价源的咖啡豆价格。列索引仅用于保持矩形布局，不承担业务判断。视图仍只接最终primitive／inline，未增加第二套价格公式。

设备自身operation保留操作、投入、燃料、放置及真实机制；退出本批误加的笼统“基础加工时间”数值：具体用时属于设备与配方／原料关系，不能只读OutputRules默认值忽略ReadyTimeModifiers。孵化职业减半、烘干架室内加倍按已证原生modifier给出自身机制短事实，不新增另一套时间计算器或全量配方表。

加工物的合法口味不等于已具备该口味的本体内容。鱼类／动物公共itemFacet对已由自身原生加工路由提供、但没有独立食用价段的输出，复用现役加工模型的每份成品售价，提供 `processing-product-price`；`priceItemIds` 明确原生物品身份，行只包含所选preserve的全部合法品质，不列其它口味或生产关系。价格格复用 `{type:'item-price',itemId,quality,preserve,amount}` 身份，amount单位g/份；公共组合优先保留已有Cooking权威售价，否则按metadataOwnerOrder仅取一个加工owner，不根据中文标签或路线顺序判重。原生CopyPrice允许SmokedCheese同一NutCheese preserve继承不同内部原料价；这种已证不能唯一确定的情况给amount:null及简短变价事实，不任挑一路价格或列完整路线。同身份不同非null金额仍须报错。鱼类复用原有加工单位价计算，动物复用现役Model.price，领域不复制职业／事件公式，也不从总回款反推单位价格。

animal-data每route新增必需nullable preserve，取最后一步的原生preserve；每steps成员也保留必需nullable preserve。消费者严格使用这两个字段，相关测试直接构造当前结构，不读取缺字段形式；原有数字、实体ID和路线次序保持。这样不同原料的腌蛋／熏蛋能按真实口味区分，不能凭成品模板名或原料显示名恢复口味。

首次仅给 `{id}` 且存在口味时，公共模型先按既有metadataOwnerOrder选择有变体的权威提供者，再在其实际支持的口味内按原生ID确定默认，优先普通品质原味，再普通品质的确定原生ID顺序。其它提供者仍可补充明确变体，已知次级形态不覆盖权威默认。其它领域已明确支持所选变体时，单个提供者的未收录提示不重复显示；显式无效选择仍保留提示。公共查询先取得变体目录，再以选中变体的明确品质／preserve请求各领域，显示该口味全部合法品质。显式无效variant、quality或preserve不回退成其它口味；未知与尚未选择不混淆。全部领域和独立报告走同一公共实现。

## 内容完整性与证据

实体 `ready` 只表示身份已知。内容完善度分别检查：必需自身事实、作用／操作、适用限制、制作／获取证据及显式未知。不能用空sections与生产者互相比对认定完善。检查覆盖钓饵、鱼具、肥料、书籍、常见功能物品和资源，以及鱼类、设备、钓点、服饰、技能和怪物。自动采集器165虽已在原始捕获中，但此前被组合闭包裁去；新增真实放置作用消费者后恢复这一明确原生实体，预期综合主集合较基线每环境仅新增该一行。其余原生集合保持，不能顺带铺开新类别。缺证据须在维护检查中列出，不填充通用空话。

实现、交付和检查范围以[当前状态](../status.md)及[对应执行计划](../plans/entity-detail-completeness-2026-11-07.md)区分，本页不据合同登记声明已经验收。

实际产物全量扫描进一步补查当前已收录的特殊物品与两种诅咒假人。仅适配已有原生物品的自身用途、捐赠／交换／订单、事件或放置机制，不新增任务、家具等全集；缺乏实际消费者的保留定义不得凭同名建立身份关联。新源只允许同版本必要成员或有限静态资产，先登记真实消费者再接入。

为875灵外质与876五彩胶冻，有限内容包追加三个原版资产：`detail.content.vanilla-special-orders`（vanilla-special-orders.json）、`detail.content.vanilla-special-order-strings`（vanilla-special-order-strings.json）、`detail.content.vanilla-special-order-strings.zh-CN`（vanilla-special-order-strings.zh-CN.json）。来源分别为Data/SpecialOrders及Strings/SpecialOrderStrings的原文／中文；游戏版本1.6.15.24356、profile仅vanilla、真实消费者 `data/item_details.py`。仅以目标物品ID和order ID建立已收录物品的订单语境，现役CP修改须单独匹配明确依赖，不把原版资产误称完整Mod结果。

原生物品交换新增 `game.npc-item-exchange` → `game/NpcItemExchange.cs`，只保留NPC.tryToReceiveActiveObject一个当前成员，消费者 `data/item_details.py`。71、864—870、897等按该成员真实原生item ID、NPC ID及quest/mail规则提取自身交付／交换用途，不从显示名反查，不串联同名P类型。

effect的每个fact直接使用当前必需nullable `itemId`：null表示普通数值／文本；非null必须是已知原生item ID，此时value是展示标签、unit为null，公共投影在原value位置生成既有inline链接。交换所得物品因此只显示一次，不追加第二组材料按钮，也不根据显示文字定位实体。`itemFacts` 校验每条记录的完整字段。

普通对象的 `rewards` 每条记录使用必需 `quantityOptions: nonempty integer[]`，单位为件，不允许null或旧 `count` 字段。固定奖励为单元素正整数数组；原生 `AddItem` 随机数量保留完整非负整数候选及原顺序，重复值保留原权重，0表示本次可能不发放物品。候选必须至少包含一个正值；全0来源不生成有产出的奖励记录，严格入口也拒绝全0奖励。已知物品的数量表达无法解析时明确失败，不按1件兜底；原生命令合法省略数量的明确默认1单独识别。原生记录ID和物品ID构成奖励身份，数量和采集结果不参与身份。公共详情消费候选计算显示固定数或最小～最大范围，含0时补充“可能没有奖励”，不把区间等同于每个整数等概率。料理外层获取记录的既有 `count/maxCount` 只保存由这些候选派生的显示范围，完整候选及重复权重由itemFacts保留。范围恢复修正了先前将已抽中数量或未解析Random表达当固定1件的错误，不改变原生候选与规则条件。

原生交换接收对象还依赖Kent／Gus／Sandy／George／Wizard／Willy的Characters/Dialogue资产中的 `accept_864` 至 `accept_869` 键，有限包以 `detail.content.vanilla-item-exchange-dialogue` → `vanilla-item-exchange-dialogue.json` 保留这些原文／中文键与原生asset身份，消费者仍为 `data/item_details.py`，不存NPC全集。870终点实际由IslandWest.checkAction处理，因此在现役 `game.island-resource-generation` 追加这一个真实成员（共六个），不把它误套为NPC通用加一交换规则。

黄金浮漂是沙漠节第3日的当日交付挑战道具，新增窄源 `game.desert-festival-fishing-quest` → `game/DesertFestivalFishingQuest.cs`，保留同版本DesertFestival.answerDialogueAction／customQuestCompleteBehavior两个真实成员并联用现役FishingRod宝箱规则，消费者 `data/item_details.py`。quest98765、当天期限和30三花蛋奖励取自原生代码，不从中文对白反推；没有普通商店购买或永久浮漂外观解锁规则，不添加这类推测功能。

742手镯以 `detail.content.vanilla-event-item-context` → `vanilla-event-item-context.json` 保留Beach原生event13的英文／中文两条完整事件记录（asset、locale、eventId、eventKey、script）；同版本窄语义 `game.event-item-context` → `game/Event.ItemContext.cs` 保留Event.setUpPlayerControlSequence／receiveActionPress／DefaultCommands.AddObject，真实消费者 `data/item_details.py`。这些成员区分事件内的临时props、纯展示sprite和真正发放库存物品。addObject末位是layerDepth，不能按数量理解，Mod帽／戒指剧情展示不被误报为获取渠道；只说明已证自身使用或裁缝输入，不恢复全部用途关系表。

两种已收录 `(M)CursedMannequinFemale`／`(M)CursedMannequinMale` 的 `placementEffect` 同样是实际放置效果。装备证据包新增 `combat.equipment.semantic.Mannequin` → `equipment/semantic/Mannequin.Placement.cs`，同版本，消费者 `data/combat_equipment.py`；保留Mannequin.placementAction／checkForAction／performObjectDropInAction／performToolAction／DayUpdate，以及Farmer.dayupdate中完整的诅咒假人换衣guard和17行分支。只补两实体的装配、交互、夜间和解除诅咒机制，不扩家具目录；这些真实游戏分支不是旧用户数据兼容。

加工物不保证都存在于 Cooking detailItems，完整性检查不能只遍历该集合。鱼／动物itemFacet复用现役加工价格模型，为其支持的当前原生口味提供 `processing-product-price`：priceItemIds仅当前物品ID，每行一个明确item-price单元，合并合法品质；不重建全路线表。公共组合先扣除Cooking已覆盖的原生品质／口味，再按既有metadataOwnerOrder保留一份同身份售价；跨提供者同身份金额冲突直接失败。表格与当前详情共用同一价格规则，不用模板基价替代派生口味，也不从格式化金额反算单位价。

加工自身售价的剩余品质行汇入同一权威章节，不能因鱼／动物提供者品质覆盖不同拆成两张同口味表；按原生quality排序。当前章节行合同为enum名称及明确item-price数值两个语义列，格式契约只用于布局，原生物品／口味／品质仍由price单元定位。

技能详情的原始长说明在证据记录中保留；公共entityFacet用已有结构化技能资料、逐级解锁、经验和职业分支呈现，不再在顶部复制该完整原文。原文中的内部物品ID不进入玩家正文，原生ID继续作为链接身份。其它实体说明不改变。

鱼类加工的每个 input、route 和 step必须具有明确的原生品质及nullable preserve，所有物品／口味／设备ID必须在本次事实中存在。第一步输入状态必须等于input，步骤首尾连续，最后一步输出状态必须等于route；在应用建立时一次校验，不能等到加工表展开才校验。原生显式null表示无口味；缺字段不是原味，界面查询可省略的reference选择也不改变数据事实的必需性。

普通作物的current growth／agriculturistGrowth必须完整覆盖当前有效肥料；原生paddy作物还必须完整覆盖两张近水表，成熟天数和复收字段必须有效。木本不适用作物生长表仍合法，普通作物缺行或缺肥料则失败，不能回退基础成熟并隐藏控件。数据仍由现役Python规则生成，前端不新增生长算式。

鱼塘已证产物即使不是机器加工口味，也必须有对应自身内容。月光水母产出的原味果酱344／quality0／preserve:null复用现役Pond.salePrice及原生reward.salePrice，作为同一processing-product-price短价表提供；只覆盖已证当前鱼塘状态，并明确priceItemIds，不凭模板给Cooking扩充无来源形态。已有Cooking价格仍由公共组合优先合并，不恢复生产关系表。

共同ItemDetails客户端的停用和释放由六页各自page生命周期唯一拥有：onDeactivate取消本页共同详情，onDispose释放其客户端监听、provider及本地视图。鱼类runtime收回子详情／加工视图重复持有的deactivate/dispose职责，子视图只释放自身资源；原有切换页签取消、全局刷新和显式实体导航行为保留。沿用page-lifecycle和共同client，不增加新框架；本合同的运行验收范围为 PC Windows Chrome。

公共 facet 的严格范围：item-price只允许提供者rows内部，facts／paragraphs／获取三列必须为primitive或inline；两类links统一支持当前kind、原生ID、非空显示label，仅item可带同ID的明确variant引用，related不允许ignored override。视图仍只消费正规化显示结果，不新增兼容分支。

料理资料的原料 slot统一带必需nullable requiredItemId：已由原生声明或当前机器case绑定的指定物品填原生(O)ID；Category／ContextTags等泛化谓词为null。与原生候选身份一致，当前内容投影可使候选为空，但不能改写要求的身份或从候选数量猜指定物品。展示仅指定物品的一次原位链接，泛化要求保留类别与数量；退出全候选链接云。

星之果实434用increase-maximum动作表达永久最大体力+34，再用现役restore-full恢复至新上限，生命恢复0；不按普通Edibility返回250。动作amount为正整数体力点、permanent严格true，引用现役rules/consumption内真实Farmer.doneEating IL，不新增重复同源C#材料。效果比较指纹纳入amount／permanent，不读取存档当前体力。

原生machine acquisition的condition必需inputRequirement={itemId:null|原生(O)ID,tags:string[]}，直接保留trigger.RequiredItemId／RequiredTags，不用输出名称或展示标签猜原料。它参与未解析来源的短信息和结构化归组键；等价展示可以合并但原native acquisition IDs与数据记录全部保留。缺少必需字段直接失败，不读旧结构。

下列物品用途由现役 itemFacts 提供：CalicoEgg的原生TradeItemId货币用途、TroutDerbyTag的捕获条件及每次兑奖消耗1个、StardropTea的每日／每周赠礼次数例外、SVE原生Golden_Key的指定牢房事件用途与条件。单位沿现役facts明确表达，数量为件，条件与用途为文本；没有确证的概率、好感数值或获取路径留空，不补造数值。事件与原生方法由证据适配层读取并守卫，领域层不读取文件；不建立商店、NPC、任务、奖励全集或反向关系表。未证实的24个原生物品额外使用／交付规则留在限制台账，不能把仅有售价等同于功能已核实。

Mill 获取的 related 链接只含原生 kind/id/label；item 链接可携带同 ID 的明确品质／口味 reference。两类关系都严格校验当前 kind、原生 ID 与非空 label，related 不能带被忽略的 override。链接修正不改变机器、物品、输入、数量、价格或来源身份。

