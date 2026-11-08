# 装备筛选与怪物刷新／奖励子表验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-filter-monster-checks.json":{"batch":"combat-filter-monster-details-2026-10-25","status":"passed","/checks/4/candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-filter-monster-details\\candidate2\\index.html","/checks/4/buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-filter-monster-details\\build2"},"../../outputs/checks/current/combat-filter-monster-performance-after.json":{"startedAt":"2026-10-25T11:22:09.015Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-filter-monster-details\\candidate2\\index.html","/candidate/bytes":24480727},"../../outputs/checks/current/combat-filter-monster-delta.json":{"batch":"combat-filter-monster-details-2026-10-25","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-filter-monster-details\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-filter-monster-details\\candidate2\\index.html"},"../../outputs/checks/current/combat-filter-monster-publication.json":{"batch":"combat-filter-monster-details-2026-10-25","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-filter-monster-details\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-filter-monster-details\\candidate2\\index.html"}} -->

保留用途：装备筛选与怪物刷新／奖励子表验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-25，按用户最新要求完成维护，正式本地index **24,480,727字节**，最终C2 build2构建63.480秒；C1为24,477,454字节／61.599秒。本批未提交、推送或部署，线上仍e9f90ab。

## 用户行为与分层

近战武器筛选改为额外效果，不再提供stat基础属性条件；伤害、速度、暴击、击退和防御继续按原值排序。其他装备基础属性筛选保留。衣物独立提供原生shirt／pants部位筛选，衣物和帽子增加固定attribute:none／attribute:present两项，并保留具体效果；匹配数量按其他条件计算，0项明确禁用，当前合法但暂不可用的选择保留。实际非共同效果的非零数值（含负值）或复杂非数值机制算有额外属性，0数值和共同刷新机制不计，不解析中文说明。

Definitions提供唯一身份和额外属性判定，Model提供slotId／hasExtraAttributes及显式匹配，State按表校验合法目录，Application提供效果／部位交叉计数，View只消费结果。偏好直接schema3／combat-v3，无旧键恢复或迁移；当前合法选择仍保存。产品事实schema2和capture1证据保持，不增加手机业务前端。

怪物图鉴两列统一命名“刷新地点”“掉落奖励”，地点表奖励列同步。短概览可点击打开同一弹框子详情：刷新表每原生地点一行，列出刷新方式、数量与概率、条件及变体；奖励表每固定物品一行，列出数量、概率或权重、条件与规则。多条规则和同物品重复roll各自保留，不合概率。无固定物品的查询按父规则ID＋明确查询规则身份归行，清楚标为非固定物品，不造物品链接；特殊token按原生token定位。

模型在同一monsterRelations上提供惰性spawnRows／rewardRows，主表和普通关联名称查询不预生成所有子表。刷新候选仅当前怪物，原始规则、数量、条件、概率及引用完整保留。配置列表条目即便原值1也不标为全局100%；FTM明确季节／天气枚举中文化，原生GSQ／CP条件平铺保留，未知键仍明确原生字段，不执行条件或按当前玩家进度裁剪。

子视图仅在原生monster ID历史中增加monster-locations／monster-drops section，不新增全局路由或协议；名称和公共怪物入口仍为完整资料。地点／物品关联返回恢复原子表、披露状态、内部横向／纵向滚动、焦点和外层位置，停用／释放沿原生命周期。

## C1发现及C2修正

首次实际手机验收发现，静态子表未挂载主表设置布局，通用自动测宽把名称固定列撑到208px，挡住规则摘要的点击中心。独立审计又发现原历史只保留外dialog.scrollTop，横向进入地点后返回会归零、焦点可能在屏外。

C2沿现役data-table-measure-width和同一媒体协议做局部显示适配：PC180px／手机110px，以真实padding／border和实际布局校正，不改shared或增加列设置框架。每个临时子表独立释放resize／媒体与待执行帧，在详情替换、关闭、停用时退出。保留固定列，通过局部scroll-padding／margin及摘要尺寸确保真实触摸／键盘可达；手机有全站同文案“左右滑动查看全部列”。内部滚动按稳定section记录和恢复，再恢复焦点、外层位置及两帧后布局状态，没有持久化设置。

诊断临时CSS只用于定位，不能冒充C2验收。最终实际C2手机12身份和PC增强历史4身份已验证真实tap，无force，横向进入条件列、地点关联、返回位置／可接触焦点、展开状态及最终释放均通过。

## 实际检查与性能

