# 物品详情聚焦与入口统一

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/item-detail-focus-comparison.json":{"batch":"item-detail-focus","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\item-detail-focus\\build3","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\item-detail-focus\\candidate3\\index.html","status":"passed"},"../../outputs/checks/current/item-detail-focus-browser.json":{"batch":"entity-details","startedAt":"2026-10-31T15:24:53.595Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\item-detail-focus\\build3","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\item-detail-focus\\candidate3\\index.html","/artifact/bytes":27371864,"status":"passed"},"../../outputs/checks/current/item-detail-focus-retirement.json":{"batch":"item-detail-focus-retirement","status":"complete"},"../../outputs/checks/current/item-detail-focus-retirement-verification.json":{"batch":"item-detail-focus-retirement"},"../../outputs/checks/current/item-detail-focus-cleanup-policy.json":{"batch":"item-detail-focus-2026-10-31","status":"read"}} -->

保留用途：物品详情聚焦与入口统一的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-31。正式手册已更新为 **27,371,864 字节**。本批按用户六张截图及后续要求精简公共物品详情：只呈现当前实体、当前明确品质和口味的资料，保留完整合法选择器；原料名称统一打开公共详情。上一批加工产物品质标记、矩阵金额和样式保持。入口、字段及职责先登记于[实体详情契约](../architecture/entity-details.md)与[专项计划](../plans/entity-details-2026-10-31.md)，本批不重新启动已完成的架构阶段。

## 最终行为与所属职责

| 用户反馈 | 实际结果 |
| --- | --- |
| 无意义的类别、否定条件和进度占位重复 | 条件适配使用原生记录、显式投入物和目标上下文；已证明恒真的静态限制省略，实际日期、随机、信件和进度继续表达；未知不当作成立。弹弓矿井条件显示为“曾到达矿井第40层”。 |
| 鱼类捕获两处重复 | 退出料理来源生产的捕获摘要，仅保留鱼类完整捕获条件表。 |
| 详情生产、加工关系篇幅过大 | 退出物品详情中的作物、动物、鱼类生产／加工关系表和镜像来源；主加工图鉴、生产规划与明确路线专题继续拥有对应完整资料。鱼塘基本资料和解锁要求继续保留，收益生产表退出物品详情。 |
| 果汁、果酒展开全部原料 | 仅展开当前品质与口味匹配的自身获取、配方和原料；金星上古水果果酒的陈酿原料仍是同口味普通果酒。未收录明确变体保持空，不暗选其他口味。 |
| 弹弓弹药表和重复机制 | 按用户最终要求直接删除弹药表及其弹药链接；保留弹弓自身装备资料、简短机制及直接获取。原生弹药规则数据不改，也不实施先前分组方案。 |
| 物品详情“怪物与区域掉落”大表 | 所有公共物品详情退出该区块及链接，包括素材与饰品；战斗主怪物／掉落表及明确获取专题保留。隐藏展示不等于来源未知。 |
| 上古水果和三加工图鉴原料详情不一致 | 陈酿名称、七类作物表、种植规划、温室／姜岛及三类方式对照原料名称均使用 native item ID 打开同一个公共物品详情；旧植物名称弹框及其专属渲染、状态分支、CSS和专属浏览器检查退出。没有重新添加“种植资料”按钮；陈酿路线仍由金额专题承接。 |
| 鱼籽和其他物品仍有全量表 | 鱼籽仅当前 preserve 对应鱼种和当前品质价格；来源按 native fish ID 合并可达规则，只保留一行最低鱼群。鲟鱼为1条、130g，安康鱼为1条、480g；不列其他鱼种和各人口门槛。鱼类、动物售价仅当前品质。 |

公共组合层使用显式 `acquisitionStatus` 区分真实已知获取和未知占位。跨领域商店镜像按原生 shopId＋offerId 合并，同一生产者的独立货品／概率记录不误合并。原料商店来源新增结构化 `itemVariant`（quality 0／1／2／4、preserve 原生物品引用或null；未知范围null），不从中文名称或“普通”等显示文字反推。金星鱼不显示普通商品来源，普通商品的真实购买资料仍保留。

