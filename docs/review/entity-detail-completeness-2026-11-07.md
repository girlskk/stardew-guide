# 现有实体详情完善与验收

> 类型：验收记录；适用：Windows Chrome PC；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/detail-completeness-source-summary.json":{"batch":"entity-detail-completeness-2026-11-07","updatedAt":"2026-11-06T22:38:40.488665+00:00","status":"passed"},"../../outputs/checks/current/detail-completeness-browser.json":{"batch":"entity-details","startedAt":"2026-11-06T22:42:44.980Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","/artifact/bytes":29782547},"../../outputs/checks/current/detail-completeness-client-owner-pc.json":{"startedAt":"2026-11-06T22:42:44.525Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","status":"passed"},"../../outputs/checks/current/detail-completeness-packaging-post-audit.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","status":"passed"},"../../outputs/checks/current/detail-completeness-strict-contracts.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","status":"passed"},"../../outputs/checks/current/detail-completeness-native-comparison.json":{"candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","status":"passed"},"../../outputs/checks/current/detail-completeness-performance-after.json":{"batch":"entity-details-item-reference","startedAt":"2026-11-06T22:49:53.916Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","/artifact/bytes":29782547,"status":"passed"},"../../outputs/checks/current/detail-completeness-catalogue-performance.json":{"batch":"comprehensive-catalogue-2026-11-06","startedAt":"2026-11-06T22:51:31.493Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","/artifact/bytes":29782547,"status":"passed"},"../../outputs/checks/current/detail-completeness-post-validation-audit.json":{"batch":"entity-detail-completeness-2026-11-07","recordedAt":"2026-11-06T23:13:00.885229+00:00","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","status":"passed"},"../../outputs/checks/current/detail-completeness-post-cooking-final-audit.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","status":"passed"},"../../outputs/checks/current/detail-completeness-domain-post-audit.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\candidate9\\index.html","status":"passed"},"../../outputs/checks/current/detail-completeness-delivery.json":{"batch":"entity-detail-completeness-2026-11-07","recordedAt":"2026-11-06T23:13:20.491979+00:00","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\detail-completeness\\build9","status":"passed"}} -->

保留用途：现有实体详情完善与验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

本轮按“完整排查→集中修复→集中验证→完整复查”实施，完成后再处理下一批问题。正式本地产物已交付为 `index.html`，29,782,547 字节，绑定 `work/.build/detail-completeness/build9`。15项正式输出及4项完整功能基准均实际读回；未提交、推送或远程发布。覆盖清单独立复核通过，统一清理已实际执行且待删除目标无残留。首轮清理的同进程after因维护读者状态断言提前退出，保留这一验证限制；实际正式产物独立读回及末轮375原字节复核通过，具体边界见末节。

用户最新范围仅为 Windows Chrome PC，主视口1920×1080，次视口3840×2160。旧共同窄屏呈现不再维护，独立手机前端工作不在本轮实现；其现役源码和core／mobile／tooling构建根保留。20类新增全集继续延期。本轮复用现役详情、通用客户端和各领域公开接口，不建立第二套综合图鉴详情。

## 具体修复

