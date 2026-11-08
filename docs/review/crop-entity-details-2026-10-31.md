# 作物名称详情

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/crop-entity-details-browser.json":{"batch":"crop-entity-details","startedAt":"2026-10-31T06:55:31.249Z","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\crop-entity-details\\build","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\crop-entity-details\\candidate\\index.html"},"../../outputs/checks/current/crop-entity-details-standalone.json":{"batch":"crop-entity-details","startedAt":"2026-10-31T07:03:19.728Z"},"../../outputs/checks/current/crop-entity-details-performance-after.json":{"batch":"crop-entity-details-after","startedAt":"2026-10-31T07:04:07.615Z","/artifact/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\crop-entity-details\\candidate2\\index.html","/artifact/bytes":24822826,"status":"passed"},"../../outputs/checks/current/crop-entity-details-delivery.json":{"buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\crop-entity-details\\build2","artifact":"index.html","status":"passed"}} -->

保留用途：作物名称详情的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-31。作物模块所有植物名称可点击查看详情，覆盖季节收益、加工收益对比、果树／灌木、温室／姜岛、花源及换季表；花蜜成品名和陈酿原料名分别显示对应花蜜／路线资料。正式index24,822,826字节，仅本地交付，未提交、推送或部署。

## 实现与资料

纯CropApplication.detail通过原生plantingId、kind及陈酿routeId查询完整当前事实，CropPage公开详情出口，details.js消费结构化结果；模板／CSS／脚本三资源同批接入RESOURCE_FILES与独立／嵌入渲染。名称原生按钮保留搜索高亮和排序原值，controls与延迟transition共用创建函数。一个弹框、一次委托，当前条件变化更新资料并保留滚动；关闭返回原表原列中当前重绘后的名称按钮，同页换路由／停用／释放关闭，缓存返回不复活。

资料包含分类、适生／产出季节、生长／复收、灌木产出日、参考与规划种苗成本、全部收获产物期望量／当前普通品质售价、所选设备每次回款摘要及完整获取／种植说明。多产物使用规范selectionPlans，甜椒四种产物与提前收获方案保持各自原生身份；禁用普通种植行不裁掉现役陈酿来源。花蜜显示独立名称、约4天一批、售价／蜂房日均及副产物；陈酿显示真实原料ID、路线、投入、额外天数、售价、扣辅料回款与桶日增值。未恢复逐项制作配方列表。

views3／作物偏好10、字段和全局条件归属保持，当前筛选／列配置无需重置。当前数据和来源没有升级，业务计算没有变化。详细接口、单位、空值与生命周期见[作物合同](../architecture/crop-state.md)，范围与职责见本批记录。

## 同批构建与功能

两次空目录统一构建；初候选24,822,786字节完成完整功能，视觉检查发现报告header的背景／padding继承到新标题栏，最终只为详情header补padding0、白色背景及继承文字色。最终build2/candidate2耗时64.123秒，269执行输入、24阶段、15输出，628明文片段。两候选38模型／536非CSS冻结副本／所有脚本、数据、表格正文及其他CSS完全相同，仅两环境种植页和作物报告发生这一确切CSS变化。

推进前完整有限比较：38规范模型逐字节不变；12页／12报告各10份完全不变，两份作物页／报告只允许三新增资源与四JS明确改动，所有原有表格／单元格、数据、其他脚本与CSS完全不变；完整外壳保持。269源×2环境的538冻结副本与当前源相等。五项同批定向注册检查通过；原版额外核对18表／298行／2827语义单元（嵌入与独立）。纯模型覆盖同名、多产物、未知成本、无设备、职业／事件／肥料、禁用陈酿来源、局部内容、输入不变与释放；新模型夹具初轮共用两份日历对象导致的测试错误已分开日历修正。实际接线夹具与19渲染方法通过。

