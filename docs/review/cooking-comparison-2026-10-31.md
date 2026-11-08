# 料理图鉴对比与共同惰性面板

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/cooking-comparison-validation.json":{"batch":"cooking-comparison","status":"passed","/browser/acceptanceSources/0/candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\cooking-comparison\\candidate\\index.html","/browser/acceptanceSources/1/candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\cooking-comparison\\candidate2\\index.html"},"../../outputs/checks/current/cooking-comparison-browser.json":{"batch":"cooking-comparison","startedAt":"2026-10-31T10:59:06.554Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\cooking-comparison\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\cooking-comparison\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/cooking-comparison-comparison.json":{"candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\cooking-comparison\\candidate2\\index.html","status":"passed"},"../../outputs/checks/current/cooking-comparison-delivery.json":{"batch":"cooking-comparison","recordedAt":"2026-10-31T11:01:48.018512+00:00","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\cooking-comparison\\build2","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\cooking-comparison\\candidate2\\index.html","status":"passed"}} -->

保留用途：料理图鉴对比与共同惰性面板的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-31。用户要求搭配详情持续时间回到各成员信息块，料理图鉴新增类似装备的对比，料理和战斗均在有候选后才加载面板，空候选隐藏。按[专项合同](../plans/cooking-comparison-2026-10-31.md)维护，保留最新table-presentation/build4与用户未提交工作，不重启既有架构阶段。

## 实现与边界

新增shared/comparison-panel.js和css，仅呈现显式候选／状态并回传动作；料理与战斗真实共同消费。初始空候选无面板DOM及监听，首个加入创建；最后移除或清空销毁DOM并释放监听，重加建立新面板。切离所属页或停用时隐藏，候选仍由领域会话保存；释放清空。模板不保留空面板占位，战斗旧预生成控件和专属面板样式退出。共享层不解析业务记录、不管理资格或选择模型，不依赖领域。

料理按原生variant ID区分普通／金星和真实口味，最多4项、至少2项开始；重复／非法／当前内容不包含的候选拒绝。对比只在图鉴临时显示已选完整行，绕过普通筛选并保持排序／列设置，返回全部恢复原筛选，原料反查仍按其真实筛选。差异按原值、实际原生效果／动作、特殊时长和普通多段时长判断，排除名称／来源／配方／获取／备注和翻译；不从格式化文本反推。全局条件变化重新投影实际售价。候选不持久化，切页停止激活但保留会话选择；数据事实schema6不变，料理偏好schema8及cooking-v8用于新固定comparison动作列，旧键不读、不迁移；战斗偏好10与九类装备隔离逻辑不变。

搭配各[data-combination-variant-id]信息块显示自身普通时长、独立特殊效果时长及动作；总属性和真实食用顺序保持。底部不再输出聚合notes中的逐成员时长，保留规则说明；真实特殊效果和动作均在对应成员块，未解析或切割中文notes。

资源已显式登记RESOURCE_FILES及两个renderer HEAD_RESOURCES，不扩大其它领域共用资源。最新共同40行分页、表格结果栏、列设置、完整表格和手机同一运行时保持。

## 已完成检查

两次空空间构建：首轮65.987秒／27,294,383字节；视觉修正后的最终64.532秒／27,294,379字节。两轮均273显式输入（41一级Python＋232资源）、24阶段及15候选输出。料理应用／模型／独立对比／视图／表格、共享面板、战斗视图与帮助检查通过，runner33测试通过；实际input-set／payload、料理产物29项和战斗产物90查询通过。

新增纯对比回归覆盖原生变体／同名不同项、2–4／重复／上限、部分内容、会话不持久、筛选／排序／列恢复、全局事件与职业实际价格、微小原值／效果身份／动作／多段时长差异及释放。共享与战斗DOM检查覆盖空态、第一次创建、清空销毁／重加、旧控件释放、隐藏／焦点、分类隔离和每根监听1→0。

