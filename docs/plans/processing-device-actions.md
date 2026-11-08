# 加工设备选择与矩阵列动作

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：加工设备选择与矩阵列动作的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-21。用户要求删除“选择参考设备”，增加“仅单步”“仅多步”，并在加工对比的表格设置提供“显示已选设备”“隐藏未用设备”。两个列动作只显示按钮文字，不增加title、tooltip或附加说明。前置正式index40,285,978字节，完整比较输入为work/.build/page-startup-unification/build3的75份。前序先按本地交付完成，随后用户明确要求“部署”；个人Pages发布单独记录，不把新授权回写成前序已有授权。

## 先登记的契约与边界

- 不改变领域规则、偏好结构或schema5。设备选择和矩阵可见列仍是独立的当前状态；本批不增加自动显隐、旧键迁移或第二套PC/手机状态。
- ProcessingState.deviceSelection(catalogue,scopeIds,action)是纯设备批量选择，action为all/none/single/multi；仅单步精确选择chain=false的方式并取消本scope多步，仅多步反之。scope来自应用当前section与内容投影的availableDeviceIds，不从DOM、中文名或ID字符串拆解业务分类；scope之外的合法选择保持。
- ProcessingApplication.query新增availableDeviceIds:string[]与usedDeviceIds:string[]，均为原生设备ID/稳定chain ID，无单位、不可null、当前contract1。available表示当前季节/内容支持的设备选项，不是个人拥有/解锁；used来自当前完整matrixRows.byDevice中至少一条实际路线，空数组表示完整当前结果没有设备被使用。0/负收益/efficiency=null仍按真实路线存在计入，不按推荐、表格已挂载行、隐藏列或视口判断。
- ProcessingState.matrixVisibility(catalogue,current,selectedIds,usedIds,action)纯计算可见列ID：show-selected-devices合并当前已选设备，hide-unused-devices仅移除当前已选且未被使用的设备列。保持基础列、未进入当前矩阵设备的合法显隐、列序、设备选择、筛选及路线明细列状态；无结果时可隐藏当前设备，再由显示动作恢复。
- shared/column-order只透传可选settingsActions:[{id,label,getSettings}]；shared/mobile-presentation只生成按钮，经现有perform/onSettings即时提交及刷新。领域comparison在点击时读取最新投影和偏好，回调返回{visible}；shared不认识设备/路线。不得闭包捕获build时的筛选结果。PC/手机同一入口，不增加列设置应用/取消机制。
- 删除派生registry.available、referenceRecords()及旧unlocked分支、按钮和失效说明。原始游戏route.available仍有nowBest规则消费者，继续按真实用途保留，不因同名字段误删。

## 执行状态

- [x] 审计生产者、应用、纯状态、呈现、帮助及回归范围；实施前登记契约。
- [x] 纯操作、结构化设备集合、共享动作及实际消费者接通，退出旧实现。
- [x] 源码冻结后统一构建与有限业务比较、受影响纯/实际产物检查。
- [x] Windows Chrome PC/手机实际产物file/HTTP交互验收。
- [x] 21正式输出本地交付、功能基准推进及current-strict。
- [x] 当前review、唯一schema3清理及删除后独立读回。

验收覆盖单/多步互斥全选、隐藏内容选择保留、手机草稿应用/取消；新选设备仍可能保留用户隐藏偏好，但显示动作即时补齐。列动作覆盖筛选变化后fresh完整结果、空结果/无设备、多步/批量/零负值、不改变基础列/排序/设备、弹层保持与失活释放。必要性能只针对本批实际影响；不默认重测全部样本，不扩大为性能专项。

## 实际产物验收发现的独立报告资源缺口

首批12个内嵌页面场景通过；首个独立加工报告实际点击失败，表格设置缺少公共table-toolbar.css/js，弹层保持静态定位，固定首列拦截按钮。mobile-presentation.css已存在，本次不重复引入，也不添加独立报告生命周期。渲染层统一声明TABLE_TOOLS与STANDALONE_HEAD，作物、加工、鱼类三类独立报告使用相同head资源组合；shared不反向依赖领域，不新增文件或业务规则。两项资源原已属于显式构建输入。

