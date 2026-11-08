# 加工图鉴与设备显示契约

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

加工图鉴复用现役设备多选、语义列与共享 Atlas 视图。设备、路线、原料类型和状态使用原生 ID，显示名只用于呈现、文本搜索和名称排序。设备资料当前 schema4，鱼类加工事实 schema3；加工偏好、列与应用出口见[鱼类及加工状态](fish-processing-state.md)，动物偏好见[动物合同](animal-state.md)。本页约束 PC 及其共享代码，独立手机不继承这些页面实例或偏好。

## 有效目录与默认范围

鱼类和动物图鉴的领域`catalogue`必须提供`defaultScope`：`environmentKey`为明确的已选内容包原生ID组合签名，有效目录为非空字符串，完整状态目录明确为`null`；`defaultDeviceIdsByKind`和`supportedDeviceIdsByKind`按`all`及每个当前原料类型ID给出有序、不重复的设备ID数组。默认设备必须属于该类型的支持集合。支持性由当前有效环境、该类型全部原料的完整路线确定，不读取来源筛选、搜索、品质或当前页。领域拥有目录与默认顺序，shared只验证并消费协议。

鱼类`fish`显示为“鱼”。默认顺序为：鱼采用`FishSmoker`、`Cornucopia_DeluxeSmoker`、`BaitMaker`、`19`、`15`；鱼卵仅`15`；鱼塘副产物采用`15`、`Cornucopia_DeluxeSmoker`、`Cornucopia_CompactMill`；`all`为上述三个类型默认的有序并集。每个类型去除本环境全部原料均不支持的设备。动物采用当前目录的单步设备顺序并按类型支持集合过滤。其它真实设备和多步路线仍可通过同一个设备选择器手动选择。

Atlas规范状态提供必需输出`contextId:null|string`和`contextKind:string`。只有有效环境或类型改变才重置设备选择、矩阵列顺序及显隐；同范围重新激活、刷新和合法保存恢复保持用户设置。来源、搜索、品质、比较依据和路线表设置不引起默认重置。父级状态及存储使用完整目录，其环境值明确为`null`，不能伪装成当前有效环境；它保留当前范围标记，类型变动使该标记失效，由下一次有效规范化应用正确默认。View在首次激活或环境标记改变时提交一次有效规范状态，记录实际当前范围，避免被动显示默认后返回原环境时误恢复过期范围的自选设备。父级鱼类／动物偏好使用各自现役状态合同，产品不恢复旧结构。

共享View以有效目录规范化其当前状态和提交；应用投影使用同一个有效目录。提交保留父级完整规范状态中不属于当前有效来源目录的合法原生来源ID，当前行筛选仍仅使用有效来源目录，防止被动范围提交或局部筛选操作清除其它来源的合法偏好。设备选择改变时，新选设备加入可见列；已选但被手动隐藏的列仍可用“显示已选设备”恢复。“隐藏无用设备”按当前完整筛选结果中的适用路线计算，不只检查分页DOM，也不反过来改变默认范围。对照表及其列设置只提供已选设备；手动隐藏的已选设备仍可在设置中恢复。当前投影的列操作按明确原生ID范围合并回完整保存顺序与可见集合，不清空未选设备的合法设置。

## 作物规划与设备图鉴

作物种植收益与加工收益对比使用同一设备选择状态和现役picker，提供全选、仅单步、仅多步和清空；直接出售不作为单步加工。加工收益对比仅计算、投影所选设备列，最优列也按已选方式计算，直卖基准列继续独立展示。完整目录保留在状态层；视图按当前语义定义拆装原生列ID对应的表头、单元格和列宽节点，列设置也仅提供当前投影的列。拆下的视图节点按ID缓存，重选时复用；用户对未选列的顺序和显隐设置保留。未选列的保存排序不作为当前排序入口，显示采用最优列默认排序，重选后恢复该合法排序。显示已选和隐藏无用动作消费应用返回的选中设备与当前结果支持集合。行排序、领域计算和原生身份不从表头或DOM恢复。

