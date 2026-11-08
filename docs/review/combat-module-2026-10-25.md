# 战斗模块实施与验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-module-checks.json":{"batch":"combat-module-2026-10-25","status":"passed","/checks/8/candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\candidate5\\index.html","/checks/8/buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\build5"},"../../outputs/checks/current/combat-original-delta-validation.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\build5","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\candidate5\\index.html","status":"passed"},"../../outputs/checks/current/combat-browser-validation.json":{"batch":"combat-module","startedAt":"2026-10-25T07:37:55.594Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\build5","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\candidate5\\index.html","/artifact/bytes":24431411,"status":"passed"},"../../outputs/checks/current/combat-home-validation.json":{"batch":"module-home","startedAt":"2026-10-25T07:37:41.265Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\build5","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\candidate5\\index.html","/artifact/bytes":24431411,"status":"passed"},"../../outputs/checks/current/combat-module-performance-before.json":{"startedAt":"2026-10-25T05:13:17.955Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\baseline-candidate\\index.html","/candidate/bytes":23556200},"../../outputs/checks/current/combat-module-performance-after.json":{"startedAt":"2026-10-25T07:46:21.838Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\candidate5\\index.html","/candidate/bytes":24431411},"../../outputs/checks/current/combat-local-publication.json":{"batch":"combat-module-2026-10-25","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\build5","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-module\\candidate5\\index.html"}} -->

保留用途：战斗模块实施与验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

后续用户反馈指出主表巨行和分类控件不适用，已由[当前UI修正验收](combat-readability-2026-10-25.md)处理。本页保留原资料资格、限制和阶段身份，原视觉验收漏掉行高／名称可见性；当前UI及52比较集以上述后续记录为准。

2026-10-25。用户已授权实施，[方案](../plans/combat-module.md)与[有效输入合同](../architecture/combat-inputs.md)已落地。最终本地正式index为 **24,431,411字节**，统一build5构建62.286秒；功能、视觉、原预算性能、本地交付和当前严格读回均已通过。统一清理与删除后独立复核也已完成，实查52比较文件、残留／错误／缺失均0。本批没有提交、推送或部署，线上仍为e9f90ab。

## 实现与覆盖

新增第六个“战斗”入口，使用用户确认的原生彩虹猫之刃(W)65图标。装备分为近战、远程、盾牌、护甲、鞋子、衣物、帽子、戒指、饰品九类；地点、怪物／讨伐、锻造五类、条件可用的职业与技能以及数据说明共用同一套页面、领域、状态及PC／手机交互。各入口和子类按当前有效内容显示，未解锁但已由作者或程序证实的后期资料仍可查询。

| 本期目录／规则记录 | 原版 | Mod组合 |
| --- | ---: | ---: |
| 装备 | 567 | 775 |
| 怪物记录 | 49 | 67 |
| 地点／区域 | 12 | 37 |
| 出现规则 | 14 | 281 |
| 掉落规则 | 73 | 269 |
| 完整工艺 | 17 | 20 |
| SnS独立技能 | 0 | 5，含30职业分支 |

这些是记录数，不是独立物种或随机事件数。正式证据包equipment／rules两个manifest分别268／144项。原生ID定位事实、关联与去重，普通材料和工具由items闭包及公开物品入口负责；领域不读取游戏、文件、个人存档或DOM。部分物品获取渠道尚未完整收录，页面明确说明缺口，不能把未收录当成游戏无来源。四个依赖未启用TrinketTinker机制的定义不冒充当前正常装备；缺活动材料的第二附魔不成为正常工艺。

## 原方案审查的落地

原F1注册／可用区分已用活动定义和条件证据落实；F2运行快照不当公共规则，随机商店、出现权重和独立掉落判定均保留真实条件；F3基础图鉴与角色实例分开，原生速度、防御与护甲属性保留单位和含义。F4普通物品引用有公开负责人；F5一次工艺只有一个主归属、全部材料／费用／结果／继承限制同记录；F6关闭内容、失效详情、未知ID、手机草稿和跨模块恢复均通过实际浏览器验收。原方案review由本记录替代，其仍有效要求已合入本节、方案及输入合同。