修复后用build2/candidate2重新生成，9份独立报告校验公共资源及真实操作。仅在完整index字节相等时复用首批12个内嵌场景，分别记录新执行和复用数量；受影响独立作物、鱼类补最小真实列设置检查。有限比较精确允许完整公共资源插入，业务数据、其余资源与文档保持原约束。

## 实际接受

最终fresh构建80.704秒，216项显式生产输入／648冻结副本，index40,253,468字节。54模型、9Markdown原字节不变；25完整文档有限比较与13内存负控通过。最终input-set／page-rendering（16方法）／actual-pages共3登记检查通过；首候选6项检查的其余同index范围按完整字节相等复用，详见[review](../review/processing-device-actions-2026-10-21.md)。

Chrome155.0.8059.85：本次10新测（6加工独立＋4作物／鱼类smoke）117.893秒全部通过，原12个内嵌PC／手机file/HTTP场景保留原执行身份复用，合22；页面／控制台／请求错误0。手机为390×844触摸模拟，PC1440×900。没有force点击或源码覆盖；实际浏览器／HTTP资源已释放。此前首个独立报告真实点击失败仍在总账priorAttempts，不改记成首次全通过。

21正式输出按index最后写回，本地与候选完整字节相等；功能基准index和3份gzip实际解压读回通过。正式current-strict读取同批正式产物、build2和当前接受基准，557负控通过，耗时64.971秒。Git HEAD不变，没有本批提交、推送或线上发布。临时总账读取器误把strict的passed布尔当status字符串的错误已修正；未因此重复产品检查。当前总账见outputs/checks/current/processing-device-actions-validation.json。

## 清理与删除后复核

原生PowerShell5.1.26100.9711实读有效Restricted、五scope Undefined；使用唯一schema3工具固定-NoProfile -ExecutionPolicy Bypass -File入口，Plan（2.734秒）→独立全范围before→一次Apply（3.595秒）→预加载只读审计的独立after（2.901秒）均exit0。164缓存目标／1,679文件／747,910,187字节退出；75保留、144保护、excluded0、内置6。绝对范围、全部祖先后代、普通类型、reparse、空／单／多目标统计及Plan路径／类型／长度／目录逐项一致；无残留、错误、保留或保护缺失，无拒绝、改策略／ACL或绕路重试。

删除后.build物理精确75份／57JSON；18报告、2回执、正式index40,253,468字节等当前基准、3gzip实际解压、223生产／入口输入和22／588语义／料理来源均独立读回完整。21候选与648冻结副本只继承删除前实际结论，不虚读已删路径。仅保留build2的下一相关批次完整比较输入，下一接受批次整组替换／删除。结果见current cleanup-disposition.json、cleanup-verification.json、processing-device-cleanup-execution.json及本批总账。本段文档回填未改变产品，不重复已通过检查。

## 用户后续授权的个人Pages发布

2026-10-21用户明确要求“部署”后，仅正式index提交a68474706451562340452d989825952ced698334，发布到个人girlskk/stardew-guide/main，owner.type=User；其余已有未提交工作保留。Git原生ls-remote及HTTP1.1 push均遇OpenSSL连接重置10054，GitHub API确认远端未变后，改用官方Git Data API上传同一blob、完整tree与author／committer／parent／message，精确重建同一个本地提交，再用force=false更新main；没有改写历史或扩大提交范围。

Pages运行39625201460成功。规范网址与?v=a684747均HTTP200，gzip传输6,196,255字节，实际解压40,253,468字节逐字节等本地正式、Git提交和接受基准，四个新按钮文字存在、旧参考按钮不存在。当前发布证据覆盖outputs/checks/current/deployment-validation.json，总账publication已更新；前序本地验收与清理仍保留当时身份。本次只执行线上HTTPS完整产物读回，没有新增浏览器交互／手机真机或性能验收，也没有新临时文件需要清理。