本批涉及数据适配、纯规则、页面模型、领域 application/view、公共组合与既有模板；没有新增产品模块或第二套详情实现。所有关联、聚合和选择继续基于原生ID；shared 只获得原料引用的明确品质／口味标记，不反向依赖领域。

## 数据与推进前有限比较

真实 before 为已接受的矩阵版本 index **27,370,279 字节**及 `work/.build/processing-product-matrix/build` 的52输入；在正式交付及基准推进前完成比较。after 为 fresh `work/.build/item-detail-focus/build3` 和同批 candidate3，保留649片段、两环境六页面、275执行输入（41一级Python＋234资源）及另7入口，不升级游戏1.6.15或9个Mod来源快照。

[有限比较结果](../../outputs/checks/current/item-detail-focus-comparison.json)通过：

- 38份完整模型中36份原字节相同；两份料理模型只允许原生记录逐字段登记的条件说明、offerId及itemVariant变化，完整序列化预期字节一致。raw条件、sourceRefs、实体ID、数值和其他字段保护。
- 原版条件说明变化：acquisition 51字段、ingredient-source条件／学习说明142字段；offerId为acquisition233及ingredient-source219，itemVariant为ingredient-source219。Mod对应为条件说明54、unlock1、来源说明701；offerId857／1084，itemVariant1084。精确差异见条件审计（当时输出：`outputs/checks/current/entity-details-cooking-condition-audit.json`），不是整份模型忽略。
- 12完整页面／装配、56业务JSON区块、76完整静态表格及12独立报告的有限预期全部相等，保持原UTF-8及CRLF／LF。
- 550冻结生产输入、660页面资源正文完整绑定；22资源仅明确函数／语句范围许可，其他全文保护。原矩阵样式完整相同，共同 atlas 仅增加原料原生品质／口味标记。
- 旧、新外壳分别完整重组绑定；95项破坏负例全部拒绝。战斗 Model 限新增矿井条件纯展示函数和导出，剩余全文保持。

## 实际检查与接受身份

定点源码检查包括公共 items Model 19组及 view/client/shell、page-context原生路由、战斗Model/view、作物对象／生命周期、料理规则14项、来源20项、catalogue25项、相关Model/application/view、页面渲染21项、14个受影响JS语法及两项构建边界。旧植物专属浏览器检查和注册已退出，其旧预期不再冒充当前功能回归。

最终实际产物检查 item-detail-focus-artifacts.json（当时输出：`outputs/checks/current/item-detail-focus-artifacts.json`） 为5组通过：cooking-model、input-set、actual-cooking、actual-pages、current-views。早期检查夹具未登记新增offerId导致 actual-cooking 失败，修正为当前精确契约并核对原生shop offer后通过；最终又接入itemVariant原生质量。一次直接检查把输出目录参数当成文件参数，已辨明路径类型后将该临时目录移动回构建缓存；不是权限拒绝。最终同范围调用有重复执行，不增加功能接受组数，也未宣称全套quick通过。

[最终浏览器结果](../../outputs/checks/current/item-detail-focus-browser.json) **24／24、运行错误0**：Windows Chrome **156.0.8078.74**，原版／Mod、file／HTTP、PC 1366×900／手机390×844与触摸模拟，共8身份，每身份3例，覆盖当前品质口味、原料统一入口和鱼籽当前来源。最终24例均实际读取candidate3，无candidate2复用；同候选先3后21是运行选择，不是额外接受数。未宣称真机、其他浏览器或性能专项结果。

四张 fresh candidate3 图已由root逐一实看通过：金星鲟鱼只当前价和捕获表；弹弓无弹药表与链接且矿井条件中文；金星上古果酒只同味原料；鲟鱼鱼籽130g、一行来源及最低鱼群1。图片实看后按临时验收图退出，不移入current充当永久证据。

