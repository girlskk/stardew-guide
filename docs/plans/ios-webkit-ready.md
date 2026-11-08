# WebKit 页面就绪通知修复

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：WebKit 页面就绪通知修复的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-21。用户已明确要求修复并重新部署到个人 GitHub Pages。前置正式文件为 40,216,075 字节，当前比较输入为 `work/.build/mobile-code-simplification/build4` 的 75 份。此前 WebKit 30 实例与跨引擎 8 个最小用例已经定位问题，见 [排查记录](../review/page-startup-unification-2026-10-21.md)；本批不重新执行前置诊断。

## 范围与职责

仅修改现役 `web/shell/embedded-page.js` 的 `announceReady`：采用块函数体，不返回 `parent.postMessage` 的结果，避免 WebKit 严格尾调用产生错误的消息来源。输入仍为已完成解析的子页面和明确 kind，输出仍为协议1的 `stardew-ready`；直接依赖仍为 DOMContentLoaded、现役生命周期清理和 parent.postMessage。外壳消息来源、协议、kind、当前实例、失败及重试合同保持，不放宽任何校验、不增加业务状态或旧格式路径。

新增有效浏览器回归 `work/tests/browser/frame-ready.cjs`，直接读取显式同批候选；以真实 WebKit 和 Windows Chrome、三场景、file／HTTP 检查五种内部页面首次加载、真实消息来源、缓存返回、条件同步、消息拒绝、失败后迟到ready和重试。测试不替换产品函数或源代码，故障消息仅作为明确标注的负例。

统一检查入口以显式 `--webkit <WebKit可执行文件>` 启用 `cross-engine-frame-ready`，依赖 `input-set` 和 `actual-payload`；普通 PC 检查不自动安装或要求 WebKit。命令为现役 `work/tools/checks/run_checks.py --mode domain --domain shell --browser --only cross-engine-frame-ready`，同时提供同批 `--candidate`、`--build-root`、`--reports-root`、`--playwright`、`--chrome`、`--webkit`、`--output` 和 `--temporary-root`。测试入口登记及显式选择合同由 `test_check_runner.py` 验证。

## 实施与验收

- [x] 单处生产资源修改、统一构建完整候选。
- [x] 有限完整比较：54模型与18报告字节不变，15完整页面仅9个声明资源宿主变化；其余全部内容保持。
- [x] 实际载荷与必要静态检查、双引擎浏览器验收。
- [x] 21输出index最后交付并读回，推进功能基准和3gzip，正式current-strict。
- [x] 更新当前文档、仅发布index到个人girlskk仓库，等待Pages成功并读回线上相同字节。
- [x] 唯一schema3清理及独立前后核对，保留当前75比较输入。

Windows 上的 Playwright WebKit 是引擎级回归，不冒充用户实际iPhone、iOS版本或全功能iOS认证。本批不改变构建入口、游戏公式、当前用户设置、数据快照，不扩大为性能专项；前置性能证据保持原身份。

## 实际本地验收

单次统一构建81.663秒，正式候选40,216,840字节。完整前置比较确认唯一变化为三个场景内种植／加工／鱼类共9个`embedded-page.js`完整资源及对应长度描述；54模型、18报告及其他页面原字节不变，645生产输入副本与现役215源逐项相同。测试只构造独立期望值，不把替换后的源码作为受测页面。

8项不同登记检查通过（7项受影响检查及1项检查入口合同）。WebKit26.5手机视口／触摸与Windows Chrome155.0.8059.85桌面各30个实例，共60个实际同批候选实例全部通过：五种内部页面、三场景、file／HTTP；每个实例均检查真实ready来源、缓存同节点与条件同步、三类非法消息拒绝、明确失败后迟到ready拒绝、跨域可用与新实例重试。正常页面、控制台和请求错误均0。未使用源码覆盖或诊断重发作为通过依据。

21正式输出index最后交付并逐项读回，功能基准及3gzip实际解压已推进。正式current-strict65.043秒、553个异常负例通过。该批精简根因、有限比较、发布与553门禁结论已合入current下`page-startup-unification-validation.json`的predecessor；原同用途结果由当前统一批次替代，不把当前96例frame-ready结果当成本计划60例原始结果。

## 远端发布和清理

已按用户授权只提交并发布正式index到个人`girlskk/stardew-guide`，提交`5c9b6e02995fd5fdf129c36b368a19ce0d4675b6`，GitHub Pages运行`39476622965`成功。规范网址与`?v=5c9b6e0`网址均HTTP200，完整40,216,840字节与本地、已提交文件一致。实际线上HTTPS另用WebKit26.5手机视口／触摸依次打开动物、种植、加工、鱼类、料理，5入口均正常激活且pageerror0；这是Windows引擎级线上测试，非iPhone真机。

首次线上核对使用WebKit Inspector读取40MB响应体，因Inspector缓存淘汰而失败，尚未执行业务断言；改为独立HTTP完整字节核对，并让浏览器仅验证真实页面行为，随后通过。未改产品、未掩盖失败，精简事实已合入`page-startup-unification-validation.json`的predecessor.onlineVerification。

原生PowerShell实际默认Restricted、五scope Undefined；唯一schema3入口Plan、独立全范围before、一次Apply及独立after均完成。161目标（159缓存、2份已合入总账的旧诊断／入口检查结果）、1,190文件、554,797,970字节删除；75保留、133保护、excluded0、内置6，残留、错误及缺失0。删除后.build精确75份／57JSON，18报告、2回执、3gzip真解压、正式index与已提交文件／基准，以及222项现役生产和入口输入重新读回完整。645冻结副本与21候选的比较继承删除前真实证据，不虚读已删除文件。

## 后续接管

本计划数字保持前置修复的历史身份；启动实现与当前验收已由[统一计划](page-startup-unification.md)接管，根因和本计划发布身份合入current的page-startup-unification-validation.json。旧同用途机器文件与旧review在统一批次清理时退出，当前frame-ready结果对应96例统一版本，不再作为本计划60例原始结果引用。
