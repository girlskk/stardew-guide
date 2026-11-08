# 鱼塘对象季节查询

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

核对日期：2026-10-31。鱼塘列表以第一列鱼类的常规捕获季节筛选。经济收益和材料获取共用一次选择，默认全部；经营收入、全年生产、产物竞争、数量、材料概率和详情计算不接收这个查询参数。列表切换或筛掉正在查看的鱼不会更换详情对象。

B32已验收的`habitats[].capture`契约1描述原始捕获方式、HHMM时间、稳定天气/事件/规则身份、继承及未支持补丁事实；来源适配继续核验同场景Locations、Fish定义和剧情证据，纯模型不从显示文字推断业务。该合同及钓点weatherId/issueCodes的完整字段、单位和空值见[鱼类、加工状态](fish-processing-state.md)。这次实施不改变下述`habitats[].seasons`对象季节来源、春夏秋冬排序或内容包/魔法鱼饵筛选口径；不把钓点持续收益的未建模原因当成删除对象季节的条件，也不按当前事件或个人进度缩减查询范围。

对象季节使用当前FishState schema7及唯一v7键，合法暂隐藏偏好仍保存恢复；capture不是用户偏好版本，不新增迁移或旧字段恢复。B32实际产物、受影响Chrome与导航性能已通过，完整范围见[修复计划](../plans/architecture-remediation-2026-10-12.md)；下方R5数字继续保留其当时的验收身份。

`web/pc/features/fish/season-query.js` 属于前端纯查询层。公开 `FishSeasonQuery.createIndex(fishRows, allowedPackIds)` 显式接收当前 `fish-data` 原始记录及允许的内容包稳定 ID 数组，返回稳定鱼 ID 到规范季节数组的索引；`seasonsFor(index, fishId)` 读取，`matches(seasons, season)` 判断。接口不读取 DOM、存储、全局条件或文件。鱼 ID 是当前 Data/Objects 稳定字符串，无单位；季节只能为 spring/summer/fall/winter，all 只用于查询且表示不筛选。来源是同批生成的 `habitats[].seasons:string[]`、`contentPack:string`、`magic:boolean`，适用于vanilla／modded两基础环境及有效事件条件；取允许内容包内非魔法鱼饵钓点的季节并集，按春夏秋冬排序。不使用未投影的完整 `habitatSeasons`，不再次调用具有竞争鱼池副作用的 `GuideFishContent.fish`。

重复鱼 ID、缺少列表所引用鱼 ID、非法季节或缺失钓点字段属于当前输入错误，明确拒绝。已知鱼没有常规钓点季节时索引值为 `[]`，只在 all 保留，鱼类单元注明“未标注适用季节”；不猜成四季。四季鱼匹配每一个单季。季节与各视图现役的搜索、来源、材料目标及状态查询取交集。

`web/pc/features/fish/ponds.js` 视图绑定 `pond-season`、`pond-material-season` 两个控件，二者始终同值。选择归纯 `FishState` 的 `pondSeason`，随唯一当前键 `stardew-guide-fish-v8:<profile>` 保存；schemaVersion为8，profile只能为vanilla/modded，苏珊与Mod共用偏好。5组筛选/排序及6张表列序同属这个契约，但对象季节不复制进pond-economy或pond-materials组，也不进入钓点经营条件。完整字段见[鱼类、加工状态](fish-processing-state.md)。

任一控件变化提交一次纯状态动作，统一保存、同步控件并将两个查询列表标脏；只在实际可见时绘制。缓存激活通过GuidePage读取当前偏好和最新全局条件，不回写过时值。读取I/O抛错保留最近规范化内存并显示读取失败，写入失败保留会话选择并显示未保存；实际缺失、JSON损坏、非法版本或非法pondSeason采用all。后续成功读取与成功写入分别解除对应异常。当前目录从完整原始同批fish/pond JSON构造，暂时隐藏内容不会擦除其合法偏好。旧对象季节独立键、领域分散键和restorePondControls已退出，不迁移或回退。

`src/stardew_guide/render/fish_page.py` 在独立报告和内嵌鱼类页面共同接入纯查询脚本及共享 `view-tabs.css`，顺序位于鱼塘控制器之前。section与dialog由明确模板分别生成，不再使用已删除的鱼塘注入模块。资源由统一构建明确登记复制；子标签使用共同 `guide-view-tabs`，不保留旧白色分段卡片样式。

纯查询样例覆盖合法/错误/部分内容与魔法鱼饵排除；候选节点检查执行完整实际产品脚本，以小记录夹具验证两视图同值、单次保存、搜索交集、未知季节提示、缓存和跨场景恢复、损坏/拒绝存储，以及筛选前后金额和概率不变。这类DOM契约检查不冒称浏览器验收。

以下为R5历史验收，不是本次文档核对或当前产物重测：Windows Chrome155.0.8059.79在实际同批index的file/HTTP、三场景完成R5的38组交互；同版本状态、I/O失败恢复、语义列、缓存最新条件、连续键盘移动和释放后旧按钮拒绝操作均通过，页面/控制台/请求错误为0。跨领域全局功能的68组实际交互也已通过；季节查询的精确覆盖以本页所述节点检查范围为准。经济、材料、详情继续复用相同纯鱼塘规则；不因本轮视图和状态迁移修改产量模型。R0至R7已在B45完成；当前性能和交付身份以[修复计划](../plans/architecture-remediation-2026-10-12.md)为准。
