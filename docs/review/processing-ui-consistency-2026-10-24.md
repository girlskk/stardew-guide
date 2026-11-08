# 加工表格、条件区域与说明页呈现统一验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/processing-ui-consistency-checks.json":{"/artifact/path":"work/.build/processing-ui-consistency/candidate2/index.html","/artifact/bytes":23555234,"status":"passed"},"../../outputs/checks/current/processing-ui-consistency-browser.json":{"batch":"processing-atlases-season-profit","startedAt":"2026-10-24T10:35:05.972Z","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\processing-ui-consistency\\candidate\\index.html","/artifact/bytes":23554152,"status":"passed"},"../../outputs/checks/current/processing-ui-consistency-validation.json":{"batch":"processing-ui-consistency-2026-10-24","updatedAt":"2026-10-24T10:58:00.823518+00:00","status":"passed"}} -->

保留用途：加工表格、条件区域与说明页呈现统一验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

职业外部摘要及名称展示的后续调整已由[搭配详情与参数标签批次](cooking-pairing-presentation-2026-10-24.md)替代；本记录的矩阵样式、数据说明、料理效果列及原检查身份继续作为接受依据。

2026-10-24。本批在现有架构内统一加工表格、筛选／规划分组、职业选择与数据说明，并新增料理图鉴效果列。最终第二候选已完成构建、功能、严格检查、实际视觉和本地正式交付；唯一schema3清理和删除后独立读回均已完成。本批未提交、推送或更新线上，GitHub Pages仍保留ead0332发布身份。

## 实现与边界

作物、动物产物和鱼类加工矩阵显式共用已有 `shared/processing-atlas.css`；金额与耗时标记、推荐状态及详情入口采用一致呈现。原生ID、完整领域结果、分页、排序和合法偏好保持。公共筛选／规划卡片由 `shared/mobile-presentation.css` 统一布局，字段归属、局部重置和手机应用／取消仍由现有状态与视图负责。

职业候选仅显示名称，已应用效果由全局职业目录及当前runtime提供，在页面明确宿主展示。手机编辑草稿不影响已应用摘要。五模块数据说明使用明确的重点元数据、短目录、搜索和分层主题；全部原正文、来源及稳定topicID保留，继续支持搜索、清空、目录与深链及原有生命周期。

料理图鉴新增“效果”列，默认紧随“类型”。领域按实际 `activeBuffs` 的原生身份 `food`、`drink`、`17`、`23`、`24`、`28` 投影 `effectGroups` 与 `effectSummary`，不按药剂名称或物品类型猜测效果槽。真实事实载荷保持schema6；偏好直接采用schema6／`cooking-v6`，旧键不读、不迁移。售价、属性、持续时间及搭配规则未改变。

每环境仍为238项显式生产输入，245个唯一源码／入口，29份唯一CSS；本批没有新增通用框架或第二套业务前端。当前完整比较输入为 `work/.build/processing-ui-consistency/build2` 的50份。

## 候选与真实首败

| 候选 | index字节数 | 构建 | 725严格负控 | 身份与结果 |
| --- | ---: | ---: | ---: | --- |
| 首候选 | 23,554,152 | 未在本文补记未知耗时 | 137.645秒 | 24项加工／职业功能通过；随后实际视觉发现真实CSS问题，不能作为最终视觉通过 |
| 最终第二候选 | 23,555,234 | 60.844秒 | 127.198秒 | 同批完整输入绑定、最终功能与视觉接受，已本地交付 |

首候选公共分组的 `display:flex!important` 压过 `[hidden]`，动物图鉴／说明误露其他视图分组；日期复合标签发生竖排，料理嵌套picker未命中统一标签样式。修复只改变 `shared/mobile-presentation.css` 的三个明确规则，生成第二候选；2.330秒的完整差异核对证明其余源码、事实和输出关系保持。首候选检查结果保留原身份，最终严格检查因真实生产CSS变化完整执行一次，725负控、其中37项CSS及57项加工功能负控均未减少。

另有两项测试消费者首败，均在无产品改动时定点修复：`actual-shell` 的DOM helper仅保存option.value属性，旧属性选择器未命中，改为读取公开value；`metadata-rendering` 仍patch已退出的Susan来源开关，改为两个真实基础环境，苏珊继续作为事件条件。其余已通过项没有重复执行。

## 验收与继承

- 9项受影响检查接受：guide-help、page-rendering、cooking-table、cooking-view、input-set、actual-pages、actual-shell、metadata-rendering、actual-payload。料理model／application分别在本批冻结源码上通过（0.245／0.163秒），未重复。前述两项首败与定点续验保留；最终input-set读取第二候选，其他适用结果经精确CSS差异证明复用。
- 前批正式版本至首候选的有限内容保护通过，6.780秒；首候选24项加工／职业功能由最终CSS差异证明复用。前批领域规则及功能证据仍见[加工图鉴、跨季利润与职业说明](processing-atlases-season-profit-2026-10-24.md)，不将其全套检查改称本批新测。
- 最终候选34张PC／手机截图已实际逐张查看并接受；10项说明页搜索／清空／目录操作通过。28个页面视图均实测页面宽度等于滚动宽度（PC1232px、手机390px），前批种植页在390px下的10px页面横向溢出已消除；表格内部横向滚动保留。
- 最终非料理条件分组32／32、料理条件4／4通过；料理效果列4／4通过（21.569秒）。效果验收覆盖Mod的file／HTTP与PC／手机，实际样例、默认列位置、搜索、双向排序、显隐及v6重载恢复。上述最终操作均无page、console及request错误。
- 前批已接受48组导航／240样本保持原产物、方法与执行身份。本批没有新性能测量或扩大性能承诺，原失败与复测证据仍由前批记录解释。

PC验收范围为Windows Chrome；手机采用实际Chrome视口与触摸模拟，不新增真机或iOS兼容承诺。[当前机器结果见本批检查记录](../../outputs/checks/current/processing-ui-consistency-checks.json)、[浏览器记录](../../outputs/checks/current/processing-ui-consistency-browser.json)和最终输入检查（当时输出：`outputs/checks/current/processing-ui-consistency-input-final.json`）。

## 交付与清理

已通过现役发布工具将15份输出更新到本地正式位置，根目录唯一 `index.html` 为23,555,234字节；功能基准及两个完整bundle gzip已推进，并实际解压核对一致。正式位置的input-set与functional-content两项通过。完整比较输入保持同批最终build2身份，不把首候选或旧基准标为最终产物。

唯一schema3原生入口完成Plan、独立全部范围before、一次Apply及预加载源码stdin独立after，全部成功：120缓存目标／1,363文件／656,576,366字节退出，50保留／65保护／excluded0，残留、错误及保留／保护缺失均0；无拒绝、重试或缓存外删除。.build物理精确保留build2的50份／38JSON，下一相关接受批次整组替换。

删除后实际读回15正式输出、50保留输入、245现源／入口、22语义＋588料理证据、5公共definition与10正式展开页、两个基准及两个料理gzip真实解压，current90份有效文件可读。15候选及476冻结副本只在before实读并比较；after明确继承该证据，不虚读已删除文件。原始截图、诊断工具与两候选均退出，实际数字和仍有效用途保留于current同用途精简结果，[见主验收记录](../../outputs/checks/current/processing-ui-consistency-validation.json)和独立清理记录（当时输出：`outputs/checks/current/cleanup-verification.json`）。没有自动提交、推送或线上部署。
