# 地点说明、查询上下文、装备对比与技能资料

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-query-comparison-skills-browser.json":{"batch":"combat-query-comparison-skills","startedAt":"2026-10-26T14:10:09.612Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-query-comparison-skills-equipment-consumers.json":{"batch":"combat-equipment-query","startedAt":"2026-10-26T14:11:07.752Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-query-comparison-skills-player-consumers.json":{"batch":"combat-player-summaries","startedAt":"2026-10-26T14:11:07.752Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-query-comparison-skills-monster-consumers.json":{"batch":"combat-filter-monster-details","startedAt":"2026-10-26T14:11:07.752Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\candidate\\index.html","status":"passed"},"../../outputs/checks/current/combat-query-comparison-skills-history-consumers.json":{"batch":"combat-unified-rewards","startedAt":"2026-10-26T14:11:07.752Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\candidate\\index.html"},"../../outputs/checks/current/combat-query-comparison-skills-performance-after.json":{"startedAt":"2026-10-26T14:25:55.480Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\candidate2\\index.html","/candidate/bytes":24598891},"../../outputs/checks/current/combat-query-comparison-skills-delta.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\build3","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-query-comparison-skills\\candidate3\\index.html","status":"passed"}} -->

保留用途：地点说明、查询上下文、装备对比与技能资料的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-26，按[专项合同](../plans/combat-query-comparison-skills.md)完成实施、实际验收、本地交付及唯一清理。前置index24,578,194字节，最终C3正式[index.html](../../index.html)24,598,881字节／64.656秒。三次构建分别绑定C1、C2、C3，不把分次结果冒称一次全新执行。未提交、推送、部署或重新核验线上。

## 结果与职责

数据适配把突变虫穴生成机制转成玩家说明，原生函数／图块标记不进入页面。C3再移除被误标为进入条件的重复生成段落和无事实内容的区域占位；未收录独立进入资格时明确空字段，不猜测任务条件。采石场和骷髅洞穴使用玩家楼层表述，内部77377和121仍完整保留供范围规则计算。两处Custom原生地点按正式SVE中文键显示为城堡村前哨站、铱矿场，来源按原生ID闭合。

怪物列表点击名称、刷新地点、掉落奖励时携带已应用的原生locationId和rewardItemId。Model.monsterDetailRelations提供指定pair的结构化地点／刷新行，原概率候选池不裁剪；Application组合筛选使用唯一rewardRowsFiltered检查实际地点与奖励交集，避免“在A出现、只在B掉落”误命中A＋奖励。详情标明范围，奖励搜索初始化为列表选择，私有history保留当前临时选择、完整奖励区形态、折叠、焦点和滚动；清空搜索后再下钻返回也不丢表。不增加公共路由或详情持久化。

Application按原生装备category唯一持有临时候选篮。名称左侧操作列可增删，候选区可移除／清空；2–4件同类装备才可开始，跨类、重复、未知和第5件有明确处理。比较继续原表及排序／列设置，暂收起普通筛选，不用搜索裁掉已选；返回全部恢复原筛选，移除不足两件自动退出。各分类候选独立，离类／停用结束模式并保留同一应用候选，环境重建／刷新／释放清空。候选不写偏好，不读取DOM或名称反推身份。

五套独立技能退出无用effect筛选的状态、候选及匹配链；偏好直接schema4／combat-v4，不读旧键。装备新增固定comparison语义列，name第二固定，操作列不可排序；合法当前列选择仍保存。技能主表改为有限等级／分支摘要及成长规则，完整信息仍可搜索；Model.skillProgression按原生level及parentId提供逐级列表与职业树，缺前置明确列出，重复和环明确失败。五套各10级、2个5级根节点及各2个10级子节点均覆盖。原完整作者章放“技能说明”折叠，默认不铺重复整章。

法术之道4级按原生授予和配方填充为最大以太值＋10、镜影术、传送法阵配方，未填模板退出且配方只出现一次；吟游诗人坐骑名使用通用称呼，圣骑士设置模板转玩家文字，作者章每级生命10按原生实际5修正。升级数值本身及职业关系未改，来源证据和独有说明保留。产品事实schema4、259生产输入及413战斗证据保持。

## 实测发现与修复

C1新矩阵实际完成43项：29通过、14失败、另5项尚未执行。7项真实宽度失败来自公共测宽桌面最低64px、手机固定身份最低96px，实际操作列70／96px覆盖局部52px，而名称偏移仍52px。已停止精确匹配的本批Node测试进程，保留实际收据；没有将未执行项记通过。

实现前更新合同后，由唯一shared/table-autowidth消费可选fixedWidth正有限CSS像素，comparison声明52。初始、内容／容器变化、隐藏／重排和colspan均保留明确预算，桌面先扣固定宽再伸展其他列。缺省时不新增布局key字段且严格走原公式；null、0、字符串和非有限值拒绝。Columns只消费该值设置名称偏移变量，不在测宽后另写覆盖；公共宽度没有比较业务。所有六模块完整shared资源替换纳入有限比较，未声明宽度的旧域业务和测量结果保持。

另外7项查询失败是验收清空搜索后未关闭按约定展开的全部候选，直接点击被遮挡的奖励。测试改用正常Escape关闭后再下钻，没有修改产品搜索行为或使用强制点击。C2复测全部比较／查询32身份及缺失技能1身份，33项全部通过。真实横滚核52±2px、名称紧接操作列且不重叠；武器、戒指、鞋子的实际原表比较均验证。C3实际视觉将比较容器改为div role=region，使现有内页section归零样式不吞掉留白；不改共享样式或业务。

