# 采集工具的输入与落点

> 类型：架构合同；适用：数据采集与生产工具；状态：现役。

采集工具位于 `tools/sources/`，从明确安装目录或导出输入取得声明范围内的事实；普通构建不调用采集工具。原生来源和真实消费者见[维护清单](maintenance-inventory.md#来源与真实消费者)，安装和预检见[开发环境](../development/setup.md)。来源升级与结构迁移分别实施，采集不自动成为可接受的新快照。

## XNB 解包

`tools/sources/unpack_vanilla.py`、`tools/sources/unpack_fishing.py`、`tools/sources/unpack_animals.py` 是三个明确的资产集合入口，共用 `unpack_assets.py` 的参数解析、路径检查及 XNB 读取。输入为显式传入的游戏安装目录，输出为显式传入的 `.build/` 下采集暂存目录；相对路径按执行命令的 cwd 解析。不输出到不可变 `data_sources/` 或旧源码根，不自行导入快照。

直接依赖为标准库、仍被实际消费者使用的本地Python包，以及指定游戏目录的MonoGame与StardewValley.GameData程序集。采集包版本以 `requirements-sources.txt` 为准，普通构建依赖以 `requirements-build.txt` 为准。`py -3.12 -B -X utf8 tools/checks/check_environment.py --sources` 只核对版本和模块，不加载CLR、不要求游戏、也不采集。参数、暂存路径、Content目录、程序集和所选XNB的检查在实际加载采集依赖前执行；`--help`、缺参和无效路径不要求运行游戏或加载CLR。目标资产已存在时停止；多个不重叠集合可用同一暂存目录。读取失败返回非零，未完成结果不能作为接受证据。

## 有限语义与详情采集

`tools/sources/capture_equipment_semantics.py` 接收明确游戏根、由 `unpack_assets.collect_assets` 读取的同版本资产暂存目录和明确输出包。它使用既有Cecil读取声明方法的完整IL及引用初始数组，并连同声明资产写入独立manifest；不执行游戏，不升级原快照，不新增哈希或恢复机制。输出由 `data/device_acquisition.py` 消费，构建验证版本、身份、相对路径和实际文件；支持方法与获取覆盖见[设备合同](device-acquisition-contract.md)。

实体详情补采只接收与现役游戏程序集相同版本、明确声明的地图连接、任务／订单、交换对话和事件物品上下文，消费者为 `data/item_details.py`、`data/fishing_access.py`。当前包位置、版本与真实用途由维护清单及各manifest登记。已有语义证据通过稳定ID复用，例如星之果实直接消费现役 `rules/consumption`；不另复制同一原生方法。未核实用途保持未知，不按物品名字生成作用，不把有限补采扩展成未批准的新类别全集。

这些入口只用于声明范围内的证据，不作为未来游戏版本的通用采集器。输出包被下一明确验证的同用途证据替换时退出；临时XNB、完整反编译类及诊断在用途结束后按[清理合同](cleanup-execution.md#单一维护入口)精确退出。原设备补采与历史失效工具处置分别见[原修复计划](../plans/entity-coverage-repairs-2026-11-01.md)及[原架构记录](../plans/architecture-remediation-2026-10-12.md)，不在本合同复制执行流水。

## 生产来源的接入

手机采集品的原生图标与FTM拾取语义分别由`collect_mobile_forage_icons.py`和`capture_mobile_forage_native.py`采集，读取明确指定的匹配游戏／Mod版本。图标只包含当前正向出现来源已确认的物品；有限语义采集保留FTM生成与可拾取成员的完整IL，作为原生属性与拒绝范围证据。普通数据导出仅读取声明证据，不读取安装目录；用途、版本及实际消费者见[维护清单](maintenance-inventory.md#来源与真实消费者)。

手机装备的`capture_mobile_equipment_native.py`采集同版明确成员完整IL，`collect_mobile_equipment_icons.py`按已准入装备qualified原生ID读取真实精灵。图标保留衬衫8px、帽20px及其它16px的实际矩形，不统一裁成16px；正常导出只消费已声明证据。等级、基础出售参考和提示属性由纯领域接口求值，已收录锻造获取复用现役公开操作事实，不从参考UI抄取数值。

`capture_mobile_trinket_localization.py`读取明确匹配版本的原生`Strings/1_6_Strings.xnb`，仅采集由8个原生饰品DisplayName引用的英文名称键，输出声明的小型localization证据。正常手机构建不访问游戏安装；Mod钥饰名称直接消费已有作者默认i18n。饰品随机效果与获取复用现役完整原生语义及公开工艺事实，不重复捕获已经保留的方法。鹦鹉金币领取复用设备获取证据中的完整Farmer.OnItemReceived，物品原始Price不冒充拾取金额。

普通构建读取现役manifest声明的已核实快照及版本，缺失明确失败，不通过旧HTML、日志或历史重建器补齐事实。其他机器需准备相同的完整数据包，主快照可通过 `STARDEW_GUIDE_DATA` 指定；它不能替代由 `STARDEW_GUIDE_SOURCE` 定位的设备、木本补充包或语义包。Object与Utility等生成消费者通过 `guide_context` 的公开适配读取稳定证据ID，不回退历史目录。

来源是否保留由manifest和真实消费者决定，普通对象、茶苗材料、配方等现役用途继续保留。有效清单以实际manifest为准，历史迁移中的文件计数不成为当前目录要求。固定历史重建器、旧兼容入口和无消费者证据不恢复；来源升级和新采集导入需单独核对。

`collect_mobile_artisan_icons.py`只读取当前原生工匠类别ID所声明的匹配XNB与已核实拓展纹理，复用既有纹理读取和精灵矩形适配。输出为维护清单声明的工匠图标证据；正常数据导出消费该证据，不再访问游戏安装，也不采集新的价格规则。

`capture_mobile_plants_native.py`有限采集同版WildTrees基础资产和树、果树、茶树、自定义灌木必要完整成员；补充定义只读取manifest明确声明的作者CP条目，保留When／配置条件，不伪装成完整Mod运行时WildTrees快照。`collect_mobile_plants_icons.py`按实际花／草药成员、种苗及木本产物原生ID采集独立plants资源。正常导出只读这两份声明证据；年度薄摘要直接复用同批作物事实，随机树肥概率由纯植物规则求值，来源名和说明不承担身份映射。

`collect_mobile_catalogue_icons.py`维护首页固定分类图标：优先复用现役导航及领域精灵证据，缺少的明确原生物品与怪物帧才有限补采。保留原生ID、矩形、来源和必要默认矩形语义；不从截图切图或为图标加载领域大JSON。`tools/mobile-catalogue-icons.mjs`在构建时校验证据并输出两端的`static/assets/ui/catalogue/`，微信资源归主包；矩形比例由首页aspectFit保留，普通实体图片呈现不随本修复改变。

`tools/sources/collect_mobile_device_icons.py` 按当前有效原生机器和磨坊 ID 采集同版图像，保留机器16×32与磨坊64×128矩形。原版设备使用游戏原生图标，新增设备读取明确内容包纹理，原生设备的皮肤替换不作为新的设备图标身份。来源为 `mobile-device-icons-2026-11-08.json`，手机导出和双端实际产物检查消费，正常构建不读取游戏安装。

`tools/sources/collect_mobile_animal_icons.py`按当前`Data/FarmAnimals`原生键及其qualified产物ID有限采集，匹配游戏`1.6.15.24356`和已声明Mod来源。动物图像读取原生`SpriteWidth/Height`及默认站立帧，保留原生矩形与比例；产物读取自身16px精灵。原版动物保持游戏原生图像，新增Mod动物只用明确声明纹理，ES替换默认图像按已证配置与目标映射定位，不按文件名猜测。输出为`mobile-animal-icons-2026-11-08.json`，由手机动物导出及同批产物读回消费；动物规则继续复用现役`animal_data`和同版`game.farm-animal`语义证据。正常导出只读已声明证据，不访问安装目录，也不升级整个来源快照。

## 运行导出与模型比较

`tools/sources/compare_runtime.py` 接收指定导出目录中的 `Data_Objects.json`、`Data_Machines.json` 和 `.build/` 下指定场景工作目录的当前模型。默认模型为 `.build/modded/work`；模型路径必须指向明确的同批输入。缺失文件或不一致的profile/sourceId/gameVersion/capturedAt/susanBonus明确失败，不能推断已清理缓存仍存在。输出默认写入 `outputs/checks/current/runtime-comparison.json`，同用途覆盖，不向源码目录写结果或创建常驻日期日志。

工具直接依赖标准库及 `domain/crops/processing_routes.py` 的公开 `step_options`、`spawn_stack_bounds`，准备显式对象、有序机器规则、空building转换范围和设备ID后比较输出签名。只消费原生query及输出ID，不修改输入、不注入人工对象别名、不从旧源码摘取函数或构造伪全局环境。比较覆盖公开options／unresolved与全部有序分支；原生事件捕获态差异按确切规则分类，其他输出或数量差异保持失败。机器时长只将None／负值转空，合法0保持。

比较只涵盖所选机器输出规则，不包含Data/Buildings磨坊转换，不能证明导出本身的来源版本或游戏场景，也不更新生产证据或报告。独立小规则检查实际调用公开接口和工具比较，不以同一生成结果自证；规则边界见[路线契约](processing-route-contract.md)。