Windows Chrome156.0.8078.74、Node24.22.1、Playwright1.62.1、Python3.12.3。主手册file／HTTP×原版／Mod×PC／390触摸模拟共8身份48接受组，核对2120次规范详情查询及4460个名称入口；七表角色、果树／灌木、花源／花蜜、陈酿均有真实点击。覆盖名称搜索／排序重绘、键盘／关闭／适用的真实外点、全局农耕人变化时打开的详情更新与滚动保留、当前按钮焦点、同页路由／跨页停用及缓存不复活。错误0。最终PC／手机两图已实际查看，标题栏高46.5／44px且四边padding0，文字和产物表可读、完整内容可滚动；手机仅为视口／触摸模拟，不声称Android真机。

主手册实际56次尝试：初轮48中42通过；4手机排序因误用排除固定首列的横滑helper、2手机焦点因过早检查异步close事件失败，测试改为真实首列tap和等待当前按钮焦点后仅重测6失败组。最终2视觉接受组在candidate2重执行，48接受结果为40初轮＋6定点复验＋2最终视觉；记录保留每项真实执行身份，未将全48声称最终字节重跑。独立报告file／HTTP×两环境另4PC身份均通过植物／花蜜／陈酿真实点击、关闭／Escape／外点、重开与焦点，错误0；初轮漏展开默认折叠收益区，按真实summary打开后1＋3定点接受。独立功能来自candidate1，最终仅CSS差异由完整比较及视觉承接。

## 受影响性能

修改前冻结四组现役P0 cold-entry、各5次，全部功能结束后最终候选独占复测20样本；60未计时准备步骤、完整环境／方法和原预算保持。20样本均有效，四组预算全部通过，未放宽阈值，不宣称整体提速。

| 冷启动 | 前测中位／最大ms | 最终后测中位／最大ms |
| --- | ---: | ---: |
| file原版 | 378.1／395.5 | 374.7／388.2 |
| file Mod | 740.9／762.4 | 775.4／812.5 |
| HTTP原版 | 375.1／377.7 | 385.3／386.3 |
| HTTP Mod | 741.2／756.2 | 816.5／829.3 |

## 本地交付与清理

15正式输出本地交付完整读回，index最后替换；当前功能基准index相同，两gzip真正解压等于最终bundle。正式严格绑定38模型／12页／12报告、538冻结副本及26负例通过；推进前有限差异和推进后当前绑定分别记录。下一完整比较root为work/.build/crop-entity-details/build2的52文件，下次接受批次整组替换。

唯一schema3固定原生PowerShell5.1入口Plan／独立before／一次Apply／预载stdin after全部通过：133缓存目标、1,447文件／669,457,802字节／151目录退出，缓存外删除0；空9／单115／多9，52保留／69保护／内置7／excluded0完整，残留／错误／缺失0。宿主5.1.26100.9711 Desktop实读Restricted、五scope Undefined，仅使用约定进程参数，没有修改策略／ACL或拒绝重试。旧比较输入、两构建非保留副本、两候选、Chrome／原始性能执行／复验诊断／初始及最终图片／一次性核对脚本均退出，物理缓存精确52文件；15正式输出、两gzip真解压、12页／12装配／588绑定、269源及7入口、22语义证据独立after实读完整。已删除候选和538副本只继承before真实比较。详见总账（当时输出：`outputs/checks/current/crop-entity-details-validation.json`）、统一清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）与独立复核（当时输出：`outputs/checks/current/cleanup-verification.json`）。

当前机器结果：定向检查（当时输出：`outputs/checks/current/crop-entity-details-checks.json`）、模型（当时输出：`outputs/checks/current/crop-entity-details-models.json`）、有限比较（当时输出：`outputs/checks/current/crop-entity-details-regression.json`）、[实际主手册](../../outputs/checks/current/crop-entity-details-browser.json)、[独立报告](../../outputs/checks/current/crop-entity-details-standalone.json)、性能前测（当时输出：`outputs/checks/current/crop-entity-details-performance-before.json`）、[性能后测](../../outputs/checks/current/crop-entity-details-performance-after.json)、[本地交付](../../outputs/checks/current/crop-entity-details-delivery.json)及正式绑定（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）。
