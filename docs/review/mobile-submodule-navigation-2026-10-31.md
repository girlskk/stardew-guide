# 手机顶部与子模块导航

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/mobile-submodule-navigation-browser.json":{"batch":"mobile-submodule-navigation","startedAt":"2026-10-31T06:23:15.069Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\mobile-submodule-navigation\\build3","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\mobile-submodule-navigation\\candidate3\\index.html","/artifact/bytes":24798743,"status":"passed"},"../../outputs/checks/current/module-home-browser.json":{"batch":"module-home","startedAt":"2026-10-31T06:17:27.445Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\mobile-submodule-navigation\\build","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\mobile-submodule-navigation\\candidate\\index.html","/artifact/bytes":24798332,"status":"passed"},"../../outputs/checks/current/mobile-submodule-navigation-delivery.json":{"batch":"mobile-submodule-navigation","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\mobile-submodule-navigation\\build3","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\mobile-submodule-navigation\\candidate3\\index.html","status":"passed"},"../../outputs/checks/current/mobile-submodule-navigation-validation.json":{"batch":"mobile-submodule-navigation","updatedAt":"2026-10-31T06:30:25.791030+00:00","status":"complete","/build/acceptedBuildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\mobile-submodule-navigation\\build3"}} -->

保留用途：手机顶部与子模块导航的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-31。按用户要求，手机移除“功能菜单”，首页放到原按钮位置；点击当前子模块名称切换同一大模块的子页面，大模块经首页选择。正式index为24,798,743字节；仅本地交付，未提交、推送或线上发布。

## 实现与职责

手机标题独占第一行，第二行依次为首页、当前子模块名称下拉入口、全局条件。子模块列表仅含所属大模块的全部当前有效页面，标记当前项，首页隐藏该入口。支持关闭、Escape、外点与重复打开；选页、首页回返、历史变化、离页及切回PC均关闭弹层并维护焦点。320px长名称可换行，横屏列表保留滚动；PC继续使用原顶部分类和侧栏。

改动只属模板与shell控制器／样式，输入为现役domain/view、menus/menuFor和GuideMobilePresentation上下文，复用同一首页节点与现役导航协议。没有新领域数据、存储键、规则或产品资源。全部旧菜单检查消费者已调整，共用测试helper按首页卡片／当前子模块执行真实操作；新定向浏览器入口已注册。实现合同见[计划](../plans/mobile-submodule-navigation-2026-10-31.md)和[手机架构](../architecture/mobile-integration.md)。

## 构建与实际验收

三次新空目录统一构建，最终build3/candidate3耗时64.824秒，266显式执行输入、24阶段、15候选输出。首轮发现共享报告dialog全屏规则覆盖外壳picker，修正shell专属ID覆盖；第二轮视觉发现原生inset与auto高度仍拉长列表，最终fit-content使花蜜列表为366×414px并居中。没有改共享报告弹层或领域页面。

推进前严格检查通过38完整模型／12完整内页／12报告，532冻结源码与当前绑定一致，26负控拒绝；全量app-script、领域载荷／完整页及12报告与首候选相同，后两次仅外壳手机picker样式变化。input-set、actual-payload、actual-shell通过；actual-pages首轮因旧检查未登记既有fish-detail-habitats-empty消费者失败，核对details.js按habitats.length显示空态后补单项清单，定点复跑14页全过。源码夹具首轮未模拟链接默认跳转及加工等待条件已校准，均属验收修正，未改产品。

Windows Chrome156.0.8078.74、Node24.22.1、Playwright1.62.1。file／HTTP×原版／Mod四手机身份40接受组：39本批最终执行＋1沿用candidate2的file／vanilla作物全部6子入口，保留原执行来源；两候选模板／脚本／全部领域页相同，仅picker高度和标题字号变化。覆盖六域全部有效子页、加工三owner、当前项／关闭／Escape／外点、首页大模块切换、历史前后退、搜索与缓存、全局条件草稿与320／390／844视口及1366宽度同节点恢复。横屏触摸滚到末项补充证据归现有context组，不重复已接受全套。原版PC独立file／HTTP12组来自首候选，后续仅手机样式变化，原执行身份沿用；页面／控制台／请求错误均0。6张最终相关布局已查看。手机结论仅为实际产物移动视口／触摸模拟，不声称Android真机或HTTPS实测。没有性能采样或性能改善声明。

首轮4手机同因外点失败、第二轮加工context.season过强及横屏合成手势定位的验收修正保留在浏览器总账的简明resolved记录；已通过组按实际来源合并，不冒称全部重跑。

## 本地交付与清理

现役delivery adapter更新15正式输出并完整读回，index最后替换；当前功能基准index完整相同，两gzip实际解压等于build3的完整bundle。推进前领域保持与推进后正式绑定分别登记。唯一下一比较根为work/.build/mobile-submodule-navigation/build3，52文件用于下一明确接受批次的完整比较，整组替换；不是旧格式恢复路径。

实际结果见本批检查（当时输出：`outputs/checks/current/mobile-submodule-navigation-checks.json`）、[实际浏览器](../../outputs/checks/current/mobile-submodule-navigation-browser.json)、[PC首页回归](../../outputs/checks/current/module-home-browser.json)、[本地交付](../../outputs/checks/current/mobile-submodule-navigation-delivery.json)和正式严格绑定（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）。清理结果在本节末尾登记，文档收尾不触发重复构建或业务／性能检查。

唯一schema3清理已完成：固定原生PowerShell5.1.26100.9711按Plan→独立全范围before→一次Apply→预载stdin after通过，121目标／2,142文件／1,002,687,212字节／213目录退出；空4／单106／多11，52保留／408保护／内置7／excluded0，残留、错误和缺失0。实读清理宿主effective Bypass、Process Bypass，其余四scope Undefined，仅使用约定启动参数，没有修改策略或ACL。旧52、三候选与非保留执行副本、浏览器、截图和临时脚本结束用途，缓存外无删除。独立after实际读取.build精确52／40JSON、15正式输出、两gzip、12页／12装配／584资源绑定、4事实载荷、266来源＋7入口及22语义证据；已删除候选／532冻结副本只继承before真实比较，不虚读。实现、功能／视觉、本地交付、文档和清理均已完成，[详见本批总账](../../outputs/checks/current/mobile-submodule-navigation-validation.json)、清理清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）与独立核对（当时输出：`outputs/checks/current/cleanup-verification.json`）。
