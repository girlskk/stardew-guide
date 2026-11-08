# 花蜜成品名称

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/crop-honey-names-browser.json":{"batch":"crop-honey-names","startedAt":"2026-10-31T06:41:23.446Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\crop-honey-names\\build2","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\crop-honey-names\\candidate2\\index.html","/artifact/bytes":24807754,"status":"passed"},"../../outputs/checks/current/crop-honey-names-delivery.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\crop-honey-names\\build2","artifact":"index.html","status":"passed"}} -->

保留用途：花蜜成品名称的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-31。作物“花蜜”表在花名后新增默认可见的“花蜜名称”列，原版6条、Mod52条花源全部覆盖。名称按原生花卉物品ID与本地游戏中文资源生成，例如郁金香蜂蜜、蓝爵蜂蜜、玫瑰仙子蜂蜜、薰衣草蜂蜜。支持名称搜索、升降序及列设置，PC／手机和独立报告共源。

实现属于现役来源／显示适配、页面模型与语义列：report.py从已定位的对象及Strings/Objects.zh-CN生成honeyName，依据game.object的GetObjectDisplayName花蜜分支；crop-view-data直接采用schema3。application输出honey-name，列不参与身份或收益规则。花蜜售价、日均、副产物及其他模型事实保持。详见本批记录及[作物合同](../architecture/crop-state.md)。

旧schema9已保存的可见列集合会隐藏新增列，因此作物偏好直接升至schema10／stardew-guide-crops-v10，默认显示新列。旧筛选／列设置不迁移；新版本合法选择正常保存恢复，全局职业和其他领域偏好不变。

原命名证据为 `Strings/Objects.zh-CN` 的 `Honey_Flavored_(O)<itemId>_Name`／`Honey_Flavored_Name`；专属翻译不存在时使用游戏明确的通用模板。`honeyName` 为无单位、非空、不可 null 的显示字段，身份继续使用原生种苗与产物 ID。

## 构建与验收

两次空目录统一构建；首候选用于查出旧列配置默认隐藏问题，最终build2/candidate2为24,807,754字节，最终生成24阶段、15输出。没有升级来源或改变构建入口。

推进前完整有限比较通过38模型、12内页、12报告和完整外壳：36模型／10页／10报告完全相同，两环境作物页模型只允许views版本及58个honeyName；作物页／报告只允许新列及四份JS的明确改动，所有其他字符与事实保持。不是整页豁免。六项定向注册检查通过，另核对原版18表／298行／2827单元的嵌入及独立报告；包含新列默认、名称独立于花名、隐藏列搜索、名称排序和缺值拒绝。

定向夹具检查初轮发现对比表缺完整设备列、战斗渲染／载荷仍用schema9、Base64负例依赖压缩长度等陈旧测试合同；按当前真实产品接口修正，失败及分别定点复跑记录在fixture-repairs，未借此修改产品规则。修正后的crop-page-state、crop-object-seasons、page-rendering及handbook-reader均通过；先前已通过的其他组保留实际执行身份。

Windows Chrome156.0.8078.74、Node24.22.1、Playwright1.62.1、Python3.12.3。file／HTTP×原版／Mod×PC／手机视口触摸模拟共8实际身份全部通过，核对232个名称单元，覆盖完整名与隐藏列搜索、双向排序、显隐即存、当前版本刷新恢复、缓存同运行时与表格复用及退休v9忽略。原版PC另核对6条工匠售价变化与名称稳定。页面／控制台／请求错误0；PC和手机两图已实际查看，名称清楚且完整表横向滚动正常。不声称Android真机或性能实测，没有性能采样。

15正式输出本地交付并完整读回，index最后替换；功能基准与正式index相等，两gzip实际解压等于最终bundle。正式当前严格绑定38模型／12页／12报告、532冻结副本及26负例通过，独立于推进前有限差异验收。未提交、推送或线上发布。

当前结果：定向检查（当时输出：`outputs/checks/current/crop-honey-names-checks.json`）、夹具修正（当时输出：`outputs/checks/current/crop-honey-names-fixture-repairs.json`）、有限比较（当时输出：`outputs/checks/current/crop-honey-names-regression.json`）、[实际浏览器](../../outputs/checks/current/crop-honey-names-browser.json)、[本地交付](../../outputs/checks/current/crop-honey-names-delivery.json)及正式绑定（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）。唯一下一比较root为work/.build/crop-honey-names/build2的52文件，下一接受批次整组替换。

## 清理

唯一schema3固定原生PowerShell5.1入口按Plan／独立before／一次Apply／预载stdin after全部通过：115目标（113缓存＋2精确已合并中间结果）、1,422文件／668,581,986字节／134目录退出；空1／单106／多8，52保留／412保护／内置7／excluded0完整，残留／错误／缺失0。实读宿主5.1.26100.9711 Desktop，effective Restricted、五scope Undefined；仅执行约定进程参数，没有修改策略／ACL或拒绝重试。临时构建、候选、浏览器、两张已查看图片及一次性核对脚本均退出，物理缓存精确52文件；15正式输出、两gzip真解压、12页／12装配／584资源绑定、266来源及7入口、22语义证据独立after实读完整，已删除候选／532副本只继承before实际比较。详见总账（当时输出：`outputs/checks/current/crop-honey-names-validation.json`）、统一清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）与独立复核（当时输出：`outputs/checks/current/cleanup-verification.json`）。