candidate1仅为中间构建；candidate2曾功能24通过但最终截图未接受：金星鱼混入普通商品、同一鲟鱼重复六个人口门槛，另发现弹弓裸矿井指令。三处最小修正后重新fresh构建candidate3并全部重新验收。candidate2的93负例有限比较与视觉拒绝分别保留历史身份，不能称最终交付接受。检查中的原始ID字符串扫描、年份路由及qualified preserve夹具错误另行纠正，没有以删字段、猜口味或弱化产品行为通过。

## 本地交付与正式读回

通过既有 `delivery.publish_outputs` 交付15文件，index最后替换，逐字节读回匹配candidate3；正式index与功能基准相同，两完整bundle gzip均实际解压与build3相等。交付回执（当时输出：`outputs/checks/current/deployment-validation.json`）记录实际输出。

基准推进后正式 strict检查（当时输出：`outputs/checks/current/architecture-semantics-validation.json`） 通过38完整模型、12完整页面、12实际报告、550冻结输入、26负例及源码完整重组。该检查是接受后正式读回，推进前接受依据仍为上述真实before有限比较。仅文档和清理收尾不再重复已通过整套检查。本批没有暂存、提交、推送、远端操作或部署。

## 清理与退出条件

旧 `work/tests/browser/crop-entity-details.cjs` 21,812字节已通过独立schema3清单、原生Plan／独立before／一次Apply／独立after退出；源码／产物不存在其旧植物名称入口。[退役回执](../../outputs/checks/current/item-detail-focus-retirement.json)[与独立复核](../../outputs/checks/current/item-detail-focus-retirement-verification.json)保留真实执行身份。

最终临时缓存、前三候选、冻结副本、已实看截图及旧矩阵52输入在实际比较完成后统一退出；当前精简比较集合为 `work/.build/item-detail-focus/build3` 的52文件（40JSON＋12报告），由下一明确接受批次整组替换。

固定原生 Windows PowerShell **5.1.26100.9711** 的 `-NoProfile -ExecutionPolicy Bypass -File` 唯一schema3入口完成最终Plan、根独立before、第二读者完整Plan复核、一次Apply及预载stdin独立after，全部通过。**116目标（115缓存＋1精确普通废弃）、2209文件、1,100,260,390字节、209目录**退出；空3／单102／多11，52保留／483显式保护／内置7／排除0，reparse、overlap、残留、错误、缺失均0。原115目标仅Plan未Apply；因同用途机器回执收敛，精简candidate2诊断并覆盖到 `item-detail-focus-artifacts.json` 后，精确33,996字节的 `item-detail-focus-artifacts-final.json` 纳入最终清单，拆开outputs/checks祖先保护后重新完整Plan和独立核对，未临时绕开保护。

策略查询最初两次未限定模块路径，继承的运行时PSModulePath选中了打包的Security.types.ps1xml并发生AuthorizationManager模块加载验证失败；这不是文件删除权限错误或cleanup启动拒绝。改为明确读取该原生宿主PSHOME下的官方Security模块后，实读 **Restricted、五scope Undefined**。没有修改策略或模块搜索路径，没有cleanup脚本拒绝、文件系统拒绝或删除重试；[诊断与真实宿主读数单独记入策略读数](../../outputs/checks/current/item-detail-focus-cleanup-policy.json)。

唯一清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）与独立复核（当时输出：`outputs/checks/current/cleanup-verification.json`）保存实际结果。删除后 `.build` 文件集合精确52项、**152,324,897字节**，40JSON全部解析；正式index27,371,864字节与基准一致，15正式输出、两gzip实际解压、12完整页面、275生产输入及另7入口、完整当前源码外壳重组均再次只读核对通过。550冻结副本仅保留删除前的真实检查证据，不虚读已删除文件。没有待用户执行的删除项；本批实现、验收、本地交付和清理已完成。
