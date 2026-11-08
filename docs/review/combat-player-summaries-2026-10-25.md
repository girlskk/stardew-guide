# 战斗概率说明与单选奖励搜索

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：战斗概率说明与单选奖励搜索的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-25。本批先明确契约后统一实现，按[计划](../plans/combat-player-summaries.md)与[字段约定](../architecture/combat-inputs.md)验收。工作仅在用户维护目录进行，不提交、推送或部署。当前在线e9f90ab保持其原发布身份。

## 实现边界

刷新详情严格两列：首列可点击地点名及简明概率，第二列短备注。FTM与SpaceCore按已证完整怪物候选池计算单次抽取；原版少量明确原始概率因子交由唯一JS领域计算，其余显示不固定。口径和前提保留，不声称整层遇到率。

奖励专属来源直接展示，通用条件奖励独立默认收起。绿色史莱姆普通史莱姆泥两独立判定计算至少1个76.25%、最多2个；FTM替换列表不混入普通表，其重复物品按配置数量计算，不同候选不叠加。显示case按当前物品的真实经济结果归组，原生规则、来源、变体条件完整保留，详细玩家条件可展开，技术函数和设置JSON不进入掉落界面。

怪物图鉴与奖励详情各有临时单选搜索：点击全部候选，输入即时匹配，选择另一项替换，清空恢复全部。图鉴使用当前启用环境怪物奖励全集，详情只使用当前怪物完整奖励；适用通用奖励也在自身候选内。不多选、不加移除标签、不写偏好或返回筛选历史。手机沿现役配置草稿应用／取消，只有本临时选择变化时不提交偏好。

共享搜索只抽取料理现役真实共同交互及样式，料理排除料理的规则与chips保持；没有共享业务状态。产品combat直接schema3，规则适配3、装备适配2和来源capture1各自职责清楚；偏好3／combat-v3未改，无旧结构回退。新增四个实际输入：data/combat_player_notes.py、combat/probability.js、shared/search-choice.js与.css，生产输入259项，全部显式注册及实际导入。

FTM语义证据单独扩充至145规则项，装备268项保持，合计413项。通过真实安装版本1.26.1／程序集1.26.1.0及同版ILSpy采集，仅保留MonsterGeneration、ValidateMonsterTypes必要完整成员。没有升级或覆盖原始来源快照，没有访问产品使用者存档作为覆盖前提。

## 定点发现与修正

数据说明审查发现齐钻前置分支的物品名误写：原生896是银河之魂，909才是放射性矿石；已按原生ID更正说明，不改原始规则。多人谜之盒资格明确为主玩家见过飞机、击杀者的采集精通决定普通／金色，互斥路径不计算成两次独立奖励。source21项通过后仅补这两条主语并执行指定case1项，不重复全套。

共享抽取首次定点检查发现关闭状态的首次输入重复渲染两次，恢复为原先一次；料理现役选择、chips、键盘和释放检查随后通过。绿色史莱姆区域规则初稿仍形成重复中文说明，改按当前物品的真实数量与机制归组，差异条件保留到玩家变体折叠区。临时比较键可以比较数值事实，最终派生记录身份仅使用原生怪物／物品／贡献规则与结果ID，不用HP、中文、数值数量或概率作身份。

进一步独立核对发现原FTM父区域规则聚合了不同怪物的Loot，直接用父monsterIds关联每条奖励会把大型史莱姆的3份泥、森林石魔的混合种子等串给绿色史莱姆。修正在原candidate上下文提供每roll.player.monsterIds，公开Model全部关联统一按其筛选；原始父规则和列表完整保留。真实源定点检查确认Green泥列表1份、Big泥列表3份及Forest Ambush两怪物分别766／770，3项通过。详情候选与全局候选由独立原生适用集合验收，不以相同Model造相同expected。

## 验收与交付状态

C1构建64.618秒、24,542,795字节。实际看图发现桌面800px左右的弹框容纳不了奖励四列，普通规则重复列全刷新地点及多段说明又将首行撑高。C2集中收口：只加宽奖励子详情至min(1160px,96vw)，四列180／110／190／360、手机首列仍110；每种情况使用玩家标签，备注合成一段、相同文本去重，原生规则无地点限制时不默认列全刷新地点，完整变体条件继续折叠。数据数值、原始关联和搜索不改。

C2构建64.478秒、24,543,543字节。检查总账（当时输出：`outputs/checks/current/combat-player-summaries-checks.json`）为12个不同登记通过：C1十项、料理共享视图与新登记契约各一项；C2仅复核受影响六项，未变源码检查保留明确C1身份。载荷与实际查询都读取实际候选，完整259份当前输入绑定；schema3读者另有17项严格传输单测通过，没有旧数据回退。

