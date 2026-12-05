# 动物名称、钓点筛选布局与加工辅料扣价核查

> 类型：历史计划；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：动物名称、钓点筛选布局与加工辅料扣价核查的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-20。状态：实现、受影响验收、正式本地交付、current-strict、文档及统一物理清理／删除后独立读回均完成。本批沿现役边界维护，不重开R0至R7。前置正式index40,601,618字节，比较集合为work/.build/performance-refinement/build2的75份（54模型、3完整bundle、18报告），215项声明生产输入／场景。保留已有未提交工作；不提交、推送或远端发布。

## 授权范围与职责

1. 外壳展示：用户要求模块名“动物养殖”精简为“动物”。统一PC导航、手机功能菜单／当前位置、document title及iframe可访问标题，帮助中的对应模块称呼保持一致；原生animals路由、实体ID、状态键和默认列不变。
2. 鱼类钓点呈现：当前sites-view把局部重置挂到.site-filter-panel，其他控件则在内层.site-filter-row，因此按钮不参与横向flex。改为显式内部筛选行末尾，保留必要窄屏自然换行和手机筛选草稿。重置仍消费原有FishState局部defaults，不改变全局条件、查询规则、缓存或偏好。
3. 动物辅料审计：从原生machine/rule/input/output/fuel ID贯通Python路线生产、逐步批次折算、data对象价格／职业资格、前端模型、全局条件、应用缓存及表格／详情。核对煤炭ID382使用全局coalPrice，其他辅料按当前合法职业下普通品质可售价值扣除，主原料另作增值比较。原有公式routeValue=产物总售价−辅料成本，gain=routeValue−主原料直售；是否需要修规则，以实际证据审计结论为准，不为怀疑预先改公式或增添成本模型。

## 输入输出和直接依赖

| 所属层 | 真实输入→输出及消费者 | 约束 |
| --- | --- | --- |
| 外壳模板／app及帮助 | 展示名称→PC／手机导航、标题和说明 | 只变文案，animals稳定ID不变，不读旧设置 |
| fish sites view | 现有明确筛选host与局部reset操作→同一行末尾按钮 | 呈现挂载位置，不从DOM推导业务；手机应用／取消与生命周期保持 |
| animal data／routes | 当前机器和物品事实→每1份主原料的amount/fuels/steps | 原生ID、数量、品质、依赖及来源完整；不自译、不按个人存档裁剪 |
| animal model／state／application | 显式路线和统一职业／煤价→net/gain／推荐及稳定结果 | 只按有证据的问题修正；若计算已正确，保留模型并补独立回归及实际数值说明 |
| build／验收 | 显式215生产输入→同批index及18报告 | 源码冻结后统一新鲜构建；检查读实际候选，禁止覆盖源码充当验收 |

## 有限验收与交付

先汇总两个辅料独立审计、真实路线样例、UI消费者和必要回归，再统一构建。若只有文案／布局变化，54模型、全部业务JSON、有序表及22类默认保持精确，页面与外壳仅接受明示文案／host增量。若发现真实规则错误，先在此登记实际规则、影响与独立预期，再实施与验收。

验证煤价0／非默认／默认、其他真实辅料、逐批折算、主原料与同ID辅料、职业／品质／苏珊和全局条件改变后的查询更新。实际Windows Chrome覆盖三场景file／HTTP、PC与手机视口触摸：模块名与导航一致、钓点reset归属和可达、局部重置保留全局条件、产物加工实际行与独立成本预期。只执行受影响检查，不重复全历史或新性能采样。

21正式输出index最后替换并读回，基准及3gzip真解压推进后执行正式current-strict。文档、review索引与current同用途结果按实际更新；已通过检查不因文档和清理重跑。临时材料只交唯一schema3官方工具Plan／独立before／Apply／预加载after，下一相关批次只保留当前75份真实比较输入。未执行项不得记通过。


## 实施前审计结论与冻结范围

两个独立审计均确认现役加工成本正确：原版92、Mod568、苏珊568共1228条路线／2276步，逐步按累计产量÷当前input重建产量与全部有序fuels均一致。实际辅料只有382、Cornucopia_Beeswax、174、176；两个Mod场景各208条含煤、76条含蜂蜡、4条含大蛋、4条含蛋的路线。职业影响辅料普通品质的机会成本，煤始终用全局单价；同一主料的品质单独处理。分数批次蜂蜡0.2及多产物均正确。没有规则缺陷，不改现役公式、路线适配、金额字段或缓存。

本批生产变化限定4个完整资源：web/shell/app.js、render/templates/unified-shell.html、render/templates/guide-help-environment.html及web/domains/fish/sites-view.js。模块显示名／iframe标题与帮助对应称呼同步；钓点重置仅改显式挂载位置到panel的直接子筛选行。215生产输入不增减，状态schema与22默认列不变。必要回归补入现役动物实际模型检查，最终页面核对全局煤价0／25／250、职业／主料品质及真实蜂蜡／蛋／大蛋扣价。一次性审计只作为验收证据，不参与产品。


## 本批最终验收与交付