- 普通对象自身资料覆盖原版807／Mod2441个已收录ID，补充鱼饵、钓具、肥料、能力书、已收录功能及任务用品、场景对象的真实规则。魔法鱼饵现在有作用范围、自身配方、配方学习费用和成品兑换；实际每次制作5份、5齐钻兑换20份与20齐钻购买配方分别表达。
- 补充鱼类原生捕获方式、难度、运动及体长参数，设备操作与真实限制，现有怪物的行为／保护／击杀机制，服饰特征及技能经验曲线。原生未证明的专属行为不编造。自动采集器165回归既有目录，主目录原版1540／Mod3480行；没有按名称合并实体。
- 只显示当前口味，合法星级合并；普通打开选择权威来源支持的合法默认，显式非法选择不静默回退。补齐9个既有Mod加工物的原生状态，包括香草干；原生工厂标记使用真实成员。合法原味果酱344的鱼塘自身价160g、工匠224g由既有原生规则提供，不套用其它水果口味。
- 原料指定物品只显示一个原位链接，泛化类别保留要求、数量和品质条件，不展示全候选云。相同机器原生规则依输入／输出／条件／数量／耗时等结构化字段归组；保留实际不同分支和全部原始来源身份。获取途径集中为表格，修复磨坊来源的related身份重复，原版3／Mod8个产物的来源、设备跳转和历史返回恢复。
- 生长、农业学家、肥料及适用临水条件位于同一种植区域，只有一个当前成熟值。设备事件开关沿真实生效范围，苏珊制作技巧仅在原生支持的12／15／163设备显示，不能因为其余设备没有真实分支就添加无效开关。局部条件不写回全局条件或游戏配置。
- 售价按结构化 `priceItemIds`、自身配方按 `nativeRecipeId` 去重。已有全品质价格不再重复铺鱼籽、加工价或当前收获物价格；其它收获物、咖啡豆等没有重复覆盖的价保留。显示最多一位小数，原始计算值不截断。
- 星之果实434改为永久最大体力增加34，并恢复至新上限，退出普通恢复250体力的错误。BF四本书实际授予7／6／5／6份配方，作者旧描述同步修正并保留原证据。21个既有Mod使用物品及日记残页、压力喷头、神秘盒、怪物香氛等补充自身作用；香氛不再作为普通食物显示恢复列。
- 完整复查后再集中补齐卡利科三花蛋的兑换用途、金色标签的获取及每次兑奖消耗1、星之果茶的每日／每周赠礼次数例外、高地金钥匙的牢房事件用途和条件。金色标签的已证获取同步进入目录捕获摘要；没有生成奖励、NPC或任务全集。
- 当前facet9、料理13、作物page5、设备4直接采用现役结构。鱼加工必需的品质／preserve与步骤连续性、普通作物完整生长场景、公共引用及可显示单元格严格校验，缺字段直接失败。各页面唯一owner取消与释放公共客户端，鱼类子视图退出重复所有权。

此前明确删除的反向料理用途、全部生产加工关系、物品与怪物／区域反向掉落、通用锻造及弹弓弹药大表均未恢复。新增内容只表达对象自身有证据的规则。

## 实际验证与执行身份

| 范围 | 最终证据 |
| --- | --- |
| 源码／规则 | [source-summary](../../outputs/checks/current/detail-completeness-source-summary.json)：114项均有当前通过记录；完整首轮107／114，失败归组后续验，最后受影响5项一次通过。历史299次注册执行及33次失败各保留真实记录，不冒称一次fresh114全绿 |
| 实际PC功能 | [browser](../../outputs/checks/current/detail-completeness-browser.json)：112／112，file／HTTP×原版／Mod，Chrome156.0.8078.80，运行错误0；9张1920／4K实际截图逐张复核 |
| 客户端生命周期 | [client-owner](../../outputs/checks/current/detail-completeness-client-owner-pc.json)：36／36；六个embedded owner及三个真实存在的standalone owner，委托式API／listener计数明确记录，不以关闭弹窗冒充释放 |
| 打包与合同 | 12页完整绑定、160显式输入、每环境144真实fragment；[packaging](../../outputs/checks/current/detail-completeness-packaging-post-audit.json)79／79、[strict](../../outputs/checks/current/detail-completeness-strict-contracts.json)316／316、料理29／29、战斗90个实际查询及formal assembly的38模型／12页／26拒绝用例通过 |
| 原生值保护 | [native comparison](../../outputs/checks/current/detail-completeness-native-comparison.json)：38模型，24模型全链原值保持、14模型存在已核准变化，0失败；forging→C6→C7→C8→C9四阶段分别保留。最后C8→C9仅7条自身效果及2资源4个精确变换，不合并跨阶段叶数、不豁免整份料理 |
| 性能 | [详情](../../outputs/checks/current/detail-completeness-performance-after.json)与[目录](../../outputs/checks/current/detail-completeness-catalogue-performance.json)各8组／40样本，原固定预算全部通过，没有放宽预算；详情中位数原版首次447.7–462.4ms、缓存178.9ms，Mod首次1295.3–1299.5ms、缓存392.9–396.8ms |
| 验证后完整复查 | [post aggregation](../../outputs/checks/current/detail-completeness-post-validation-audit.json)：5,020主目录全部重新查询；料理3,248默认、9,332合法变体，本域1,439默认、6,910变体、2,006链接、2,736生长、372设备组合、20严格负例均通过；重复正文0、确认运行问题0 |

