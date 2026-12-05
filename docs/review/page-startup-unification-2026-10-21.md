# 页面启动架构统一验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：页面启动架构统一验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-21。用户要求从架构层统一种植、加工、鱼类、动物和料理的启动处理。本批沿[统一契约](../architecture/page-startup.md)实现；当批进度与发布见[执行计划](../plans/page-startup-unification.md)。当时的机器总账 `outputs/checks/current/page-startup-unification-validation.json` 已退出，本记录保留主要执行结论和限制。

## 原因与最终职责

前置iOS排查确认：原种植、加工、鱼类共享脚本的严格模式尾调用通知，在Windows WebKit实际执行时出现消息来源为父页面的差异，父壳因来源校验而保持载入提示；动物与料理的块函数体通知没有该差异。前置接受版本40,216,840字节、提交5c9b6e0已用非尾调用解决该症状，但动物Python内联、料理异步启动、作物和鱼类模板start及共享脚本仍各自拥有启动步骤。

现在唯一所有者为`web/shell/page-startup.js`。所有领域只登记`GuidePageEntry={kind,prepare}`，准备结果统一为`{page,route,initialContext}`。同步结果与Promise进入同一accept/fail；同步页面仍可按声明顺序先组装参与者，料理的数据解码属于自己的异步prepare。公共层统一解析门槛、init、帮助、可信路由、ready/error、停用恢复、取消和释放；领域只负责数据、视图及路由字段适配。

`page-bootstrap.js`只配置当前嵌入上下文和拒绝非法投影，父壳仍校验来源、协议、kind、实例和失败状态。共同发送采用非尾调用块函数体，没有重发、超时伪ready或放宽来源校验。父壳销毁frame时释放共同启动实例，覆盖料理尚无GuidePage的等待阶段。旧动物ANIMAL_STARTER、模板start、embedded-page的ready/DCL、领域route及pagehide/pageshow、料理专属pending/catch/ready均退出。

所有独立报告也在head加载同一启动器；原生错误防线从该脚本执行即安装，直到真正ready/失败才释放。配置前解析错误、load后的异步错误、准备中公开API后失败、取消后晚到API均统一收口。BFCache parked期间保留准备结果和错误监测，恢复前不激活、不发送ready、不消费路由，pageshow后由共同finish完成。领域和条件运行时自身的业务停用、偏好与条件恢复保持原职责。

明确kind也暴露了原加工控件把kind当嵌入模式的错误。现按`GuideConditionRuntime.embedded`安装需要父壳路由的季节控件，独立报告不再误装。早期候选的失败、第二构建取消和修正原因在当时的总账中单独记账，未作为最终通过。

## 已完成验收

最终统一构建为build3/candidate3，index40,285,978字节。完整有限预比较在推进基准之前完成：54模型原始字节、9个Markdown原始字节、132业务JSON、210完整有序表和15延期正文均保持；15内页、9独立HTML及完整外壳只允许完整声明资源接线、明确旧inline删除和描述长度变化。独立报告原UTF8/CRLF与index的UTF8/LF分别按真实字节验证；648冻结副本等于216现役完整生产输入。旧build已无源码副本，因此旧资源从完整script宿主提取并要求所有消费者一致，未截取函数体，未把独立期望页面当受测页面。

17项登记检查通过；共同入口48组回归覆盖真实GuidePageLifecycle的停用、准备、恢复、激活与一次释放，另有料理解码/取消及16个检查入口合同方法。当前源码组件夹具已改为真实共同入口和宿主DOMContentLoaded，没有旧start兼容API。DOM宿主补齐解析状态、DCL、queueMicrotask和真实连接属性；其料理传输夹具使用当前schema5。

实际同批产物96例全部通过：WebKit26.5手机视口/触摸与Windows Chrome155.0.8059.85桌面，五内页×三场景×file/HTTP×双引擎为60例，三独立报告×三场景×双入口×双引擎为36例。内页验证真实ready来源、缓存同节点与最新条件、非法来源/协议/kind拒绝、失败后迟到ready拒绝、新实例重试及旧实例释放；独立报告验证共同ready、领域激活、初始表/行及不发父页通知。正常pageerror、console error、失败请求全部为0，无源码覆盖。

21正式输出通过既有发布器index最后交付并逐项读回，功能基准index与3gzip实际解压已推进。正式current-strict实际68.240秒、557个负例通过；线上部署及物理清理的实际结果见下文与[执行计划](../plans/page-startup-unification.md)。

WebKit验证运行于Windows，不是用户iPhone、实际iOS/Chrome版本或iOS全功能认证。性能专项未扩大；原性能证据保留原身份。

## 正式发布

个人仓库girlskk/stardew-guide仅提交正式index，提交320be38，Pages运行39610866816成功。规范/版本网址完整字节均等本地与Git提交；HTTPS WebKit五入口全部通过、错误0。首次90秒导航超时与后续成功分开记录，不以扩大导航等待代替任何页面断言；物理清理仍按唯一schema3与独立前后核对记账。

## 文档与清理完成

唯一schema3工具与独立before/after均完成，173目标、2,525文件/1,014,364,425字节删除，残留/错误/缺失0；实际保留75份下批比较输入，正式index等GitHEAD/基准、18报告/2回执、3gzip、223生产及入口输入和现役来源重新读回完整。旧 review 的有效根因已合入本篇，重复结果与临时浏览器／候选／冻结副本已退出。清理范围及独立核对见[执行计划](../plans/page-startup-unification.md)。
