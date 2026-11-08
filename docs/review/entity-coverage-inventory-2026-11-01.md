# 综合图鉴实体覆盖清单审查

> 类型：验收记录；适用：PC 覆盖维护台账；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/entity-coverage-repairs-browser.json":{"batch":"entity-details","startedAt":"2026-11-01T11:39:17.325Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-coverage-repairs\\build-accepted","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\entity-coverage-repairs\\candidate-accepted\\index.html","/artifact/bytes":27911828}} -->

保留用途：覆盖合同演进、曾发现的归属与统计问题。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-11-06。本页维护[完整实体覆盖清单](../plans/comprehensive-catalogue-coverage.md)与逐实体结果（当时输出：`outputs/checks/current/entity-coverage-inventory.json`）的当前执行身份。维护台账schema4、嵌套descriptor2已按`comprehensive-catalogue-2026-11-06`本地正式接受身份生成：index28,965,105字节、`work/.build/comprehensive-catalogue/build-accepted`，交付回执（当时输出：`outputs/checks/current/comprehensive-catalogue-delivery.json`）明确绑定。正式15输出、4基准已读回，接受集合52文件／40JSON／181,644,224字节；生成器只接受该回执、正式index与完整baseline的实际一致性。独立checker已由root在本次文档同步后统一执行通过，未沿用旧批结果。

本批产品构建、功能、视觉、性能与正式检查范围由[综合图鉴实现与同批资料修复](comprehensive-catalogue-2026-11-06.md)维护：最终C3已本地交付，七个一级入口、六iframe，实际综合48＋首页48共96功能、5幅实看图、共享详情40原预算与新目录40已登记预算、正式strict38模型／12页／12报告／26负例通过。本次维护台账刷新执行生成器与独立checker并均通过；台账操作没有重新执行产品构建、开发fixture、浏览器或性能，不与上述同批产品验收混计。综合图鉴UI已经实现；2026-11-02线上仍为`5f7ecb3`与当时28,042,650字节产物，本批仅本地交付，未提交、推送或部署。

## 当前结果与真实边界

- 覆盖身份原版1594、Mod3756；公开物品命名空间身份1385／3215、植物定义55／277。跨环境并集3757、交集1593，原版独有钓点`Backwoods|`。这些不是全游戏数量或完成率。
- schema4按角色区分inventory-object1290／3110与world-object95／105，二者仍在公开内容集合中。普通O对象raw807／2442、public807／2441、inventory712／2336、world95／105、internal0／1；不再将整个O集合称为玩家背包物品。Holder继续为原生`(O)selph.ExtraMachineConfig.Holder`、EMC／technical-placeholder，单列证据，不进入公开实体；Type／Category两轴仍覆盖全部raw对象。
- 内容归属全部known，disagreement／unknown-specific-mod均0。提取和料理两生产者在原始807／2442个O对象的归属完全一致，Mod553个CR对象与原生完整创建定义ID集合一致；Holder原始对象也明确为EMC。此前181项AM／MF归属及原设备6／7项修复保留原执行身份。
- 全部1594／3756条轻量描述ready、unavailable0；main1539／3479、plant linked-fact55／277、unresolved0。种苗和产物按qualified item分别保留，早收是规则，多产物不取首项。
- 公共详情1539／3479、植物纯模型55／277。钓点31／83和职业30／30已计入公共详情。39／52个机器的BC身份明确映射raw设备target；磨坊保持building身份并指向processing-device/Mill，不生成`(BC)Mill`。
- 主分类34／36种；`roleIds`保存owner明确角色，`tagIds`包含派生分类。nativeType／nativeCategory完整核对，不按显示名称归类。新增world-object由已定位原生角色规则证明，不按Litter整类删除、不推定不可售。
- 场景原生角色95／105项全部保留。古物点、种子点、金币罐和Mod岩盐矿点采用明确说明；appearance只对古物点／种子点及Mod岩盐触发规则登记known2／3，其余93／102为not-assessed。真实通用获取渠道继续存在，但不能替代场景出现证据。
- 55／277个原生植物brief按类型＋种苗事实独立精确核对。完整模型、catalogue、views和方法事实的nativeSeedId／harvestRuleId逐项一致，早收只由原生绿豆扩展和明确规则证明，不解析后缀。ready的空brief与同ID跨owner名称分歧均0；description原生空值仍可保持。
- coreFacts为domain1317／3350、basic277／406，独立于能否打开与获取覆盖；domain不认证逐字段完整。
- 正向取得／出现／职业学习事实1176／3067，unrecorded401／669，not-applicable17／20。unrecorded由物品369／585（其中O对象296／453，其余为装备等命名空间）、钓点进入条件31／83、Shadow Guy各1组成。钓点完整捕获事实已可打开，未录进入条件不等于没有捕获资料，未知物品获取不等于无法取得。
- 全描述coverage为known1166／3053、partial10／14、unknown169／237、not-assessed249／452。设备口径另为known40／53，partial与unknown均0；制作状态为recipe30／42、not-craftable9／10、construction1／1，不能混用全实体与设备数字。
- 此前9设备partial已逐项补证：8种设备配方保留原生l 2／null并提供剧情、升级、订单信或精通学习事实；211碎木机原生商店Price=-1按对象Price500与salePrice×2核为1000g，Carpenter身份和原条件保留。known仅说明正向路径已核实，不代表穷尽游戏所有渠道。
- 20类完整新增内容按用户安排后续建设，targetCount／missingIds仍null；不因本批描述覆盖当前输入，就宣布工具、家具、全建筑、人物、任务和世界内容已完整。