## 检查与实际页面

核心账（当时输出：`outputs/checks/current/combat-query-comparison-skills-checks.json`）7个不同登记检查接受：combat-model、combat-view、combat-runtime、combat-renderer、input-set、actual-combat、actual-payload。登记执行为C1七项、C2五项、C3四项，保留各自身份；共享宽度、数据文案和26个检查入口合同的定点结果另列。不为文档、清理或验收选择器修改重跑整批。

纯模型另覆盖九装备分类各自2／4／第5件限制、原生itemId不同于装备记录ID、跨筛选比较及释放；技能稳定等级身份、全部前置、缺父和环；地点奖励实际交集；内部楼层事实不变。共享宽度反例覆盖desktop／compact／standard、变容器、长内容／nowrap、colspan、隐藏恢复、物理重排、改宽、全固定及非法声明，原有精确结果保持。第一次宽度检查末尾旧鱼类夹具仍用schema1，被当前schema2守卫拒绝；只修测试夹具为当前2＋machines，没有改变产品guard。

早期DOM断言错误要求操作列没有排序按钮，现役shared需要disabled节点挂载；测试按禁用、tabIndex=-1、隐藏箭头及点击不改排序验证，打印整个DOM图的诊断耗时不算产品性能。新浏览器重置定位改为桌面control-group的真实按钮；检查入口新契约仅修Windows路径斜杠，原25项加修正后的新1项接受。均不作产品缺陷或虚构通过。

[新矩阵](../../outputs/checks/current/combat-query-comparison-skills-browser.json)48不同身份／84实际执行：最终接受C1未受影响技能7、C2比较／查询与补齐技能33、C3地点8。[四份装备](../../outputs/checks/current/combat-query-comparison-skills-equipment-consumers.json)、[玩家奖励](../../outputs/checks/current/combat-query-comparison-skills-player-consumers.json)、[怪物子表](../../outputs/checks/current/combat-query-comparison-skills-monster-consumers.json)、[来源历史](../../outputs/checks/current/combat-query-comparison-skills-history-consumers.json)保留C1实际64身份，按完整差异及未声明宽度精确结果绑定。总计112不同身份／148实际case执行，最终全部接受，页面／控制台／请求错误0。

浏览器Windows Chrome155.0.8059.85，file／HTTP×原版／Mod×PC1366／手机390触摸模拟；原版无独立技能时验证导航不显示，不把不适用说成技能实测。人工查看C2八张及C3四张实际图，覆盖对比、查询范围、技能树、逐级、采石场与最后突变虫穴／留白；其它自动图不声称逐张查看。视觉工具首次同hash跳转忘关弹框，仅修工具正常关闭，没有改产品。所有临时图片随后退出，无真机／iOS新承诺。

## 性能、差异与本地交付

[性能](../../outputs/checks/current/combat-query-comparison-skills-performance-after.json)沿同方法、同预热顺序、同预算，4个受影响详情入口×两协议×两环境＝16组，前置80计时、C1后测80、共享修正后的C2后测80，均无错误并通过原预算。C2地点median原版38.4–38.5ms／Mod89.2–89.5ms；其他入口median19.5–38.4ms。C3只指定BugLand展示及非业务容器，不改被测奖励／来源／Woods动作或测宽规则，因此明确保留C2成绩，不冒称C3新测。

[最终有限比较](../../outputs/checks/current/combat-query-comparison-skills-delta.json)保护36非战斗模型、12报告；两combat只接受明确原生ID的展示白名单。两完整bundle／12页仅允许8个战斗JS／CSS、唯一比较区模板插入、combat数据输入及单个shared测宽资源完整替换；其它资源和字面保持，518冻结源／552片段及6反例通过。C2范围（当时输出：`outputs/checks/current/combat-query-comparison-skills-c2-projections.json`）确认与C1的38模型／12报告全等，生产只四个呈现资源变化；C3范围（当时输出：`outputs/checks/current/combat-query-comparison-skills-c3-projections.json`）确认36模型／12报告不变，combat仅BugLand两空展示字段，源码只数据适配与模板变化。规则数值、概率、重复roll、内部楼层和职业前置完整保护。

本地交付（当时输出：`outputs/checks/current/combat-query-comparison-skills-publication.json`）15输出index最后替换，完整基准及两gzip真正解压等于当前完整bundle。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）实读正式index、38模型、12页／12报告、26负控及518冻结源绑定通过。线上本批没有部署或重新核验。

## 清理与保留

原生PS5.1.26100.9711 Desktop实读effective Restricted、五scope Undefined；唯一schema3固定Plan→独立全部before→一次Apply→预加载stdin after均exit0。148缓存目标／2154文件／995,017,949字节退出，无缓存外删除；52保留／68保护／内置7／excluded0，残留、错误与缺失0。独立核对231目录、空15／单116／多17目标、全部绝对范围、reparse、交叠、文件长度与Plan集合，没有拒绝、重试、换入口或系统策略／ACL变更。

独立删除后读回（当时输出：`outputs/checks/current/cleanup-verification.json`）确认.build精确52文件／40JSON，15正式输出、完整基准／两gzip／12页及料理combat各两实际载荷，259当前源及413证据／238原生引用闭合。候选和518冻结副本只继承真实删除前实读，不假称删除后重读。旧52、三轮候选／冻结副本、浏览器操作和一次性工具退出；当前52比较输入为combat-query-comparison-skills/build3，下次明确接受批次整组替换。前批原生掉落范围及来源规则仍按既有规则记录维护，其数字和旧路径保持历史身份。