新交互矩阵（当时输出：`outputs/checks/current/combat-player-summaries-browser.json`）40不同身份通过，现役消费回归（当时输出：`outputs/checks/current/combat-filter-monster-browser.json`）64不同身份通过，合计104不同登记身份；Windows Chrome155.0.8059.85，file／HTTP×原版／Mod×PC1366／手机390触摸模拟，正常page／console／request错误0。C2仅重测新矩阵奖励／详情搜索16及现役奖励／history16，保留未变C1实际身份。共有163次真实执行：新矩阵71、现役92，首败及定点复测逐阶段记录，未把复用说成新跑。

验收脚本首败分别为：新矩阵将PC重置按钮错误限定在filters内、把GuidePage当application调用、手机料理使用错误配置ID；现役facts漏计合法空／动态规则，C2地点摘要与展开变体的重复链接造成strict selector歧义。均仅修测试消费、限定实际结构路径后定点复测，未改产品迎合测试；同用途结果合账覆盖，原始日志不保留。另有纯fixture浅拷贝共用roll导致scope互相覆盖，已改为符合真实JSON的独立记录。

实际人工查看8张最终适用图（6张C2奖励／搜索＋2张未变刷新页），另看2张C1定位图；没有声称全部自动截图都经人工检查。C2桌面表scrollWidth＝clientWidth＝1063，四列完整；普通首行PC约95px／手机117px，Mod多情况首行PC约347px／手机398px，均小于实际dialog高度676／733，固定名称可读。手机完整表格保留横向滚动，不新增真机或iOS承诺。

有限差异（当时输出：`outputs/checks/current/combat-player-summaries-delta.json`）验证38模型、8份未变页面、2料理精确共享抽取、2当前战斗完整renderer／assembly、12报告、518冻结源码副本及552资源片段。旧schema2仅在一次性比较脚本中对明确三处新字段及新增FTM引用作精确剥离；产品不消费旧格式。C1/C2两份完整combat-data另作逐字节全等（含全部新metadata），原版3,045,425字节、Mod7,138,168字节。该一次性比较脚本随本批缓存退出，现役strict保持单一当前格式。

前批装备筛选、九类平级、右键、来源关联及生命周期的有效边界继续成立，旧记录数字保持当时执行身份。本批未重复旧完整套件的全部性能样本。

## 最终性能、本地交付与清理

性能前（当时输出：`outputs/checks/current/combat-player-summaries-performance-before.json`）与性能后（当时输出：`outputs/checks/current/combat-player-summaries-performance-after.json`）仅测受影响的怪物激活、刷新详情、奖励详情：file／HTTP×原版／Mod共12组，各5次新context，沿用前值＋max(50ms,25%)的median及前值＋max(100ms,50%)的max预算，全部通过，错误0。最终四环境最大median分别217.1／38.8／106.9ms，最大样本234.4／40.1／107.9ms；没有重跑其他模块性能。

本地交付回执（当时输出：`outputs/checks/current/combat-player-summaries-publication.json`）确认index最后写入15输出，正式index24,543,543字节、完整基准index及两gzip真解压等同当前完整bundle、12页及料理／战斗各两载荷读回完整。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）对正式index完成38完整模型／12页／12报告与26负控。没有Git提交、推送或线上部署，线上仍e9f90ab。

唯一schema3清理完成：固定原生PS5.1.26100.9711实读effective Restricted／五scope Undefined，执行Plan→独立全部before→一次Apply→预加载stdin独立after，均exit0，没有策略／ACL更改、拒绝或换入口重试。清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）129目标（127缓存＋2已并入总账的精确中间结果）／1507文件／685,622,104字节退出，保留52／保护191／内置7／excluded0，残留、错误、缺失均0。

独立读回（当时输出：`outputs/checks/current/cleanup-verification.json`）before核对173目录、5空／112单／12多目标、全部绝对范围／reparse／交叠／保护及Plan逐文件长度，并实读518冻结生产副本；after实际.build精确52文件／40JSON、259现役源码和413正式证据路径／引用闭合，15输出、完整基准与两gzip及所有载荷仍完整。候选、图片、原始Chrome操作、ILSpy临时工具和一次性比较全部退出，已删除候选／冻结副本仅继承before真实绑定，不声称删除后重读。当前52比较输入为work/.build/combat-player-notes/build2，供下一明确完整比较，下一接受批次整组替换；文档更新不触发无关重建或重复验收。