苏珊发酵法事件5407917对原味348的Edibility20→60已由料理C12明确收录；普通品质食用为50／22→150／67，四品质分别生成两态整数，保留SVE／任意玩家范围与非空preserve边界。原版428布料公共详情已用现役动物售价规则提供普通470g、牧场主564g、工匠658g，只保留合法普通品质；Mod料理权威价表不重复。原始捕获未升级，price-only适配只公开eventId／contentPack／prices／sourceRefs四字段，完整消费事件事实由料理直接消费；这些修复由本批实际数据与交互验收证明，不由维护清单自证。

## 维护生产与验证

工具只接料理12、战斗12、设备3、作物页面模型4／植物catalogue5／views5／加工catalogue6及[descriptor2](../architecture/entity-descriptor.md)。维护结构继续只接受schema4，拒绝旧schema3和料理11，不增加兼容读取。输入显式接受receipt、build-root、正式index，正式字节须等于功能基准，两gzip须恢复完整bundle。

[Node桥](../../tools/checks/entity_descriptions.cjs)按同批bundle声明的resource identity及明确JSON槽创建六域纯应用和职业纯模型，调用describe，不解析HTML、不访问DOM／存储、不逐行调用完整facet或表格query。职业nativeSkillId直接读取接受资源的显式字段；30个职业原生ID保持0—29，技能code不冒充原生ID。基础技能映射不等于完整经验与逐级解锁百科。详情局部事件试算不回写describe、目录默认值或本清单基础身份。产品综合图鉴另由六域公开entries及纯directory按kind＋native ID组合，来源用完整注册目录的归属label，正向methodIds生成获取短摘要；不消费维护结果。facet8／descriptor2、原生身份和本页覆盖计数保持，设备仍19项44材料分支。

本批有限比较核对38模型：36份原字节保持、2份料理模型只允许明确C12变换；保护12页／12报告、578冻结生产副本及7入口存在／构建guard，10负例全部拒绝。正式接受后strict再核对38模型／12页／12报告／26负例；当前声明生产输入289，入口7。前一批同株种苗／收获物去重和单资源变更保持[原批身份](plant-detail-dedup-and-catalogue-readiness-2026-11-06.md)，本次不将该旧比较当成本批多资源实现的接受依据。

前批catalogue-preparation-repairs的必要维护fixture25项通过，加入旧schema3拒绝、公开O对象的inventory／world分轴与场景角色语义检查；该开发结果保持原执行身份，本次台账刷新未重跑。descriptor2边界、植物双身份／brief、权威元数据、职业与钓点目标、怪物生成、设备证据等有效负例仍按真实消费者保留；本批产品开发和实际候选检查另见主review。

当前接受身份的维护命令如下；生成器已执行，独立checker待文档同步后由root统一运行一次：

```powershell
py -3.12 -B -X utf8 work/tools/checks/entity_coverage_inventory.py --acceptance-receipt outputs/checks/current/comprehensive-catalogue-delivery.json --build-root work/.build/comprehensive-catalogue/build-accepted --index index.html --output outputs/checks/current/entity-coverage-inventory.json --audit-date 2026-11-06
py -3.12 -B -X utf8 work/tests/integration/check_entity_coverage_inventory.py --inventory outputs/checks/current/entity-coverage-inventory.json --acceptance-receipt outputs/checks/current/comprehensive-catalogue-delivery.json --build-root work/.build/comprehensive-catalogue/build-accepted --index index.html --output outputs/checks/current/entity-coverage-validation.json
```