首轮源检查三项验收期待分别修正：料理旧visibleColumns期待漏新增固定comparison；共享focus spy不能直接赋值给只读DOM方法，改defineProperty；战斗checkbox夹具补真实change冒泡。只修改检查，分别定点通过；产品未因这些问题修改或重建，已通过应用／表格等不主动重跑。

首候选推进前有限差异3.728秒、最终候选3.617秒均通过：38完整模型原字节，8非料理非战斗整页及assembly和12报告保持；料理／战斗4页只允许9明确资源、2新shared、战斗静态panel整行删除和正式help输入，其余完整字面／业务输入保持。618当前资源绑定与546冻结副本通过，17破坏负例全部拒绝。

Windows Chrome156.0.8078.74完成首候选file／HTTP×原版／Mod×PC／390触摸的48组功能；首次动作列头验收过度要求没有disabled button，在0组接受前仅修检查为不可排序的实际合同，后续48通过，产品未改。成员242／253的5:36／4:12、921特殊28时长与903动作在各自信息块，底部无重复；料理品质／口味身份、2–4、差异、排序／列／筛选恢复及战斗原版7实际分类／Mod9分类隔离和释放通过。

视觉首看发现战斗共享面板的section根被embedded-report的main>section!important清掉内边距；料理图与两张成员图可接受，战斗2图未接受。产品只将共同根改为div并保留role=region，避免与页面分区选择器冲突。最终再次构建；两环境546冻结输入中544完全相同，两个差异均为这一行，38模型／12报告及两完整bundle仅容许该明确变换，证明见有限回执candidateRefinement及独立源差异（当时输出：`outputs/checks/current/cooking-comparison-final-delta.json`）。

最终实际补验两相关case×8身份16组，均确认零选无节点、首加／清空／重加、region、PC内边距12／16及手机10／12、无页面横溢，错误0。最终48有效接受组＝32首候选未受影响复用＋16最终新执行，所有来源与执行起止分别记录，不把首48全部重标为最终新测。最终8接受画面＝6最终新图＋2原版成员详情复用图，均实际逐张查看；首批另6接受／2未接受保留原身份。手机是实际产物视口／触摸模拟，不声称真机或HTTPS实测。

15正式输出经现役adapter交付、index最后替换并完整读回；当前index基准与两gzip实际解压相同。正式当前严格通过38模型／12页／12报告／546冻结来源／26负控。实际料理29项及战斗90查询读取首候选，数据与领域代码全字节保持，经最终完整绑定和源差异适用于最终；最终input-set／payload另行重读通过。没有提交、推送或线上发布，没有新增导航性能采样。清理已完成，结果如下。


## 清理与最终完成

唯一schema3固定原生PowerShell5.1.26100.9711入口一次Plan、独立全范围before、一次Apply及预载stdin after均通过。113缓存目标／1474文件／729,921,775字节／137目录退出；空0／单103／多10，52保留／68保护／内置7／excluded0，残留、错误及缺失0。旧table比较、首build、两个候选、两轮原图与原始操作、有限比较／交付／审计临时脚本均结束用途；无缓存外删除，其它current有效记录及用户工作继续保护。

独立after实读.build恰52比较文件／40JSON，15正式输出、index完整基准、两gzip真解压、12页／12装配／618资源绑定、4事实载荷、273现役输入／7入口完整。已删除546冻结副本及候选只继承before实际读取，不虚读。原生Security模块只读查询effective Restricted／五scope Undefined，无本批权限或启动拒绝、删除重试、策略或ACL修改。

下一比较根为work/.build/cooking-comparison/build2，下个明确接受批次整组替换。实现、功能、视觉、本地交付、文档和清理分别完成，未新增性能采样。[当前总账](../../outputs/checks/current/cooking-comparison-validation.json)、[浏览器](../../outputs/checks/current/cooking-comparison-browser.json)、[有限差异](../../outputs/checks/current/cooking-comparison-comparison.json)、[交付](../../outputs/checks/current/cooking-comparison-delivery.json)及独立清理核对（当时输出：`outputs/checks/current/cleanup-verification.json`）分别保留真实执行身份；文档收尾不重建或重复已通过检查。
