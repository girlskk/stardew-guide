# 职业分支、奖励统计与附魔结果

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-branch-reward-completion.json":{"batch":"combat-branch-reward-2026-10-28","completedAt":"2026-10-27T17:51:18.986412+00:00","status":"complete"},"../../outputs/checks/current/combat-branch-reward-validation.json":{"batch":"combat-branch-reward-2026-10-28","status":"passed"},"../../outputs/checks/current/combat-branch-reward-browser.json":{"batch":"combat-branch-reward","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-branch-reward\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-branch-reward\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/combat-branch-reward-delta.json":{"batch":"combat-branch-reward","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-branch-reward\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-branch-reward\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/combat-branch-reward-c2-projections.json":{"batch":"combat-branch-reward","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-branch-reward\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/combat-branch-reward-performance-after.json":{"startedAt":"2026-10-27T17:41:01.871Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-branch-reward\\candidate2\\index.html","/candidate/bytes":24698023}} -->

保留用途：职业分支、奖励统计与附魔结果的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-28完成实现、实际产物验收、本地交付及唯一清理。前置正式24,679,923字节，C1为24,697,258字节，最终C2为24,698,023字节。事实直接6，战斗偏好7／combat-v7，外壳v7及261项生产输入保持。保留用户原有工作；未提交、推送、部署或核验线上。R0至R7不重启。

[最终完成回执](../../outputs/checks/current/combat-branch-reward-completion.json)汇总真实C1／C2来源、72个最终身份、性能、交付和独立清理核对；文档与回执收口不重复构建或已完成检查。

## 产品结果与职责

职业主表用branchFirst／branchSecond两个平级语义列，分别展示一个5级职业与其后续两个10级职业。各10级职业独占一个block行，保留原生branch.id、前置关系和原职业树详情；两列均可进入该技能职业详情。五套独立技能全部验证，原版没有独立技能明确不适用。显示槽允许按现役文字查询优先呈现，不能据列位反查职业身份。等级解锁继续复用已有物品详情。

附魔主表按operation.id＋result.id的稳定复合身份逐结果展示，entityId仍引用原完整操作；两环境均为17种主附魔＋8种先天结果，共25行。名称、效果分列，材料、费用、方式和条件仍有明确列；一次结果的多项effects保留在同一行。点名称进入原有完整操作详情，携带原生resultId，显示对应附魔标题、标记并滚至对应结果；返回栈保留此状态。

结果name按原生GetName语言键读取已采集官方中文，不从格式化text按冒号拆解；例如原硬编码史莱姆杀手／收集改为证据中的史莱姆专杀／刮泥。effectText由本结果完整effects唯一生成，原先仅重复名称的17个text退出，8个先天text的生成／等级条件继续保留。原生效果、适用对象及继承判断的来源在result.sourceRefs明确标记。

独立review在C1发现结果行继承父操作的较宽目标范围，可能使钓竿附魔通过近战筛选。C2补显式targetKinds／targetText，模型行、筛选和选中结果详情都消费本结果范围：5个主武器附魔及8个先天为melee，其余12主附魔为tools；钓竿／斧／喷壶等准确说明保留。Efficient原生允许钓竿，Swift排除钓竿和喷壶。另将顶层resultId从普通字符串搜索排除，身份字段不产生无可见文字的搜索命中。没有按中文条件解析适用关系。

装备详情的“相关完整操作”由Model.itemRelatedOperationGroups按primaryView归组，App显式提供分类、显示名与原生operationIds。每类只显示一个锻造／附魔等入口，View先关闭当前详情，再通过现役navigate进入相应锻造分类。制作获取来源的独立操作详情仍有真实消费者，不随此导航优化删除。未新增公共路由或第二套弹框。

## 7与28的实际原因

来源审计（当时输出：`outputs/checks/current/combat-branch-reward-audit.json`）读取前置已接受schema5的全部74原版＋339 Mod已知组合，共413组。各方向原生rule／raw roll／机制／概率／条件／sourceRows签名相同，范围泄漏0；本例没有把其它地点的奖励串入。问题来自三套显示计数：怪物主表仅数直接物品，地点主表数所有固定物品，刷新地点按钮又数包含动态查询的所有奖励行。

矮人哨兵×火山地牢的实际范围为：

| 范围 | 唯一固定物品 | 动态物品查询 |
| --- | ---: | ---: |
| 直接奖励 | 7 | 0 |
| 通用条件奖励 | 21 | 1 |
| 两者并集 | 27 | 1 |

钻石(O)72同时来自两类规则，所以7＋21不能相加成固定物品总数；旧28行中另有一项原生GameLocation:monsterDrop:post-list查询，它也不是第28种固定物品。413组都涉及通用及非固定奖励，原版30组／Mod142组存在直接与通用物品交集，因此统一修正全部生产者与消费者。

Model在同一dropLinks上唯一生成rewardSummary：specific／common／all各有itemIds、itemCount、queryCount、specialRuleCount，另给sharedItemIds及明确countText。all按原生ID独立取并集。两主表、刷新地点行、地点怪物行、monsterLocationRewardSummary和临时详情均消费同一口径；选中某奖励后统计只限筛选范围。动态查询与特殊规则按项说明，不混作物品种数。未知地点、区域独立、空资料没有扩大到全集，事件／存档进度也不裁剪公开资料。

## 奖励说明的精简

原入口只要存在case便无条件显示，展开重复主行数量、概率和条件，意义不足。现在inlineConditionParts／inlineNoteParts直接呈现共同说明及独立判定次数；detailGroups仅含额外情况映射、条件和真实变体差异。没有额外信息时不创建入口，有差异才显示“查看不同条件”。

