# 加工设备选择与矩阵列动作验收

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：加工设备选择与矩阵列动作验收的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-21，批次processing-device-actions。按[专项计划](../plans/processing-device-actions.md)实施；前序本地交付与清理时Git HEAD保持320be3860d9f11896f947d42e60b09a1d0b2ff9f，当时没有提交、推送或更新线上页面。随后用户明确要求“部署”，后续发布单独记账；正式验收、清理与发布状态以本文末及current总账为准。

## 行为与职责

删除“选择参考设备”，设备筛选保留“全选”“清空”，增加“仅单步”“仅多步”。分类读取明确的chain布尔字段，操作当前section/内容投影范围；范围外选择保持。PC直接提交，手机共用原草稿应用与取消。按钮只有文字，不增加title、tooltip或附加说明。

加工对比的表格设置新增“显示已选设备”“隐藏未用设备”。前者恢复当前已选设备的列，后者仅隐藏当前已选但在当前筛选完整原料结果中没有实际路线的设备列。判断不依赖已挂载行、可见列、收益正负、推荐标记或效率是否为空。空结果可隐藏当前设备列，显示动作可恢复；基础列、未进入当前矩阵设备的合法显隐、列序、排序、筛选及设备选择保持。

纯状态层提供deviceSelection与matrixVisibility；应用层提供availableDeviceIds、usedDeviceIds；领域呈现回调点击时读取最新投影。共享列设置只消费通用settingsActions契约并经原onSettings提交，不读取设备业务或反向依赖领域。偏好仍schema5，没有迁移或兼容分支。旧referenceRecords与派生registry.available的生产者、消费者及说明退出；原始游戏route.available仍有nowBest规则消费者，继续保留。

## 检查及实际失败

源码定点检查通过：processing-state、crop-applications、crop-content、dynamic-columns；Python processing-professions 7方法、check-runner 16方法。初次crop-content检查暴露测试DOM夹具缺少真实semantic-columns格式化依赖，补齐夹具后通过，没有修改产品以迎合夹具。

首构建后登记检查6通过，包含input-set、page-rendering、actual-payload、actual-pages、processing-records、current-views。实际浏览器首批12内嵌场景通过，首个独立报告按钮被固定首列拦截。实读弹层position=static，缺公共table-toolbar.css/js；mobile-presentation.css已经存在。修复前先登记边界：三类独立作物、加工、鱼类报告统一head声明公共工具资源，不扩大独立报告生命周期。修复后构建build2/candidate2，完整index与首候选逐字节一致，受影响独立报告重新验收；page-rendering新增资源契约后16方法通过，最终登记检查input-set/page-rendering/actual-pages共3通过。此前实际payload/records/current-views及内嵌行为的复用依据为完整index字节相等，没有把复用写成重新执行。

有限比较通过：54原始模型与9Markdown原字节不变；25完整文档、210完整表、132业务JSON及1壳payload、15延期正文；67授权资源组合完整冻结前后缀。6个registry消费者仅删除6496个顶层available字段，计数包含嵌入与独立重复消费。9独立报告精确插入完整toolbar.css再toolbar.js，各一次且位于startup之后/body之前，其余保持有限映射。13个内存破坏负控全部拒绝，包括插入顺序、脚本改动、位置及换行策略。

最终Windows Chrome155.0.8059.85／Playwright1.62.1／Node24.19.0：本次10新测（6加工独立＋4作物／鱼类独立smoke）117.893秒全部通过；前次12个内嵌PC／手机file/HTTP实例在完整index字节相等后按原身份复用，合22，页面／控制台／请求错误0。四个smoke实测弹层absolute／z-index30，真实点击列隐藏和恢复，无force。手机390×844触摸模拟、PC1440×900；所有context／browser／HTTP listener经finally关闭。没有新增WebKit或iPhone真机执行。

最终fresh构建80.704秒，index40,253,468字节。21正式本地输出完整读回等候选，index最后写入；功能基准index及3份gzip实际解压等完整bundle。正式current-strict读取实际index／reports、build2及同批接受基准，557负控通过，64.971秒。Git HEAD不变。临时总账读取器把strict实际passed布尔误当status字符串，修正读取后通过；没有改变产品或重复检查。清理状态另见执行段。

## 有效结果与退出条件

用户后续明确要求部署后，个人girlskk/stardew-guide/main已发布提交a68474706451562340452d989825952ced698334，仅含index.html。原生Git连接重置后经官方Git Data API精确重建同一提交，以非强制更新发布；个人所有者、远端提交及Pages运行39625201460成功均实读确认。规范与?v=a684747网址HTTP200，gzip实际解压40,253,468完整字节等本地／Git／基准，新四按钮存在且旧参考按钮不存在。详见current deployment-validation.json；本次没有重跑已接受功能检查或增加线上浏览器／真机承诺，前序本地及清理身份不回改。

唯一原生schema3 Plan／独立before／一次Apply／预加载独立after全部exit0，164缓存目标、1,679文件、747,910,187字节删除，75保留／144保护／excluded0／内置6，错误、残留及缺失0。完整范围、祖先后代、reparse与Plan路径／类型／长度／目录逐项核对。删除后.build精确75份／57JSON，18报告、2回执、3gzip、223生产／入口及22／588来源实读完整，正式index等当前基准。21候选与648冻结副本继承删除前证据；无拒绝或删除重试，未改策略／ACL。所有本批实现、验收、本地交付与清理完成。

机器结果统一位于outputs/checks/current：processing-device-actions-validation.json总账、processing-device-comparison.json有限比较、processing-device-actions-browser.json实际浏览器、processing-device-check-run.json首批检查、processing-device-final-check-run.json最终独立报告检查、processing-device-delivery.json本地交付。首个真实失败记录保留在总账priorAttempts，原始诊断及两批执行副本在验收后按schema3清理，不保留独立历史附件。

接受后只保留最终build2的75份完整比较输入与功能基准，供下一相关接受批次有限比较；该下一批接受时整组替换或删除。它们不属于产品运行输入，也不提供用户配置兼容。前置性能与线上发布证据继续保持原批次身份，本批不扩大为性能专项或新的iOS实机承诺。
