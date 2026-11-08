# 当前性能与交互 Review

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：历史测量，按预算或决策追溯引用。

<!-- docs-evidence: {"../../outputs/checks/current/performance-reference/performance-refinement-accepted.json":{"batch":"performance-refinement","recordedAt":"2026-10-18T18:17:29.357368+00:00","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\performance-refinement\\build2","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\performance-refinement\\candidate2\\index.html","/artifact/bytes":40601618,"status":"passed"}} -->

保留用途：原性能测量、预算口径与技术决策。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

更新：2026-10-19。五类确认问题已实现并验收，定点测量读取最终candidate2（40,601,618字节）及build2。下面区分确认修复、实际诊断与后续范围。

## 确认问题的收口

| 问题 | 当前实现及验证 |
| --- | --- |
| 料理后页设置／缓存返回重置页码 | 应用保留有序结果身份；列偏好和无业务变化的返回保留页2及原节点，真实排序／成员变化回页1；手机和PC实际操作通过。 |
| 重复解析 | 作物页面运行时一次解析并发布冻结小目录；获取事实由现役出口惰性读取，加工共享现有事实所有者。源夹具执行真实模块并检查解析与目录，不从PC DOM恢复业务值。 |
| 重复提交与刷新 | PC和手机共同提交一个onSettings补丁；默认恢复一次提交列序和显隐，只产生一次领域修订／保存；活动表一次物理刷新，隐藏／停用不扫描测宽。 |
| 缓存依赖过宽 | 料理内容、售价、筛选、各表排序、原料反查及搭配独立；加工按数值／设备／口径／筛选／各表排序分级，固定最新槽代替设备子集长期积累。相关条件逐项失效，无关条件保持引用，完整结果与公开纯模型等值。 |
| 详情概率重复计算 | 钓点详情一个最新完整范围缓存，文字搜索和排序复用概率／品质投影；真实概率条件失效，完整竞争鱼池保持。16项实际依赖与无关条件分别计次，实际DOM原值及煤价更新通过。 |
| 隐藏空结果旧引用 | 浏览器回归发现并补修：料理render([])立即释放旧正文／成员／分页，不触发隐藏表完整draw或fit；清空与重建实际通过。 |

## 本机定点测量

Windows Chrome155.0.8059.80，Node24.19.0／Playwright1.62.1，headless，手机390×844触摸模拟，PC1366×768。独占本批浏览器测量，没有并行构建／功能浏览器。每组3次，各次新浏览器／上下文，OS缓存未清。计时从最后真实UI操作前至准确新状态／DOM及两帧，包含自动化派发；独立规则oracle在窗口外，不把它算作UI延迟。跨帧长任务只取最大值，不重复相加；近似heap只是结束观察值，没有峰值或泄漏声明。

| 模式 | 环境 | 入口 | 操作 | 最小／中位／最大 ms | 最长任务 ms |
| --- | --- | --- | --- | ---: | ---: |
| mobile | vanilla | file | cooking-luck | 152.4 / 170.0 / 187.7 | 0.0 |
| mobile | vanilla | file | cooking-multi | 104.2 / 105.1 / 119.7 | 0.0 |
| mobile | vanilla | file | sites-range | 277.5 / 278.4 / 291.6 | 106.0 |
| mobile | vanilla | file | site-display | 212.4 / 212.5 / 242.6 | 0.0 |
| mobile | vanilla | file | cold-navigation | 868.1 / 868.9 / 877.2 | 107.0 |
| mobile | modded | file | cooking-luck | 567.1 / 568.4 / 581.0 | 325.0 |
| mobile | modded | file | cooking-multi | 1558.3 / 1558.6 / 1558.6 | 1354.0 |
| mobile | modded | file | sites-range | 455.5 / 470.9 / 472.9 | 208.0 |
| mobile | modded | file | site-display | 305.2 / 306.4 / 306.6 | 0.0 |
| mobile | modded | file | cold-navigation | 1412.4 / 1427.3 / 1428.6 | 210.0 |
| mobile | vanilla | http | cooking-luck | 138.2 / 153.7 / 155.1 | 0.0 |
| mobile | vanilla | http | cooking-multi | 104.7 / 105.9 / 122.4 | 0.0 |
| mobile | vanilla | http | sites-range | 274.6 / 284.6 / 296.2 | 124.0 |
| mobile | vanilla | http | site-display | 218.1 / 218.5 / 218.5 | 0.0 |
| mobile | vanilla | http | cold-navigation | 853.9 / 865.9 / 872.0 | 105.0 |
| mobile | modded | http | cooking-luck | 542.6 / 543.2 / 544.2 | 325.0 |
| mobile | modded | http | cooking-multi | 1560.1 / 1560.7 / 1584.5 | 1360.0 |
| mobile | modded | http | sites-range | 469.3 / 470.6 / 489.3 | 208.0 |
| mobile | modded | http | site-display | 304.9 / 306.0 / 306.5 | 0.0 |
| mobile | modded | http | cold-navigation | 1395.3 / 1406.1 / 1409.5 | 208.0 |
| pc | vanilla | file | cold-navigation | 299.8 / 369.4 / 370.6 | 95.0 |
| pc | modded | file | cold-navigation | 707.4 / 709.4 / 719.4 | 202.0 |
| pc | vanilla | http | cold-navigation | 299.1 / 310.1 / 369.5 | 97.0 |
| pc | modded | http | cold-navigation | 695.1 / 717.3 / 725.6 | 202.0 |

Mod运气查询完整58,607条、每页40；Mod全18合法目标，原版按实际12目标对照，权重全部1、无排除。钓点覆盖全季节／天气／水深及600–2600；连续冷导航记录真实点击、hash旧新值、实际建帧及具体前序ready情况，不强求已被快速请求取代的中间路由初始化。

这72次是诊断点，不是p95或旧五次预算通过，也不是Android真机／HTTPS验证。[完整精简组及样本数字见当前定点结果](../../outputs/checks/current/performance-reference/performance-refinement-accepted.json)。

## 测量后的技术决定

下一步需要对料理组合计算做可取消的协作分片：Mod全18合法目标六次虽全部为空，UI仍1558.3–1584.5ms且最长同步任务1360ms；运气58,607条的最长任务325ms。先沿现役纯模型、应用与查询运行时拆解枚举／展开／排序，完整结果只在最终完成后发布。暂不引入Worker或虚拟表格：当前证据先指向同步计算，料理DOM已限制40行；Worker的数据复制／资源与离线交付成本及大表重构均尚无必要性证据。钓点宽范围维持现役模型与缓存，之后若同负载仍影响响应再纳入相同调度边界。连续冷导航本轮最终目标均正确，PC 6/12实际观察到具体前序已建帧且未ready；当前不调整外壳缓存或装载协议。

## 保留的后续范围

鱼类售价／熏鱼／鱼塘某些查询仍会重建正文节点；本批没有将其改为虚拟表格或全面节点复用。搜索仍经唯一业务状态按当前input提交，未新增另一套debounce状态、规则缓存或隐藏控件驱动。完整HTML载入、料理首次解压及非活跃冷帧初始化仍遵循现役外壳边界；不能从这批有限样本推导所有设备、长会话堆峰值或泄漏结论。后续测量保持同一应用／状态／运行时所有权，若改变执行调度则保留完整结果与取消／释放合同。

实际功能与正式交付见[专项](../plans/performance-refinement.md)和总账（当时输出已退出：`outputs/checks/current/performance-refinement-validation.json`）。
