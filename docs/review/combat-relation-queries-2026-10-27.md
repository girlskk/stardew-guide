# 怪物、地点查询与装备来源比较

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-relation-queries-browser-provenance.json":{"batch":"combat-relation-queries","/candidates/C1/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\candidate\\index.html","/candidates/C2/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\candidate2\\index.html"},"../../outputs/checks/current/combat-relation-queries-browser-c2.json":{"batch":"combat-relation-queries","startedAt":"2026-10-26T17:11:33.102Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\candidate2\\index.html"},"../../outputs/checks/current/cooking-ingredient-overview-browser.json":{"batch":"cooking-ingredient-overview","startedAt":"2026-10-26T17:08:49.706Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\candidate\\index.html"},"../../outputs/checks/current/combat-relation-queries-performance-after.json":{"startedAt":"2026-10-26T17:18:04.918Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\candidate2\\index.html","/candidate/bytes":24624836},"../../outputs/checks/current/combat-relation-queries-delta.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/combat-relation-queries-c2-projections.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-relation-queries\\candidate2\\index.html","status":"passed"}} -->

保留用途：怪物、地点查询与装备来源比较的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-27。本批遵循现役四层合同和原生身份规则；前置正式产物24,598,881字节，完整比较输入为combat-query-comparison-skills/build3。R0至R7保持完成。本批只推进本地正式文件，不提交、推送或发布。

## 实现与合同

怪物奖励、地点怪物／奖励及怪物地点概览按原生选中ID稳定置首，只改变有限概览，不改变行排序和事实数组。其它模块同类正向实体查询只有料理原料反查：直接／间接用途的显示槽沿已证native candidateItemIds匹配优先；配方槽、ingredientFacts、数量和类别原文、食物＋饮品及Buff顺序保持。自由文字、排除项与多选设备不按此规则重排。

monsterSlayerRows从slayerRewards.monsterIds提供相关目标、总击杀要求、奖励和领取条件，面向所有进度，不读取个人存档。monsterLocationRewardSummary是两方向本地点奖励的唯一摘要；怪物刷新地点表新增第四列，与地点怪物表均打开同一monster-drops详情并携同一原生pair。

固定物品的怪物／区域来源改为怪物、地点、数量、概率、条件五列，每个monster/location pair一行；区域独立和未知地点明确区分，不把null扩成全集。原生复合身份不依赖中文或路径文案。itemDropSourceRows的规则情况惰性，视图每页40行，只消费当前页并释放表格监听；页码与展开、焦点和内表滚动一起恢复。黑暗剑实际原版2／Mod15来源，蛙卵75／340来源用于分页全集验收。

近战类型直接消费原生weaponType，按实际0→3运行时规则统一剑0／3、匕首1、锤／棍棒2。偏好直接schema5／combat-v5，只有近战增加weaponTypeId；旧结构不读取。比较仍用原表和每类2–4候选，临时highlightDifferences按语义列ID突出差异，排除名称、来源和获取列；排序、列移动／隐藏及退出均沿现役行为。原始数值、单位、条件、动作和效果原文参与比较；部分概率／持续时间尚在作者原文中，译文差异也可能突出，这是当前事实粒度的显示限制，没有以中文解析规则或把文字当身份。

地点新增临时单选monsterId／rewardItemId，按真实三者交集筛选，独立区域奖励不会冒充怪物奖励。名称、怪物与奖励三个详情入口均有统一双搜索。私有history携原生查询、页码、展开、焦点和滚动；没有新公共路由或持久化。换怪物后超出当前范围的已选奖励仍显示名称及明确状态，空结果可清空，下钻保持一致。

## 审查发现与修复

独立审查发现物品弹框宽度判断读取acquisition.rewardRows，导致分页前先计算全局奖励；已改为轻量drops存在性。发现不适用的已选奖励在候选收窄后显示空输入，但仍生效；统一选择投影现在保留native标签及“当前范围未收录此奖励”，不隐式清除双查询。

刷新规则、多个掉落情况中的适用怪物／地点／变体及来源链接原先部分丢查询范围，现显式传入该行奖励与pair；材料和产出通用链接不附带无关查询。怪物完整详情更换奖励后，现有地点与三类子入口同步更新native奖励ID。以上均属实际消费缺陷，已在候选2前修复并读回，最终验收按实际候选分别登记。

旧手机历史检查首次在tap前保存内表scrollLeft，浏览器在真实click前已将固定列链接滚动到可见位置；返回恢复的是click时位置。验收改在click捕获阶段读取真实导航前位置，继续采用原2px精度，没有放宽产品恢复约定。原失败执行保留真实统计，不称产品丢失。

## 实际产物验收