512子集覆盖明确区分执行身份：[最终料理复查](../../outputs/checks/current/detail-completeness-post-cooking-final-audit.json)在C9重新核1,249,792对象成员、4,067,328变体成员、831,488自身效果／来源作用域，实际重查受影响默认4,608／变体2,816次；[领域复查](../../outputs/checks/current/detail-completeness-domain-post-audit.json)重新核375,808入口范围／838,656候选状态，受影响默认3,072／变体1,024次。C8数百万未受影响成功API在严格模型／资源资格成立后保留原执行身份，不标为C9新执行；原失败全部退出复用集合。9目标1,291原生状态的原生枚举在C8实际执行，C9核完整variants不变并逐值比较状态／售价，报告不冒称新枚举。

验收工具自身错误也与产品问题分开：BF作者旧配方数、泛蛋类被误当指定鸡蛋、compiled core装载、standalone整HTML等同、Combat激活返回值、跨VM数组原型均按现役明确合同修正；先完整收集，再限定续验。source-summary曾漏嵌早期记录的声明已据真实原件修正，没有重造历史命令或失败。

## 证据与剩余限制

实际semantic清单30项；有限 `entity-detail-content-2026-11-07` 为10项／11文件，保留真实消费者。本次四个最后补充也复用现役证据，未重复采整类源码。旧人工Wine／Juice／Jelly／Pickles别名已退出维护比较；产品没有旧设置迁移、旧键恢复、双格式读取或兼容按钮。当前合法选择仍按现役版本保存与恢复；游戏原生规则方法不是旧用户数据兼容。

对337条“只有售价”观察完成语义核对：304条是普通材料／矿物／古物或已有足够原始说明，7条已证缺口已补；剩余26条／24个ID为两个地契、三个RSV失物、五个SNS书形物品、十二个LostPage以及449／930，额外使用／交付／捐赠规则待证，不按名称补功能。还保留9个场景对象出现资料未核、部分钓点入口不全、`EastScarp_PirateShip|`独立入口未知、`SVE_Razor_Trout`缺原生Data/Fish等既有限制。共享MapPath不能合并地点，`ready`不代表全游戏资料穷尽。

## 本地交付与清理

[交付回执](../../outputs/checks/current/detail-completeness-delivery.json)记录15项正式文件、index最后替换及完整读回；4项功能基准包括完整index与两份bundle gzip，解压后的完整JSON与接受bundle相等，不以原始空白差异冒充内容变化。

本批接受集合为build9内52文件／40JSON／191,138,878字节：两环境各19模型、完整bundle和6报告。core／mobile／tooling三棵现役树保护排除，PC使用的compiled core仍是295项生产输入之一，另有8入口输入。目录台账按本次回执刷新为1595／3757覆盖身份、1540／3480主行，独立校验66本地链接通过；不是全游戏完成率。

唯一schema3工具经固定Windows PowerShell5.1.26100.9711／Desktop执行两组不同目标的Plan／Apply，各一次：首组207实际目标、7,073文件、3,552,851,980字节及814目录退出（另1项在执行前已不存在），包括19份被自含source-summary等替代的结果；末组删除3个纯runpy旧解包命令、3文件／981字节，当前tools/sources三入口及11项检查通过。总计210实际目标、7,076文件／3,552,852,961字节，无删除重试、拒绝、原生错误、待删残留或保护缺失。默认Restricted、五scope Undefined，未改策略或ACL。没有自动修改Git索引。

清理汇总（当时输出：`outputs/checks/current/cleanup-verification.json`）如实区分验证身份：首轮原生工具因3个保护排除树仍存在而报告partial，但eligibleRemaining为0；临时独立reader误要求complete，在比较前后字节前提前退出，因此不声称首轮375原字节完整保持。其后实际独立读回正式index等完整基准、12页、12报告、两完整gzip及714资源绑定通过。末轮同一reader进程实际比较375原字节及43,763保护文件metadata全部一致；不能倒推为首轮新快照。三树以外缓存恰52文件，三树保留；原始图、候选、冻结执行副本、诊断脚本及被替代旧接受树均用途结束退出。