[检查总账](../../outputs/checks/current/combat-filter-monster-checks.json)为8个不同登记身份通过：C1七项源码／实际产物，C2仅受影响七项定点复核，另两个新登记契约方法通过；没有重跑无关完整suite。开发时旧combat-v2测试预期更新为当前3后通过，不属于产品兼容。新增脚本最初过长shell命令在Windows error206启动前失败，改apply_patch创建；没有绕过策略或文件拒绝。

实际浏览器（当时输出：`outputs/checks/current/combat-filter-monster-browser.json`）为Windows Chrome155.0.8059.85，file／HTTP×原版／Mod×PC1366／手机390触摸模拟，64不同身份、84实际执行、正常page／console／request错误0。C1首次56通过／8失败：4个原版衣帽误读option.isDisabled，原生disabled实际为true，改原生属性读取后4定点通过；另4手机历史真实遮挡由C2修复。C2只验手机两子表及历史12、PC横向历史4，其余保留C1实际候选身份。检查包含全部真实怪物关系／roll完整映射、每地点／物品行、当前怪物候选、非固定查询、条件／权重口径，以及组合筛选、排序、草稿、隐藏选择恢复、关联和释放。16自动截图中实际看图8张，原图随缓存退出。手机为约定视口／触摸模拟，没有新增真机或其他系统浏览器承诺。

性能前（当时输出：`outputs/checks/current/combat-filter-monster-performance-before.json`）[／性能后](../../outputs/checks/current/combat-filter-monster-performance-after.json)共12有效组、每组5新context。4个原怪物激活组保持真实前后median前值＋max(50ms,25%)／max前值＋max(100ms,50%)预算；8个全新子表组采用实施前声明的现役300ms median／750ms max预算，没有伪造旧同功能基线。C1测12组60值；C2仅子表适配路径8组40值重测，全部通过。打开子表从真实click事件到实际table就绪与两帧，自动化前滚动等待不计；其他模块／首页不测。

旧有效combat-equipment-query与combat-module消费者已更新受影响期望：近战无stats可筛、衣帽聚合条件与0禁用、真实可用选项替代固定下标；仅node语法复核，不冒充其旧完整套件在本轮重跑。

## 完整保护及本地交付

[有限差异](../../outputs/checks/current/combat-filter-monster-delta.json)确认38完整事实文件逐字节相等（含两环境combat-data），10完整旧域页面、12报告相等。两战斗页允许本批呈现变化，严格绑定当前完整模板／assembly与schema2载荷，542完整资源及510冻结生产副本等255当前输入，4损坏host负控拒绝。曾把跨批已改变战斗页传给仅用于同当前基准的strict，按其设计拒绝；未放松现役checker，采用一次性有限差异后推进新基准，旧调用不记通过，临时比较随清理退出。

[发布回执](../../outputs/checks/current/combat-filter-monster-publication.json)按index最后写入15输出、完整index／两个profile gzip基准已同步并真读回；料理／战斗各两载荷解码通过。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）已对正式index完成38模型／12内页／12报告与26负控。下一比较集为work/.build/combat-filter-monster-details/build2的52文件＝40JSON（含两完整bundle）＋12报告，下一明确接受批次整组替换，不进入产品。

<!-- cleanup-status -->
固定原生Windows PowerShell5.1.26100.9711入口完成唯一schema3 Plan、独立全范围before、一次Apply和预加载stdin独立after，均exit0。实读effective Restricted、五scope Undefined，无安全设置更改、拒绝或重试。132目标（127缓存＋5已合并同用途结果）／1,392文件／656,529,392字节退出，52保留／183保护／内置7／excluded0；残留、错误及缺失均0。before核对148目录、8空／114单／10多目标及全部绝对范围、reparse、保护集合与Plan逐文件长度，实读510冻结生产副本。after实查.build恰52文件／40JSON、255现役输入、412正式证据引用闭合，正式index24,480,727字节、15输出／12内页、完整基准／两gzip及料理／战斗各2载荷真实读回。已删除候选和冻结副本只继承before真实绑定，不伪称删除后重读。当前52比较输入为combat-filter-monster-details/build2，下一明确接受批次整组替换。
<!-- /cleanup-status -->

前批[九类装备与获取](combat-equipment-query-2026-10-25.md)的实际属性、槽位、右键、资料资格及逐地点获取规则仍有效，本记录替代其近战／衣帽筛选、偏好版本及当前比较集；[怪物主表可读性](combat-readability-2026-10-25.md)原规则保留，不把其旧数字称本轮新测。