生成器exit0，内部schema4校验通过。独立验证结果（当时输出：`outputs/checks/current/entity-coverage-validation.json`）已由本次统一执行同用途覆盖并通过；未使用此前批次结论。独立checker范围为重建每环境原生集合和双向collections，核对raw／public／inventory／world／internal、场景原生角色／显示文本／出现证据、原生分类、typed种苗方法、BC／Mill目标、植物关系和多产物、植物brief及双身份、归属与权威item／brief、职业等级和前置、钓点目标、怪物monsterIds与choices、8配方学习证据、211报价及正式接受身份。Shadow Guy仍为确无生成关联的未知见证。

种苗registry55／278条typed methodIds／coverage保持：原版55known，Mod270known＋8not-assessed；绿豆与early为fishing，混合种子长成红薯不证明取得独立红薯种子。料理ingredientSources仍为187／699个键，非空182／643、明确空5／56；跨域获取仍须合并，不能把料理未登记等同全游戏无途径。

## 先前通过的执行身份

`plant-detail-dedup-2026-11-06`曾绑定index28,865,440及其52输入／40JSON／181,586,238字节，单资源同株资料合并与当时验收保持[原批记录](plant-detail-dedup-and-catalogue-readiness-2026-11-06.md)。该批尚未实现综合图鉴UI，348／428当时仅分析未修；这些历史描述不再作为本批当前状态。

`detail-condition-placement-2026-11-05`曾绑定index28,864,762、其52输入／40JSON／181,582,104字节。该批facet8控件归section，38原始模型不变，19设备44材料分支及当时原位／焦点行为保持其执行身份；当时没有完成本批四项同株双角色章节合并。覆盖计数与本次相同，不能把本次去重行为回改成此前已接受。


`catalogue-preparation-repairs-2026-11-05`曾绑定index28,865,912、其52输入／40JSON／181,590,882字节及维护schema4，正式接受后生成器／独立checker通过。该批建立world95／105分轴和appearance known2／3，25项维护fixture、C2实际数据QA及其C1真实产品失败保持当时身份；本批原生数据和descriptor未变，相关覆盖数字保持，不回改上批为facet8或已完成本次控件原位呈现。


`entity-contract-repairs-2026-11-04`曾绑定index28,779,331、其52输入／40JSON／182,133,735字节及维护schema3。彼时描述ready1594／3756、分类33／35、coreFacts domain1222／3245及basic372／511，正向事实1174／3064、unrecorded403／672，known1164／3050、partial10／14、unknown224／301、not-assessed196／391；这些是场景角色修复前的当时值，不回改为本批已证明出现语义。原植物brief／双身份与加工条件修复保持其执行身份。

`entity-readiness-2026-11-04`绑定index28,108,786及其52输入，正式strict38模型／12页／12报告／562源／26负例，72有效功能（16组C3新执行＋56组C2精确绑定）／6实看图／原预算8组40UI性能保持当时身份。彼时22项维护fixture及非空brief检查没有发现植物类型undefined，后批新增语义核对后修复，不回改成此前已认证完整。

`catalogue-prerequisites-2026-11-01`于11-02本地接受index28,042,650及其52输入、72功能／6图／8组40性能／strict560源。彼时descriptor1 ready1564／3726、职业unavailable30／30、main1509／3449、植物linked55／277；positive1096／3014、unrecorded451／692，设备known31／44＋partial9／9，均保持当时身份；线上5f7ecb3仍使用该产物。

`detail-links-repair`合同2曾绑定index27,919,130及其52输入，当时56功能／6图／40性能、38模型原字节相同及12项维护fixture保持身份。`entity-coverage-repairs`合同2绑定index27,911,828，[其80组归属／设备浏览器证据](../../outputs/checks/current/entity-coverage-repairs-browser.json)为76适用＋4不适用；原181项、内部对象与6／7设备修复见[原批记录](entity-coverage-repairs-2026-11-01.md)。最初合同1为index26,711,436，原1594／3757、并集3758、8归属分歧＋1未知和设备6／7待核，保留当时身份，不再作为当前输入。

下一接受批次或覆盖定义变化时，指定新receipt覆盖同用途current；当前52由下一相关接受批次整组替换。临时比较器与原始缓存按唯一schema3清理退出，不新增备份、哈希、产品领域或自动发布。