相同原生机制、数量概率及适用条件的普通表情况可合并展示，原caseIds／cases／variantIds／members仍完整保留；不能仅因中文相同就误合原生条件。原版史莱姆泥、谜之盒、金色谜之盒直接看主行；浅层矮人卷轴I的8个同机制怪物情况不再各重复一张卡。齐钻等不同触发条件继续分别列示。Mod史莱姆泥保留普通／配置差异和20组真实配置条件，旧粗投影的18组会误合两项隐藏条件，现依据raw roll.conditions保护。展开变体只列不同条件，数量／概率已由上层完整表达时为null，不再显示“同上”或重复整列；共同地点也不反复列出。

所有展示去重仅作用于完整文字或结构化语义副本，不删除原始roll、独立判定、权重槽和证据；互斥概率仍不相加。跨condition／note的相同完整字符串在模型投影中只保留一处，View不靠DOM反推规则。

## 实际验收与失败记录

[最终定点汇总](../../outputs/checks/current/combat-branch-reward-validation.json)接受12个唯一登记检查：C1未受影响的奖励展示／runtime／两codec检查复用，C2八项包括catalogue、rules、模型、View、renderer、input-set和两个实际产物检查通过。模型显式读取build2，重新核413组合与完整原生签名。原首轮旧文案、旧schema5调用期望和测试DOM复合ID选择器的三个失败保留原失败回执；通过位置单独指向C2，不改写原结果。另两项Python原生metadata／scope定点、fixture模型定点及View检查消费者定点分别记录。check runner原26项先通过，随后仅新增显式build参数回归1项通过，不冒称一次执行27项。

[实际浏览器](../../outputs/checks/current/combat-branch-reward-browser.json)为9 case×两协议×两环境×PC／手机模拟，共72个最终唯一身份通过；实际77次＝73通过＋4检查适配失败。C1执行19次，16通过、两项旧地点入口和一项compact展开按钮误计失败，精确停止自有Node24240／Chrome树；C2必要执行58次，其中一次技能名称空白断言失败，余57最终接受。最终15个非附魔C1身份通过精确投影复用，57个身份实际来自C2，不称72个都在C2重跑。

技能失败是作者name包含换行而Chrome正常white-space将其折为空格；DOM保留完整名称，按原生ID定位、textContent原文、可见性及独立几何分别核对后，仅重测该身份通过。另一次只读DOM诊断明确非登记case，不混77次。附魔新增mixed父范围／窄结果fixture与全部25结果逐目标类型下拉独立truth核对，避免只比同一个过宽模型。装备分类入口核无operation弹窗及正确目标路由。Windows Chrome156.0.8078.48、Node24.22.1；PC1366／390px触摸模拟、file／HTTP、原版／Mod，无真机或iOS新承诺。

root实际查看C2两列职业、选中附魔、Mod奖励差异与原版手机矮人哨兵地点详情四张图；agent另查看技能诊断图。其余截图仅自动采集，不称全部人工看过；截图与诊断随本批唯一清理退出。

[完整有限差异](../../outputs/checks/current/combat-branch-reward-delta.json)保护36份非战斗JSON、12份完整报告、10非战斗页及完整assembly全字节不变；两combat仅schema5→6及25附魔结果精确当前producer值，其余全部深度相等。8资源完整字节替换、有序parts／literal／identity和输入结构不变；完整renderer／外壳／522冻结源绑定通过，22负例拒绝。[C1→C2](../../outputs/checks/current/combat-branch-reward-c2-projections.json)只25结果targets／必要refs、model的3个精确变化及View的1个变化，其余所有字符／业务事实保持，支持前述复用。

性能前测（当时输出：`outputs/checks/current/combat-branch-reward-performance-before.json`）[与后测](../../outputs/checks/current/combat-branch-reward-performance-after.json)仅PC测地点详情、怪物奖励、技能分支和附魔结果，共14组，每组前后各5个新上下文样本，原预算全部通过，errors0。原版技能两项明确不适用；只执行所选入口，不跑无关戒指／饰品。click capture到非空详情＋两paint口径不变，后测median19.4–50.9ms、最大51.9ms。附魔由旧操作行改为Artful结果行的意图范围明确，不说成算法提速。

## 本地交付与清理

本地交付（当时输出：`outputs/checks/current/combat-branch-reward-publication.json`）15输出使用现役adapter，index最后替换；正式24,698,023字节，完整基准及两gzip实际解压均等本批bundle。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）实读正式index、38完整模型、12页／12报告、26负控和522冻结源通过。

固定原生PS5.1.26100.9711 Desktop在Plan前实读Restricted／五scope Undefined。最初只读策略查询因自动发现PS7 Security7的unsigned types而加载失败，明确加载原生已安装Security3后成功读取；不是Plan／Apply或删除启动拒绝，未改环境、策略或ACL。随后唯一schema3 Plan、root完整before、独立完整before（当时输出：`outputs/checks/current/cleanup-independent-review.json`）、一次Apply及预加载stdin的独立after（当时输出：`outputs/checks/current/cleanup-verification.json`）均通过。

131缓存目标／1,445文件／667,246,248字节退出；152目录、空8／单113／多10，缓存外废弃0。52保留／65保护／内置7／excluded0，残留／错误／缺失0。after实读.build精确52文件／40JSON、15正式输出、完整6页×2、两gzip、两料理及两combat载荷、261源和413证据／251联合原生证据ID引用闭合。旧候选、旧比较输入、冻结副本、图片、探针和一次性脚本退出；其清理前真读结论保留，不冒称清理后重读。当前比较输入combat-branch-reward/build2，下个明确接受批次整组替换。