收集者背包归衣物／上衣，完整显示采矿+2、幸运+2、移动速度+2、磁吸半径+64像素及生效机制。Arsenal三槽一次确认保持一条操作；盾牌印记按真实五选转换、创建新盾及不继承旧强化处理。未读取的规则不以“当前进度”掩盖，作者已证的后期事件效果不按采集者状态裁掉。

## 检查与最终产物

[当前检查台账](../../outputs/checks/current/combat-module-checks.json)收敛 **28个不同登记检查**，逐项保留实际最新执行阶段。未变化的检查沿用同批通过身份，不能称全部28项都在第五候选重新执行。C5新执行9项codec／战斗检查、4项共享及料理产物检查、2项维护和2项读取／渲染检查；存在依赖重复，不能直接相加为不同检查总数。

| 当前证据 | 结果 |
| --- | --- |
| [原业务有限保护](../../outputs/checks/current/combat-original-delta-validation.json) | 36完整原模型、10原整页、12报告受保护，22负例拒绝；只允许明确的完整启动资源及料理技术承载资源替换 |
| C2→C3呈现修正（当时输出：`outputs/checks/current/combat-final-delta.json`） | 原版6、Mod23项冗余摘要移除；12个BF店记录两投影共24处分号修正，其他事实保持 |
| C3→C5运输差异（当时输出：`outputs/checks/current/combat-transport-delta.json`） | 38完整业务JSON逐字节相等、12报告相等、12整页仅明确技术资源／data slot变化，解码后事实完整相等 |
| 当前载荷（当时输出：`outputs/checks/current/handbook-payload-validation.json`） | 两环境12内页、6公共definition；实际shared UMD和原生解压读取真实载荷，10负例拒绝 |
| 实际战斗产物（当时输出：`outputs/checks/current/combat-artifact-validation.json`） | 两环境及部分内容组合的90项公开查询／关系通过，实际解码数据等同批raw模型 |
| 正式当前严格读回（当时输出：`outputs/checks/current/architecture-semantics-validation.json`） | 已推进的正式index、38完整模型、12整页、12报告及完整源码装配一致，26负例拒绝 |
| 生产绑定（当时输出：`outputs/checks/current/combat-production-binding.json`） | 删除前按当前每环境255输入、共510冻结副本完整字节核对；删除后继承此前实际证据 |

[最终战斗浏览器](../../outputs/checks/current/combat-browser-validation.json)为C5 **200项通过、0失败／错误、8上下文**；[最终首页](../../outputs/checks/current/combat-home-validation.json)为C5 **48项通过**，page／console／request错误均0。环境是Windows Chrome155.0.8059.85、Node24.19.0、Playwright1.62.1；file／HTTP×原版／Mod×PC1366×900／手机390×844触摸模拟。覆盖完整表格、详情回链、排序／列设置、筛选／搜索、全局条件、手机草稿、合法偏好、内容回退、跨模块恢复及激活／停用／释放。没有真机、iOS或HTTPS测试承诺。

人工视觉记录（当时输出：`outputs/checks/current/combat-visual-validation.json`）分别查看C2七张、C3五张、C5四张代表页面；C5产出72张，仅是临时视觉材料数，不等于全部逐张人工查看或72个独立场景。最终PC工艺表、手机背包、六入口首页和手机说明页接受；表格内部横向滚动符合全站约定。

## 首败与修正

首候选31,885,202字节在92通过／52失败后提前停止，未执行场景不计通过。46项为PC原生选择框最小宽度造成外部溢出，6项为帮助搜索夹具断言了只存在于元数据的词；产品布局与夹具分别修正。C2为32,078,396字节、184项完整通过。首页首轮仍等5卡，实际6卡均已就绪，7次超时后停止；次轮PC helper未进入动物产物页导致2失败，真实导航修正后通过。初轮静态VM错误执行整段合并脚本，以及完整报告换行读取不一致，也已分别修正，精简身份保留在当前台账。