核心账（当时输出：`outputs/checks/current/combat-relation-queries-checks.json`）候选1七个不同登记通过：combat-model、combat-view、combat-runtime、combat-renderer、input-set、actual-combat、actual-payload。候选2只因实际view修改及新增用例重测相关检查，五项（当时输出：`outputs/checks/current/combat-relation-queries-checks-c2.json`）全部通过，包含actual-combat要求的model前置；其余已过项保持原执行身份。料理模型定点通过，两个新浏览器入口及对应registry契约分别通过；没有为文档、清理或检查修正重跑无关完整套件。

[最终身份账](../../outputs/checks/current/combat-relation-queries-browser-provenance.json)核对104不同浏览器身份全部有通过证据：[战斗专项56＝候选1未受影响24＋候选2受影响及边界32](../../outputs/checks/current/combat-relation-queries-browser-c2.json)，现役必要消费者40＝统一来源历史16＋装备8＋怪物刷新／奖励16，[料理原料8](../../outputs/checks/current/cooking-ingredient-overview-browser.json)。实际执行150次，128次通过、22次失败；20个身份首轮未通过，另有同一手机身份两次只读几何诊断。料理首轮8次均因验收循环未清上一个名称搜索而失败；清空后8次全过。新增每地点奖励按钮使旧检查全体导航数从1变5，现按顶层导航验证并保留pair验收；对应8次重测通过。最终没有未解决产品失败，正常页面／控制台／请求错误0。current中的候选1专项、初次统一来源与初次怪物详情收据仅保留仍生效的24／12／8成功身份，原始执行／失败数保留在精简身份账；被新收据替代的检查行与已删除图片路径不冒充当前材料。

环境为Windows Chrome155.0.8059.85，file／HTTP、原版／全部Mod、PC1366与390px触摸模拟。root人工查看候选1五张不同实际页面和候选2两张，覆盖手机来源、比较突出、桌面武器类型、相关讨伐与地点双查询／边界；子代理也查看其中两张，不重复计算为独有图。其它自动图不声称人工逐张看过。截图随后按用途退出，没有真机或iOS新承诺。

## 性能、有限差异与本地交付

前测（当时输出：`outputs/checks/current/combat-relation-queries-performance-before.json`）读取本批修改前正式24,598,881字节；[后测](../../outputs/checks/current/combat-relation-queries-performance-after.json)读取最终候选24,624,836字节。戒指来源、饰品来源、地点详情、怪物奖励四入口×两协议×两环境＝16组，各5次新上下文，前后各80计时，独占浏览器执行，同原方法／预热顺序／预算。16组全部通过，错误0；后测median22.5–76.8ms，单次最高77.0ms。没有因分页或新增交互放宽原预算。

[最终有限比较](../../outputs/checks/current/combat-relation-queries-delta.json)确认38业务JSON、12报告逐字节不变；两完整bundle／12页只接受8个完整combat资源、料理model.js及两个精确模板插入。518真实冻结源码、552真实资源片段绑定，21反例拒绝。[候选1→2范围](../../outputs/checks/current/combat-relation-queries-c2-projections.json)确认38JSON／12报告、其它10完整页及assemblies序列全等；两战斗页仅view.js变化，518源中516不变、552片段中550不变，另4反例通过。因此明确复用候选1 overview／native／comparison24及料理8，不冒称它们在候选2重新运行。初次delta在候选1冻结view与已修当前源码间正确拒绝，没有掩盖该源绑定失败；最终候选2接受。

本地交付（当时输出：`outputs/checks/current/combat-relation-queries-publication.json`）沿现役adapter更新15输出，index最后替换，正式24,624,836字节与候选相同；完整基准和两gzip真正解压等于本批bundle。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）读取正式index、38模型、12页／12报告、26负控及518冻结源通过。线上本批没有部署或重新核验。

## 清理与独立读回

唯一schema3工具按固定原生PS5.1入口Plan→独立全部before→一次Apply→预加载stdin after执行，全部exit0，无拒绝或重试，没有更改系统策略或ACL。131缓存目标／1457文件／665,883,087字节退出，缓存外删除0；52保留／68保护／内置7／excluded0，残留、错误与缺失0。独立before检查158目录、空11／单107／多13目标、全部绝对范围、reparse、重叠、文件长度与Plan集合。原生宿主配置策略在Apply后补读，实得5.1.26100.9711 Desktop、effective Restricted、五scope Undefined；该观测记录明确为after，不冒称删除前读得。

独立after（当时输出：`outputs/checks/current/cleanup-verification.json`）实查.build精确52文件／40JSON，正式15输出、完整基准／两gzip／12页、料理和战斗各两实际载荷、259当前源及413证据／238引用闭合。候选与冻结副本只保留真实before结论，不假称删除后重读。旧52、两轮候选／冻结副本、全部截图／原始诊断和一次性工具退出；当前52完整比较输入为combat-relation-queries/build2，下次明确接受批次整组替换。实现、验收、本地交付与清理均已完成，未提交、推送或部署。
