# 当前功能维护与架构验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：当前功能维护与架构验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

当前[手机代码与表格呈现收敛](../plans/mobile-code-simplification.md)已完成实现、验收、21项正式本地交付、功能基准推进和current-strict。正式index **40,216,075字节**，最终fresh构建81.414秒；当前比较输入为`work/.build/mobile-code-simplification/build4`的75份（54模型、3bundle、18报告），每场景215项现役生产输入。29项登记检查、108个不同浏览器身份通过；553个正式严格负例通过（62.978秒）。

唯一schema3工具完成原生Plan、独立全范围before、一次Apply及预加载stdin独立after：222缓存目标／3,392文件／1,499,717,105字节删除；75保留／70保护／excluded0／内置6，残留、错误和缺失均0。删除后.build实际精确75份／57JSON，21正式输出、3gzip真解压、215现役源及588料理／22语义证据重新读回完整。候选与645冻结副本只继承删除前实读证据，不虚读已删除文件；无缓存外删除。

四模块手机列头共用canonical拖拽柄并统一隐藏，PC保留原生拖拽／Alt移动；手机表格设置仍即时调整列序和显隐。所有筛选入口为“筛选”。表格列头、正文及内部名称／排序控件统一居中，含固定首列；对齐只归shared，鱼类退役!important覆盖退出。钓点raw／smoked／best分别显示直卖期望收益／加工后收益／择优收益，完整title保留单位及加权口径。smoked仍扣煤未扣原鱼；加工增值仍为扣原料及全部辅料的增加值，未改公式。

木本与生长日程从原始dates生成每日／3n+1日／22–28日等完整等价显示，只集中注明n≥0；原数组、排序值和收益不变。woody.production及growth.growth明确使用text呈现，growth仍按number/day排序。Mod生长列原554/562px来自日期描述误走数字全文保全，修领域合同，不截断全局真实数字。木本表头使用词组，排序图标局部去掉未计入的margin／min-width，实际窄屏盒不溢出。

料理搜索目录、选中标签及排除chips按真实引用／ID依赖更新；行DOM只保留当前页，完整结果仍归应用。沿已有路由恢复作物季节，壳头按实际query-access包装消除多余间距。不新增业务状态、旧数据兼容、Worker、LRU或第二套前端。

验证使用Windows Chrome155.0.8059.80，三场景file／HTTP；96身份真实执行于candidate2，新增居中1身份于candidate3，日期／居中11身份于最终candidate4，分别保留路径、字节与时间。未受影响证据按冻结源码精确差异及54原始模型整字节相等复用，不把旧记录重标成最终产物实测。包括114次普通外置输入及48条原生CDP中文组合路径，page／console／request错误0。最终12显示身份分别验证日期、320／390／844方向与密度、真实PC／手机居中及详情。

有限接受保护54原始模型、132业务JSON、210有序表的身份／原排序／数值及22默认族；四条精确表头文案规则共72处，242个日期显示单元格逐项独立展开等价。三个State只允许明确label文本，CropColumns原schemas／默认／单位／getter／sort逐字保护，CropApplication仅显示投影接线变化；9个有限破坏性负控拒绝。最终正式strict对本批完整产物无差异豁免。

整体几何诊断覆盖22表×方向×密度×显隐176读数，仅growth无限撑宽；隐藏占位异常0。诊断脚本4次收尾close定位错误如实记失败，不当作正式验收通过。candidate3真实发现2px图标盒溢出后单行修正、fresh4定点复验通过，未放宽断言。首次common PC locator与旧产物源断言仅属验收夹具修正；独立只读review无可行动发现。

手机为Windows Chrome视口／触摸／高度变化和原生CDP组合模拟，不是Android真机、真实输入法或HTTPS实测。没有本轮性能采样，前置72样本保持原身份；分片、Worker、大表及更复杂交互按专项评估矩阵暂缓。前置原作物持续载入根因仍未证实，既有启动失败／重试与保焦合同保持，不能把新守卫当原故障根因。未提交、推送或线上发布；本轮未重新验证线上文件。

总账（当时输出已退出：`outputs/checks/current/mobile-code-simplification-validation.json`）、登记检查（当时输出已退出：`outputs/checks/current/mobile-code-simplification-checks.json`）、浏览器（当时输出已退出：`outputs/checks/current/mobile-code-simplification-browser-validation.json`）、有限比较（当时输出已退出：`outputs/checks/current/mobile-code-simplification-business-comparison.json`）、正式严格检查（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）、清理读回（当时输出：`outputs/checks/current/cleanup-verification.json`）分别记录实际阶段。前置输入／启动、成品售价与性能证据按独立用途继续保护；中间缓存没有归档用途。

## B7 加工比较修正的历史口径

B7 的共享计算条件实施于 2026-10-13、验收于 2026-10-14。当时保留 `criterion:'sale'` 稳定状态 ID，将其金额口径改为“扣辅料后净回款”，设备矩阵、路线明细的金额、排序和推荐采用该净值，候选只有比原料直卖多赚才标推荐。原因是当时原实现按总售价推荐，会把辅料昂贵、实际亏损的路线标成最高收益；成品及副产物总售价仍保留为结构化字段和公式说明。原参考静态明细的第 4 列也曾由加工售价改成扣参考辅料后的净回款，其余列及原排序前记录不作无关修改。

以上仅解释 B7 的原修正及当时验收口径。后续成品售价与加工增值的明确分工已接替该显示语义：现役 `sale` 是成品售价，`gain` 扣除原料和全部辅料，推荐要求正增值；当前规则以[鱼类与加工计价合同](../architecture/fish-processing-state.md#路线产物步骤与计价)为准。不能把 B7 的旧 `sale` 净回款说明重新当作当前公式，也不回改本页历史执行数字。