设备图鉴默认列顺序为设备、来源、制作／建造材料，随后为其它已有列；同版本的合法手动列设置继续按现役规范保存。HTML加工收益对比采用“所选方式最优”标题；静态Markdown仍展示全部方式计算结果，保持“全部方式最优”标题。领域特有计算、配方步骤和品质顺序保持原负责人。

## 设备图鉴的完整生产目录

设备图鉴的资料范围包含独立生产模型的蜂房、史莱姆压蛋器及孵化设备，不仅是三类出售路线所用设备。目录以本环境 `Data/Machines` 的原生设备ID定位 `Data/BigCraftables` 真实实体，并保留已有建筑设备 `Mill`。资料目录与加工收益路线是不同范围；储物、装饰等非生产实体不据此进入设备目录。

`data.processing_equipment.catalogue_domains` 属于证据与数据适配层，输入当前 `profile`、完整 machines／big_craftables 和已有 `route_domains`，输出每个真实生产设备的稳定ID与用途数组。已有路线用途保留；无出售路线的蜂房、种子生产器、蘑菇树桩明确归 `crops`，普通／鸵鸟／史莱姆孵化器与史莱姆压蛋器归 `animals`，虫箱归 `fish`；其余设备使用明确用途 `resources`，显示“其他生产”。用途是资料分类，不代表该领域已有收益计算。现役 `schemaVersion:4` 的 equipment 数据中 `domains` 合法枚举为 `crops/animals/fish/resources`，不改变偏好结构或读旧数据。

`Data/Machines` 中无法定位实体的目标默认失败。唯一明确排除的是 Mod 环境原生ID `FlashShifter.StardewValleyExpandedCP_Butter_Churner`：当前只剩机器补丁目标，`Data/BigCraftables` 无实体，不能制造一台不存在的设备或按相似名称关联到 Cornucopia 搅乳器。未知缺失不得静默跳过。

制作配方仍按原生输出ID定位，普通及设备材料分别按 `(O)`／`(BC)` ID读取当前资产；设备作为材料时不再受作物路线的机器名称目录限制。学习条件仅解释已核实技能及现役明确来源，`null`、空值或无法直接解释的原生条件明确保持未知，不推断为初始免费解锁。无配方设备仍可显示原生商店条目和缺证限制。Python适配生产结构化事实，processing应用和设备视图只消费用途、配方与来源。

设备事实4的`craftingStatus`仅为recipe／construction／not-craftable，分别表达普通制作、建筑建造及无普通制作配方；`acquisition.coverage`的known／partial／unknown与结构化channels独立表达获取，不从有无配方推断未知。view不再重复“获取方式已知”占位，已由实际recipe／construction／offer完整解释的同原生渠道按typed ID去重，额外渠道和真实未核实条件继续保留。`sourceRefs`供维护核查，不把路径、商店条目ID或原始条件代码当作玩家正文。

公共`entityFacet(reference,conditions,preview)`和自然设备专题复用同一纯`equipmentPreview(id,preview)`，默认基础材料，局部开关只选择当前一套合法配方，不删完整recipes／recipeVariants。投影不输出顶层controls；每个recipe明确提供自身controls数组，公共facet9直接放入对应device-recipe章节的section.controls。自然设备详情在该recipe内部、学习／产出之后及材料之前呈现同一控件，不显示试算框、标题、说明或conditionLabel重述；控件无description。不适用时recipe.controls为空，不添加无效苏珊开关。SVE 已证设备的平衡材料独立适用；Keg／Cask／Preserves Jar 在苏珊事件后另有明确覆盖，完整原生合法组合全部保留。先Craftables后Susan的原生顺序、四字段condition及2／4组合详见[局部条件合同](conditional-detail-controls.md)。新开默认false，当前会话的材料往返保留局部preview／滚动／焦点，公共详情按section ID加control ID、自然详情按recipe ID加previewKey恢复原控件；关闭清除；不修改游戏配置、全局条件或equipment表格设置。

## 加工原料详情的现役接口