当前[动物名称、钓点筛选布局与加工辅料核查](../plans/animal-cost-and-filter-layout-2026-10-20.md)已完成实现、受影响验收、正式本地交付、current-strict和统一清理。index **40,601,597字节**，构建81.650秒；当前比较输入为`work/.build/animal-cost-filter/build`的75份（54模型、3完整bundle、18报告），每场景215项生产输入。

模块显示名统一为“动物”，覆盖PC导航、手机功能菜单／当前位置、页面与iframe标题和对应帮助。鱼类“钓点收益”的重置直接挂在明确的筛选行末尾，PC参与同一横向布局，窄屏保留自然换行；手机仍使用原有筛选草稿应用／取消。animals原生路由、状态schema、22类默认列及计算公式保持。

动物加工成本审计确认原有公式正确：加工回款＝产物总售价−辅料成本，加工增值＝加工回款−主原料直接售价。煤炭382使用全局单价（默认250g/个），蜂蜡Cornucopia_Beeswax、蛋176、大鸡蛋174按普通品质、当前合法职业后的直售价机会成本扣除。原版92／Mod568／苏珊568共1228路线、2276步骤的累计产量与全部有序辅料逐条核对一致；45实际金额例及另一独立审计24手算例通过。分数批次蜂蜡0.2、多产出、工匠蜂蜡价、牧场主蛋价、主料品质、煤价0／25／250与缓存返回更新均按各自实际检查覆盖；没有成本规则修补或第二套模型。

14个不同受影响登记、12个实际浏览器身份／108子检查通过，4张实际最终帧已逐张查看。Windows Chrome155.0.8059.80覆盖三场景file／HTTP、PC与手机视口／触摸模拟，正常页面／控制台／请求错误0。有限接受44.864秒／14负控，正式严格检查63.802秒／553负例通过；21输出index最后替换、逐项读回，功能基准与3gzip已推进。

唯一schema3工具已完成Plan、独立全范围before、唯一Apply及预加载stdin独立after：176个缓存目标／862文件／378,889,963字节退出；75保留／122保护／excluded0／内置6，残留、错误、保留与保护缺失0。删除后物理.build精确75份／57JSON，正式21输出、3gzip实际解压、215现役源码及588料理／22语义证据完整。21候选与645冻结副本只继承删除前实际before，不虚读已删文件。无缓存外删除；前置performance四结果及72样本仍有消费者，继续保护。 未提交、推送或远端发布。

前置查询与呈现修复的344个实际浏览器身份和72个定点样本保留历史执行身份，本批没有重测性能。既有一次解析、原子列提交、细粒度缓存和钓点概率复用继续有效。[性能与交互审查](../review/performance-review.md)保留前置诊断的测量结果和范围，原输出 `outputs/checks/current/performance-reference/performance-refinement-accepted.json` 已退出。这些结果不计成本批新测。

实际生产变更只有以下4份，215声明输入／场景及645冻结副本已按原字节核对：

- `work/src/web/shell/app.js`
- `work/src/stardew_guide/render/templates/unified-shell.html`
- `work/src/stardew_guide/render/templates/guide-help-environment.html`
- `work/src/web/domains/fish/sites-view.js`

14个不同注册项实际通过：`animal-application`、`animal-route-rules`、`animal-state`、`input-set`、`actual-payload`、`actual-pages`、`animal-model-rules`、`actual-animal-page`、`fish-page-state`、`fish-site-columns`、`guide-help`、`global-conditions`、`page-context`、`actual-shell`。

有限业务接受实际统计：`{"rawModels":54,"bundles":3,"embeddedPages":15,"standaloneHtml":9,"markdown":9,"frozenProductionInputs":645,"sourceBoundResetHosts":6,"declaredHelpSentences":9,"businessJsonBlocks":132,"orderedTables":210}`；14个实际负控拒绝，44.864秒。完整差异只允许已声明4资源文案与重置host，原规则、原生身份、完整数值、源码绑定和全部默认保持；不把旧current-strict代替推进前接受。

正式严格检查actual coverage：`{"completeCommonModelFiles":51,"completeCropPageModels":3,"completeProfileBundles":3,"comparisonInputFiles":75,"contentDeliveryFiles":19,"currentReceiptFiles":2,"embeddedPages":15,"standaloneReports":18,"completeOrderedTables":210,"businessJsonBlocks":132,"deferredSeasonalBodies":15,"negativeControls":553}`。

验收中有限比较的容器序列化及负控构造、手机动态dialog关闭后的locator失效均属工具定位问题；只修正工具并按真实分次续跑，未因此修改产品或重建，原失败尝试保留，不称首次全绿。

机器记录：总账（当时输出已退出：`outputs/checks/current/animal-cost-filter-validation.json`）、受影响检查（当时输出已退出：`outputs/checks/current/animal-cost-filter-checks.json`）、实际浏览器（当时输出已退出：`outputs/checks/current/animal-cost-filter-browser-validation.json`）、有限业务接受（当时输出已退出：`outputs/checks/current/animal-cost-filter-business-comparison.json`）。前置344浏览器身份、72定点样本、原视觉及其环境继续保留历史身份，本批没有新性能采样。
