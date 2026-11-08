# 战斗主表与平铺分类修正验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-readability-checks.json":{"batch":"combat-readability-2026-10-25","status":"passed","/checks/5/candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\candidate2\\index.html","/checks/5/buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\build2"},"../../outputs/checks/current/combat-readability-browser.json":{"batch":"combat-readability","startedAt":"2026-10-25T09:13:13.618Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/combat-readability-delta.json":{"batch":"combat-readability-2026-10-25","startedAt":"2026-10-25T09:12:24.144271+00:00","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\build2","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\candidate2\\index.html","/candidate/bytes":24438872,"status":"passed"},"../../outputs/checks/current/combat-readability-performance-after.json":{"startedAt":"2026-10-25T09:33:41.357Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\candidate2\\index.html","/candidate/bytes":24438872},"../../outputs/checks/current/combat-readability-publication.json":{"batch":"combat-readability-2026-10-25","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-readability\\candidate2\\index.html"}} -->

保留用途：战斗主表与平铺分类修正验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-25，按用户关于怪物／地点不可浏览、装备／锻造分类应平铺的反馈完成修正。正式本地index **24,438,872字节**，最终build2构建63.530秒。没有提交、推送或部署，线上仍为e9f90ab。

## 结果与原因

原实现将完整出现、条件和掉落规则拼入主表，垂直居中的名称随巨行落出视口。实际原版最大行高6,961／10,496px，Mod怪物24,571px、地点81,024px，单行最多169,404字符。上一批只验证几何边界和信息完整，未将行高／名称可见作为门槛，这是实际验收遗漏，原通过记录不否定本轮问题。

怪物默认显示名称、基础生命／伤害／防御、地点与掉落概览；地点显示名称、区域与楼层、怪物及掉落概览。实体预览最多3个，数量按原生ID集合计算；掉落标明已收录物品和规则数，特殊规则不当作零，重复独立判定不合并。速度、经验、机制、进入条件保留为可选列，合法旧显隐仍恢复；所有主表列本身均为有限值。完整事实以searchTerms保留搜索覆盖，不进入单元格或排序属性。

最终八场景最大行高均为 **119.5px**，怪物／地点最大整行文字分别153／128字符，最大单个排序属性74／35字符。实际首行名称均在视口内。预览外的物品和条件仍可搜索，名称详情逐项核对完整出现规则、掉落及重复roll；行与详情共用Application公开relations。

地点关联排除了明确限定其他地点的规则：Woods由155条关联收敛为38条，117条外地点限定不再带入。原版1／Mod8处原生LocalizedText名称按已有manifest语言键解析，追加真实来源；不猜译、不按显示名识别实体，不升级来源快照。首候选看图还发现楼层重复及121–null，最终统一纯floorRangeText，开放范围显示“121起”，区域已有说明时不重复。

装备九类、锻造五类及怪物子类复用现役guide-view-tabs、active／aria-pressed，分类不再是select。手机保持横向平铺滚动，所选最后分类进入可视区域；单类隐藏、稳定容器一次委托、焦点回退和当前合法偏好保留。明确点击临时回退的当前分类，即使hash未变，也覆盖临时意图；未明确选择的自动恢复保持。

## 实际证据

| 检查 | 结果及边界 |
| --- | --- |
| [当前检查台账](../../outputs/checks/current/combat-readability-checks.json) | 10个不同登记通过；C1执行9项含浏览器，C2只复核受楼层修正影响的6项，registry另1项；不重复计算依赖 |
| [实际浏览器](../../outputs/checks/current/combat-readability-browser.json) | 64不同场景身份通过、错误0，实际88次执行＝C1全56＋C2地点／分类定向32；C1未变检查保留真实候选身份 |
| [有限业务保护](../../outputs/checks/current/combat-readability-delta.json) | 36非战斗JSON、10旧整页、12报告完整不变；combat-data仅9处地点name/sourceRefs更新，其余字段严格相等；独立真值不调用生产resolver |
| 同批源码与载荷 | 当前外壳完整组装、两份完整combat模板／assembly、压缩事实读回一致；542资源片段绑定当前源，255生产输入；4损坏文字／host负例拒绝 |
| 正式当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`） | 新基准与正式index绑定，38完整模型／12完整页／12报告、26负例通过；不把推进后的自比当成前后业务接受 |

Windows Chrome155.0.8059.85，file／HTTP×原版／Mod×PC1366×900／手机390×844触摸视口。新增行高、名称可见、默认／可选列、完整规则／搜索、平铺最后分类、内容恢复与明确覆盖检查。人工查看C1两张主表和C2四张分类／地点代表截图，原始截图只是临时验收材料，不等于所有截图均人工查看。其他模块未重复完整浏览器检查，完整字节保护保持。

## 性能与交付

前测（当时输出：`outputs/checks/current/combat-readability-performance-before.json`）[／后测](../../outputs/checks/current/combat-readability-performance-after.json)仅测两个表格激活和两个分类选择，各环境5个fresh样本，16组全部满足原中位before+max(50ms,25%)／最大before+max(100ms,50%)预算，错误0。首次分类计时把Playwright的selectOption与click不同等待开销计入，8组失败；改为两端均从真实选择事件到目标表格及两次绘制计时，仅重测8个分类组，保留8个未变且匹配的表格组。原失败和修正原因留在priorAttempts，产品与预算没有为此修改。旧select临时计时分支已退出。

[本地交付](../../outputs/checks/current/combat-readability-publication.json)为15完整输出、index最后替换并逐项读回，两完整bundle gzip实际解压、料理／战斗各2载荷解压通过。当前比较集替换为combat-readability/build2的52文件＝40JSON（38事实＋2完整bundle）＋12报告；旧combat-module/build5退出后续比较。

<!-- cleanup-status -->
固定原生Windows PowerShell5.1.26100.9711入口完成schema3 Plan、独立全范围before、一次Apply及预加载stdin独立after，均exit0。实读有效策略Restricted、五scope Undefined，无安全设置更改、拒绝或重试。131目标（126缓存＋5已合并结果）／1,458文件／660,071,880字节已退出，52保留／171保护／内置7／excluded0；残留、错误和缺失均0。before逐项核对145目录、6空／116单／9多目标并实读510冻结生产副本；after实查.build恰52文件／40JSON、255当前生产输入及412战斗证据引用闭合，正式24,438,872字节与完整基准、15输出、12内页及两完整gzip、料理／战斗各两载荷读回完整。已删除候选和冻结副本只继承before真实绑定，不声称after重读。当前比较集为combat-readability/build2，下一接受批次整组替换。
<!-- /cleanup-status -->

原[战斗实施记录](combat-module-2026-10-25.md)的资料／规则资格、来源限制和初次交付身份仍有效；本记录替代其主表视觉接受及当前UI／比较集状态，不重复宣称原200项功能或首页性能为本轮新执行。