三类加工图鉴的`name`列统一显示“原料”，身份、排序与当前合法列配置保持。所有原料名按显式原生itemId、quality和preserve转为同一qualified物品引用，通过公共详情打开；不恢复plant专属跨页名称路由或“种植资料”按钮。独立报告复用只读隐藏index宿主与同一详情服务，hash不变；明确加工路线仍使用其专题，详见[实体详情](entity-details.md)。

动物／鱼类加工应用向共享Atlas提供显式原料引用元数据，保留原生itemId／quality／preserve；它是当前行到所有者的呈现输入，不是另一套原料专属公开 API。owner按明确命名空间生成普通物品Reference，保留真实风味和品质，不按kind或首条来源鱼猜身份；label仅显示，不进入存储或承担关联。

共享Atlas在分组时完整保留显式引用，由owner注入onInputDetail／getDetailActions。矩阵和路线视图的原料按钮进入公共物品详情，设备金额／路线按钮保留明确专题。鱼卵按当前preserve指向真实来源鱼，不带出其他风味；同口味合法品质合并，完整加工矩阵继续由主模块提供。父子专题交接及公共单modal历史按现役所有者恢复滚动、精确触发位置与最终焦点，停用／释放取消迟到返回。

建筑附带设施与制作状态分开。原生设备101的craftingStatus为not-craftable，结构化location-fixture获取渠道说明大鸡舍／豪华鸡舍自带孵化器；证据为Data/Buildings中Big Coop／Deluxe Coop的IndoorItems均含Default_Incubator、ItemId=(BC)101及Indestructible=true。制作状态与获取渠道分别由当前明确字段表达，不能由无配方推定获取未知或初始可制作。

## 鱼类加工带原料名称的显示合同

鱼类加工事实使用唯一 schema3。`objects[id].flavorName`为`null`或`{sourceKey:string,template:string,overrides:{[preservedItemId]:string},trimFishSuffix:boolean}`，无单位；`null`表示该原生物品没有此显示规则。模板来自当前环境`Strings/Objects.zh-CN`的原生`*_Flavored_Name`，按已由ID定位的物品选择；覆盖按原生保留物品ID读取。规则依据稳定证据`game.object`的`GetObjectDisplayName`，鱼卵与腌鱼籽的通用模板按原生规则去除原料显示名末尾的“鱼”，特定原料覆盖不执行该通用处理。

每步必须提供`inputQuality:0|1|2|4`（投入品质），以及`inputPreserve:null|string`及`preserve:null|string`，分别表示投入物与产出物的原生保留原料ID，无单位；`null`为无保留原料。来自原始输入和有限机器遍历逐步状态，不从名称或格式化配方反推。所有保留ID必须定位到同一事实包的`objects`。浏览器以`itemId+preserve`获取名称，输入中间产物、成品列、配方、详情与产品焦点共用这一名称；原生ID、路线身份、金额、品质和数量公式不改变。模板字符串仅用于显示与文本搜索，不承担实体身份。实际消费者为鱼类加工model及共享加工详情，适用于原版、全部Mod和内容投影后的当前加工记录。

三类路线的“产物明细”展示从结构化首步投入名称和每步产出名称构成连续路径`A → B → C`，不解析旧recipe文字或按同名去重。相邻步骤的原生投入／产出、品质和保留原料状态必须连续；每原料产物数量仍在产物列展示，各步单批数量与辅料在共用详情完整保留。

## 产物标签与矩阵呈现

产物结构的label仍为原名称，quality仍为原生0/1/2/4；shared atlas view的纯productLabel只在呈现时组合“名称（品质）”，三加工图鉴及路线专题共用。数量／副产物注单独保留，公共ItemDetails引用仍使用原id/quality/preserve，不解析显示名称。作物方式对照的金额按钮与动物／鱼类共用atlas-recipe/processing-matrix-recipe，表格共用atlas-matrix；不复制CSS、不改变任何比较金额或排序规则。当次呈现变更的实际执行见[历史验收](../review/processing-product-matrix-presentation-2026-10-31.md)，当前规则以本页为准。
