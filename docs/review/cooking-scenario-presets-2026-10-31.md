# 料理搭配时长筛选与场景预设

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：料理搭配时长筛选与场景预设的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

本页列出的 `outputs/checks/current/` 路径是当时输出位置；同名文件可能已被后续批次覆盖，不能据其现在的内容追认本批检查。

2026-10-31。用户要求搭配查询支持持续时间大于等于所选游戏小时，修正钓鱼／采矿等场景权重，并删除场景按钮下说明。本记录更新为本批当前结果；上一批场景按钮的原始32组、61.970秒、24,794,052字节与清理身份保留于[原计划](../plans/cooking-scenario-presets-2026-10-31.md)，不作为本批新执行。本批合同与验收范围见[时长专项](../plans/cooking-duration-presets-2026-10-31.md)。

## 行为与证据

“筛选条件”新增“持续时间 ≥ 数字 小时（游戏内）”，0不限，可用小数。按用户确认的常规流逝，每游戏小时42,000毫秒；不按骷髅洞特殊流逝或暂停推断动态时长。模型在具体原生物品／变体展开并完成Buff覆盖／移除后，检查全部对所选目标有正贡献的最终效果，最短一段也须达到阈值。只影响无关属性、仅负贡献、即时恢复或已覆盖效果不截短目标增益。正阈值不接受day／unknown，0不限保持原完整集合；现役两环境所有实际Buff均timed，不将夹具状态冒称真实浏览器条目。原ordinaryDuration、11字段结果与多段时长显示保持。

钓鱼预设改为FishingLevel5；战斗Attack5／Speed2；采矿LuckLevel5／Speed3；耕种FarmingLevel5／Speed2；采集Speed5／ForagingLevel2。所有场景仍可手调，选中态由实际目标和权重计算，没有额外持久化的预设ID。预设不改变时长；筛选重置清时长与排除，规划重置只清目标／权重。桌面自动查询，手机沿既有筛选或规划草稿应用／取消，无目标时不启动组合查询。按钮下预设说明、aria-describedby及专属样式完整删除。

采矿选择运气有原生证据：现役GameLocation.cs的铜／铁／金／铱等矿点数量含LuckLevel／100的独立额外1块抽取，MineShaft还有出梯分支；因此运气确实能提高额外矿石概率，并非每点固定多掉。FishingRod用FishingLevel影响咬钩及钓鱼能力，移动速度不是本预设所需。换算与用途参见[Buff时长](https://stardewvalleywiki.com/Buffs#Buff_Duration)、[Luck](https://stardewvalleywiki.com/Luck#Luck_Buff_Effects)及专项列出的本地语义位置；未新增来源快照或业务模拟。

## 实现与检查

纯state负责目录、小时常量及合法值，model按显式参数筛选，application沿现有pairing依赖失效缓存，storage仅I/O。偏好采用schema7和唯一cooking-v7键；数据事实继续schema6。旧schema／旧键退出，不迁移、不双读；当前版本选择正常保存恢复。view／模板和样式消费结构结果并接共同手机运行时，无新产品资源或架构边界变化。

一次新空空间构建63.373秒、24,797,071字节、266显式生产输入、24阶段与15候选输出。纯模型／状态／应用／缓存／存储检查、视图／表格／帮助均通过；实际input-set／payload通过，料理实际产物29项通过。纯边界覆盖42000毫秒、相等／小数、同bucket不同duration与品质、覆盖／移除、特殊恢复、非目标短效果、day／unknown、0不限／非法值／上界、保存恢复与缓存／重置。application新增VM断言首轮因跨realm原型比较失败，仅改用既有plain对象比较后定点通过；产品未改，已通过模型检查未重跑。

推进前有限差异：38模型原字节、10非料理完整页／10装配和12报告保持；2料理页仅冻结3处模板整行、1处帮助整行及5份完整当前资源，业务JSON与其余装配严格保持，78资源绑定及候选真实解包通过，17个独立破坏负例全部拒绝。临时oracle在本批接受后退出，不提供旧结构兼容。

Windows Chrome156.0.8078.74完成file／HTTP×原版／Mod×1366桌面／390触摸八身份48个唯一接受组，页面／控制台／请求错误0。固定独立预设向量、全部行分数／排序、完整结果的最终Buff时长oracle、阈值相等及小数、清空、保存恢复、无目标、手机草稿取消／应用、预设与时长互不重置、空态和44px／横溢均通过。原生242＋253的6小时窗口在6保留／6.001排除；单242在8保留／8.001排除。8张实际画面全部逐张查看接受，手机是实际产物视口／触摸模拟，不声称真机或HTTPS实测。

首轮浏览器前4case通过后，验收用Tab提交时长输入，将焦点移到排除搜索弹层，点击被覆盖的预设按钮超时。只修验收为点击现有时长说明使输入失焦，产品／候选未改；保留4首轮接受组，后续只补44组，没有重复已通过完整case。通用cooking.cjs同步当前版本期待后仅语法检查，不冒称重新跑完整套件。

现役delivery adapter本地交付15输出并完整读回，index最后替换；当前基准index全字节相同，两gzip实际解压等于同批bundle。正式严格绑定通过38模型／12页／12报告／532冻结来源／26负控，推进前有限业务差异与推进后包装一致性分开记录。本批没有提交、推送、线上发布或新增性能采样。清理已完成，结果如下。


## 清理与完成

唯一schema3固定原生PowerShell5.1.26100.9711入口一次Plan、独立全范围before、一次Apply与预载stdin after均通过。118目标（112缓存＋6精确普通旧结果）／730文件／334,726,682字节／68目录退出；空0／单111／多7，52保留／401保护／内置7／excluded0，残留、错误和缺失均0。六份同用途旧preset机器结果经rg确认源码／检查／文档零消费者后退出，outputs保护仅在对应祖先展开，其余历史料理记录及用户文件全部保护。旧52、本批执行副本、候选、临时有限比较／交付／审计脚本、分批操作和8张原图均结束用途，不另存archive。

原生宿主只读显式加载自带Security模块，实读effective Restricted／五scope Undefined；没有本批模块加载错误、权限／启动拒绝、换入口重试或策略／ACL修改。独立after确认.build精确52比较文件／40可解析JSON；15正式输出、index基准、两gzip实际解压、12页／12装配／584资源绑定、4事实载荷、266现役来源／7入口及声明证据完整。已删除候选及532冻结副本只继承before实际读取，不虚读。

唯一下一比较根为work/.build/cooking-duration-presets/build，下一明确接受批次整组替换。实现、功能、视觉、本地交付、文档和清理均完成。滚动结果见总账（当时输出：`outputs/checks/current/cooking-duration-presets-validation.json`）、实际浏览器（当时输出：`outputs/checks/current/cooking-duration-presets-browser.json`）、有限差异（当时输出：`outputs/checks/current/cooking-duration-presets-comparison.json`）、本地交付（当时输出：`outputs/checks/current/cooking-duration-presets-delivery.json`）、清理清单（当时输出：`outputs/checks/current/cleanup-disposition.json`）及独立核对（当时输出：`outputs/checks/current/cleanup-verification.json`）。文档收尾只核对本地链接和当前文件，不重复构建或已通过功能／性能检查。