C3为32,076,007字节、7项受影响登记及60项定向浏览器通过。代表页面发现的重复效果在生产者处修正：六宝石和Arsenal十七候选保留唯一effects说明，钻石摘要与随机候选完整；视图没有文字去重。旧阶段的完整结果已被当前报告覆盖，只保留真实阶段计数、失败原因及必要身份。

C3性能20个fresh上下文、28组、错误0；24个旧预算组22通过，原版file／HTTP全部就绪中位数620.9／641.6ms超过573.625／592.875ms。有限诊断确认未预建表格、行或业务索引，prepare约13ms、view约3ms；主要成本是213万字符JSON随HTML装配／载入／解析。未通过延迟视图或放宽预算掩盖问题。

先更新合同，再抽出shared/json-payload.js和显式格式编码；料理与战斗分别使用唯一当前gzip格式，解压后恢复完整data节点，无明文或旧格式回退。文件减少7,644,596字节，约23.8%，全部业务事实不变。C4末尾旧料理专属validator guard拒绝战斗压缩，58.368秒失败、未生成候选；失败记录（当时输出：`outputs/checks/current/combat-build-attempts.json`）保留，修正两个实际消费者后C5重新统一构建成功。

## 性能、本地交付与清理

[性能前测](../../outputs/checks/current/combat-module-performance-before.json)[和最终后测](../../outputs/checks/current/combat-module-performance-after.json)各20个fresh上下文，每组5样本，浏览器与测量环境一致。最终28组有效、错误0，全部24个可比较组满足原预算：中位数before+max(50ms,25%)，最高值before+max(100ms,50%)。新增战斗准备组单列，没有旧基线；未测无关交互。C3两项真实失败留在最终后测priorAttempts，旧v6临时前测读取分支已退出，后续采集只接当前六模块。

| 六模块全部就绪 | file中位数／最高值 | HTTP中位数／最高值 |
| --- | ---: | ---: |
| 原版 | 545.7／553.4ms | 558.4／574.5ms |
| Mod | 1268.6／1289.9ms | 1291.2／1318.5ms |

[本地交付回执](../../outputs/checks/current/combat-local-publication.json)确认15份正式输出按index最后写入并完整读回；正式index24,431,411字节等接受候选与功能基准。两个完整profile gzip已实际解压等同批完整bundle，料理及战斗各两个载荷实际解压成功。下一比较集为build5的52文件＝38业务JSON＋2完整bundle＋12报告，255生产输入／环境。

唯一schema3工具已按原生Windows PowerShell5.1.26100.9711固定入口完成Plan、独立全范围before、一次Apply及预加载stdin独立after，均exit0。删除165目标／4,689文件／2,096,862,437字节，52保留／373保护、excluded0，残留／错误／缺失均0；12空、129单文件、24多文件目标的统计已独立核对。缓存外19项为9份替代源码／缓存／诊断、已合并的方案review及9份同用途结果；旧日志与截图未归档。删除后.build物理恰52文件／40JSON，正式24,431,411字节、15输出、12内页、两完整gzip真解压、料理与战斗各2载荷及412证据引用闭合重新读回通过。255生产输入存在，510冻结副本与已删候选的绑定只继承删除前完整实读，不虚称删除后重读。清单与独立复核（当时输出：`outputs/checks/current/cleanup-verification.json`）为当前结果；后续只保留明确消费者，下一接受批次整组替换52文件与功能基准。

当前常规严格比较已收敛为当前六模块完整格式：先绑定基准index与完整bundle，再逐字节比完整模型／页面／报告及现役源码装配。原添加战斗的三份启动资源和料理transport的特许替换分支已退出；原业务有限保护的真实结果保留为独立精简回执。本次仅重跑受这项维护检查修改影响的当前严格读回，38模型／12页／26负例通过，没有重跑已通过的产品功能或性能。
