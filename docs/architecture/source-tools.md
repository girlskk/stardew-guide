# 采集工具的输入与落点

> 类型：架构合同；适用：数据采集与生产工具；状态：现役。

采集工具位于 `tools/sources/`，从明确安装目录或导出输入取得声明范围内的事实；普通构建不调用采集工具。原生来源和真实消费者见[维护清单](maintenance-inventory.md#来源与真实消费者)，安装和预检见[开发环境](../development/setup.md)。来源升级与结构迁移分别实施，采集不自动成为可接受的新快照。

## XNB 解包

导航、料理、设备、动物等图标采集入口共用 `tools/sources/native_textures.py` 读取原生 XNB 与已导出纹理。各领域命令维护选取的原生 ID、矩形及输出清单，纹理读取模块只承担解码、路径和图像序列化。

`tools/sources/unpack_vanilla.py`、`tools/sources/unpack_fishing.py`、`tools/sources/unpack_animals.py` 是三个明确的资产集合入口，共用 `unpack_assets.py` 的参数解析、路径检查及 XNB 读取。输入为显式传入的游戏安装目录，输出为显式传入的 `.build/` 下采集暂存目录；相对路径按执行命令的 cwd 解析。不直接更新 `data_sources/`，不自行接受来源升级。

直接依赖为标准库、仍被实际消费者使用的本地Python包，以及指定游戏目录的MonoGame与StardewValley.GameData程序集。采集包版本以 `requirements-sources.txt` 为准，普通构建依赖以 `requirements-build.txt` 为准。`py -3.12 -B -X utf8 tools/checks/check_environment.py --sources` 只核对版本和模块，不加载CLR、不要求游戏、也不采集。参数、暂存路径、Content目录、程序集和所选XNB的检查在实际加载采集依赖前执行；`--help`、缺参和无效路径不要求运行游戏或加载CLR。目标资产已存在时停止；多个不重叠集合可用同一暂存目录。读取失败返回非零，未完成结果不能作为接受证据。

## 有限语义与详情采集

`tools/sources/capture_equipment_semantics.py` 接收明确游戏根、由 `unpack_assets.collect_assets` 读取的同版本资产暂存目录和明确输出包。它使用既有Cecil读取声明方法的完整IL及引用初始数组，并连同声明资产写入明确暂存清单；不执行游戏，不升级原快照，不新增哈希或恢复机制。输出由 `data/device_acquisition.py` 消费，构建验证版本、身份、相对路径和实际文件；支持方法与获取覆盖见[设备合同](device-acquisition-contract.md)。

实体详情补采只接收与现役游戏程序集相同版本、明确声明的地图连接、任务／订单、交换对话和事件物品上下文。世界通行事实在 `data/world_access.py` 核对，任务与物品上下文在 `data/item_context.py` 按稳定证据 ID 读取。现役 `data/item_details.py` 和 `data/fishing_access.py` 分别按需要组合事实，例如星之果实直接消费 `rules/consumption`。用途未核实时保持未知。范围与依赖见[实体详情内容合同](entity-detail-completeness.md#数据与依赖)。

这些入口只用于声明范围内的证据，不作为未来游戏版本的通用采集器。输出包被下一明确验证的同用途证据替换时退出；临时XNB、完整反编译类及诊断在用途结束后按[清理合同](cleanup-execution.md#单一维护入口)精确退出。原设备补采与历史失效工具处置分别见[原修复计划](../plans/entity-coverage-repairs-2026-11-01.md)及[原架构记录](../plans/architecture-remediation-2026-10-12.md)，不在本合同复制执行流水。

## 生产来源的接入

手机采集品的原生图标与FTM拾取语义分别由`collect_mobile_forage_icons.py`和`capture_mobile_forage_native.py`采集，读取明确指定的匹配游戏／Mod版本。图标只包含当前正向出现来源已确认的物品；有限语义采集保留FTM生成与可拾取成员的完整IL，作为原生属性与拒绝范围证据。普通数据导出仅读取声明证据，不读取安装目录；用途、版本及实际消费者见[维护清单](maintenance-inventory.md#来源与真实消费者)。

手机装备的`capture_mobile_equipment_native.py`采集同版明确成员完整IL，`collect_mobile_equipment_icons.py`按已准入装备qualified原生ID读取真实精灵。图标保留衬衫8px、帽20px及其它16px的实际矩形，不统一裁成16px；正常导出只消费已声明证据。等级、基础出售参考和提示属性由纯领域接口求值，已收录锻造获取复用现役公开操作事实，不从参考UI抄取数值。

`capture_mobile_trinket_localization.py`读取明确匹配版本的原生`Strings/1_6_Strings.xnb`，仅采集由8个原生饰品DisplayName引用的英文名称键，输出声明的小型localization证据。正常手机构建不访问游戏安装；Mod钥饰名称直接消费已有作者默认i18n。饰品随机效果与获取复用现役完整原生语义及公开工艺事实，不重复捕获已经保留的方法。鹦鹉金币领取复用设备获取证据中的完整Farmer.OnItemReceived，物品原始Price不冒充拾取金额。

普通构建只读取稳定公共库及明确版本，缺失时明确失败。Python 构建层通过 `STARDEW_GUIDE_SOURCE` 绑定包含 `data_sources/` 的来源根，默认使用仓库根。手机导出及手机构建的图像清单从实际工作树读取。来源验收须核对各目标实际输入与本批声明一致。公共读取器以显式路径、稳定证据 ID 和适用条件读取，与采集批次、调用端及个人存档无关。Object 与 Utility 等语义通过稳定证据 ID 复用。

来源是否保留由manifest和真实消费者决定，普通对象、茶苗材料、配方等现役用途继续保留。有效清单以实际manifest为准，历史迁移中的文件计数不成为当前目录要求。固定历史重建器、旧兼容入口和无消费者证据不恢复；来源升级和新采集导入需单独核对。

`collect_mobile_artisan_icons.py`只读取当前原生工匠类别ID所声明的匹配XNB与已核实拓展纹理，复用既有纹理读取和精灵矩形适配。输出汇入公共图像清单；正常数据导出消费该证据，不再访问游戏安装，也不采集新的价格规则。

`capture_mobile_plants_native.py`有限采集同版WildTrees基础资产和树、果树、茶树、自定义灌木必要完整成员；补充定义只读取manifest明确声明的作者CP条目，保留When／配置条件，不伪装成完整Mod运行时WildTrees快照。`collect_mobile_plants_icons.py`按实际花／草药成员、种苗及木本产物原生ID采集独立plants资源。正常导出只读公共资产、语义和图像声明；年度薄摘要直接复用同批作物事实，随机树肥概率由纯植物规则求值，来源名和说明不承担身份映射。

`collect_mobile_catalogue_icons.py`维护首页固定分类图标，复用公共原生精灵和杨桃果酒派生图，仅有限补采缺少的原生物品和怪物帧。保留原生ID、矩形、来源和默认帧语义；木乃伊按原生构造器采用16×32的首帧。`tools/mobile-catalogue-icons.mjs`在构建时校验证据并输出两端的`static/assets/ui/catalogue/`，微信资源归主包；矩形比例由首页aspectFit保留，普通实体图片呈现不随本修复改变。

`tools/sources/collect_mobile_device_icons.py` 按当前有效原生机器和磨坊 ID 采集同版图像，保留机器16×32与磨坊64×128矩形。原版设备使用游戏原生图标，新增设备读取明确内容包纹理，原生设备的皮肤替换不作为新的设备图标身份。来源汇入 `icons/manifest.json`，手机导出和双端实际产物检查消费，正常构建不读取游戏安装。

`tools/sources/collect_mobile_animal_icons.py`按当前`Data/FarmAnimals`原生键及其qualified产物ID有限采集，匹配游戏`1.6.15.24356`和已声明Mod来源。动物图像读取原生`SpriteWidth/Height`及默认站立帧，保留原生矩形与比例；产物读取自身16px精灵。原版动物保持游戏原生图像，新增Mod动物只用明确声明纹理，ES替换默认图像按已证配置与目标映射定位，不按文件名猜测。输出汇入`icons/manifest.json`，由手机动物导出及同批产物读回消费；动物规则继续复用现役`animal_data`和同版`game.farm-animal`语义证据。正常导出只读已声明证据，不访问安装目录，也不升级整个来源快照。

## 暂存与公共数据融合

料理图标证据补录通过 `tools/sources/add_cooking_evidence.py` 的 `--icons-index` 读取图标索引，按 `sourceTexture` 定位原版 `--game-root` 下的 `Content` 资源。补录 Mod 图标时同时传入 `--runtime-textures`，使用与采集器同样的导出目录和纹理命名。`capturedFrom` 描述原始采集位置，迁移暂存资料后仍从本次明确传入的目录读取纹理。

原生资产、作者内容、语义和图像的归属遵守[公共来源合同](data-pipeline.md#公共来源的归并合同)。料理、战斗等非图像采集工具输出到 `.build/source-capture/` 等明确暂存位置。来源版本升级及待核对的候选差异同样在 `.build/` 暂存。暂存清单记录采集输入和范围，生产者从现役清单读取已接受的内容。

`tools/sources/import_public_assets.py` 接收明确暂存JSON、原生asset ID、`game`或`content`来源、来源ID与版本。字典按原生记录键融合，列表只接受具有原生`Id`的记录并保留原生顺序；同值复用，新增补齐，现有差异默认拒绝，已核实修正须逐一给出`--replace-id`。导入保留未涉及的事实，来源版本不靠采集日期裁决。同值来源共用物理文件；以后产生明确差异时拆开共享路径，消费者仍通过asset ID及来源引用唯一索引，不固定曾经的物理路径。

`tools/sources/import_public_evidence.py` 按明确证据ID和完整原生成员签名融合有限补采。完整IL在`semantics/native-methods.json`唯一保存，有限用途文档只登记成员引用；同版本不同IL必须用`--replace-member`逐个声明已核实替换。`public_evidence.py`负责物化，不让领域规则读取工具或暂存文件。导入工具保留未涉及记录，后续无消费者的旧正式资料交由独立清理处理。

两种正式导入均默认保留输入。同一份采集文件可能用于多个来源范围或还有待核对内容；确认这次是最后一次读取时，在原导入命令上加 `--consume-input`。该选项只接受本工作区 `.build/source-capture/` 下本次明确传入的单个普通文件。正式资料写入且读回核对后，由[唯一清理入口](cleanup-execution.md#单一维护入口)核对并退出这一文件，保留采集目录、同批其他资料和待核对文件。导入冲突或读回失败会保留输入；清理阶段失败单独报告。整理未接受采集包的工具继续按原工作流维护包内文件。

`tools/sources/capture_skill_experience.py` 有限采集法术之道经验的公共入口，`--scope positioning` 读取已声明剑与魔法版本的定位确认／取消及 XP 参数成员，`--scope read-book` 读取已声明 SpaceCore 版本的读书补丁和技能可见性成员。通过显式 `--game-root` 定位安装，使用该安装的 SMAPI Mono.Cecil 只读完整 IL，不启动游戏、不读取存档；`--output` 必须位于 `.build/` 后代。采集后仍由同一公共证据导入入口融合，`combat.skill-experience.positioning` 与 `combat.skill-experience.read-book` 只引用唯一成员库，由 `combat_rules.py` 生产经验明细。普通 PC 构建只读取登记证据；版本、成员签名与真实消费者由证据索引及采集器声明共同核对。

所有图标采集入口通过`public_icon_collection.py`增量融入`icons/manifest.json`；同qualified原生ID、同图像复用，真实不同图像用明确变体声明，不能用profile或日期覆盖。实体有原生图像时默认使用原生；未核实作者的替换纹理保留`verifiedAuthor:null`及适用性未知说明，不根据当前端或Mod组合隐式选择。加工着色图以原生复合身份保存，端内资源复制与分包只属于构建输出。

`tools/sources/collect_mobile_monster_icons.py` 使用匹配版本安装内的游戏纹理、原生方法证据及剑与魔法作者手册的图标坐标采集怪物像素图。暮光尖塔巨兽残骸按匹配的 SMAPI 构造与纹理加载证据采集，史莱姆的单张图展示一种有原生依据的颜色。产品构建仅读取公共图标证据，按合格怪物 ID 复制该批使用的图像。

现有资产与证据导入器用于有限融合。资产入口要求官方游戏来源匹配当前版本，并核对公共资产清单 `mods` 与各资源已登记的同一来源 ID 的版本。已登记来源只接受同版补采，新来源首次导入须提供明确的 ID 和版本。证据入口只接受已登记的同版本证据，原生成员还校验程序集版本。这些检查和增量写入无法证明某次 Mod 或游戏升级的范围完整。完整范围的更新按以下步骤验收。

1. 在暂存中登记游戏、Mod 和相应程序集版本，声明完整采集的资产、证据及适用条件。逐项核对新增、修正、已撤销及需复验的既有记录。
2. 按稳定身份准备候选资料，沿用现役路径，并同步候选清单、引用和受影响的适配器。只有在声明范围内证实撤销的记录才退出。已核实的同来源、同用途图像更新替换原图，确有适用差异的图像按来源及条件保留变体。
3. 用实际候选清单与输入校验原生 ID、版本、引用及必要字段，独立比较受影响的规则或事实及适用条件，再按影响重建并读回相应 PC、H5、微信产物。通过后在稳定路径接受本批更新，已退出且无消费者的物理文件交给[唯一清理入口](cleanup-execution.md#单一维护入口)。

作者配置保存为有来源的核对证据，保留原生 When／ConfigSchema 及条件表达。随机库存、颜色和价格等源数据按已证规则、候选或未知表达。

## 运行导出与模型比较

`tools/sources/compare_runtime.py` 通过 `--export-root` 读取 `Data_Objects.json`、`Data_Machines.json`，通过 `--model-root` 读取明确的同批场景模型。例如要和正式 Mod 版比较时，指定 `.build/pc/current/modded/work`。缺失文件或场景、来源、游戏版本、采集时间和来源结构不一致时明确失败。输出默认覆盖 `.build/maintenance/runtime-comparison.json`，指定其他结果路径时也须位于 `.build/maintenance/` 下。

工具直接依赖标准库及 `domain/crops/processing_routes.py` 的公开 `step_options`、`spawn_stack_bounds`，准备显式对象、有序机器规则、空building转换范围和设备ID后比较输出签名。只消费原生query及输出ID，不修改输入、不注入人工对象别名、不从旧源码摘取函数或构造伪全局环境。比较覆盖公开options／unresolved与全部有序分支；原生事件捕获态差异按确切规则分类，其他输出或数量差异保持失败。机器时长只将None／负值转空，合法0保持。

比较只涵盖所选机器输出规则，不包含Data/Buildings磨坊转换，不能证明导出本身的来源版本或游戏场景，也不更新生产证据或报告。独立小规则检查实际调用公开接口和工具比较，不以同一生成结果自证；规则边界见[路线契约](processing-route-contract.md)。
