# 作物加工路线默认列

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

保留用途：作物加工路线默认列的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

2026-10-31开始、11-01完成。本地index26,698,598字节。按用户要求，作物加工路线默认顺序为：原料、产物、来源、设备、直卖收益、加工后收益、加工增值、每设备日增值、产物明细、每批主原料、每批产量、各步加工时间、设备获取；最后一列沿原约定默认隐藏。种苗获取与备注从路线定义、getter、生成HTML、controls、fallback及专属descriptor退出；加工方式对照中的获取列和完整种苗获取资料仍有真实消费者，保留。

来源由原生plantingId定位plant，再由plant.pack定位catalogue.sources.label；sourceLabel为非空、无单位的显示字段，不进入registry，不从显示名或DOM取业务值。静态生成增加显式source_catalogue输入，report唯一调用提供当前query catalogue来源。加工偏好直接schema8／stardew-guide-processing-v8，无旧7读取或迁移；当前8合法自定义列与筛选保存恢复，其余五域及最近物品详情聚焦修复保持。合同见本批记录。

产品仅7文件：priority_report.py/report.py、processing state/storage/application/controls、crops/content-view。生产输入仍275（41 Python＋234资源）、另7入口，两环境24阶段、649载体与15本地输出。一次统一构建；列移除减少字面行HTML，不据文件体积声明性能改善。原P0.1/R0-R7已关闭，不重启架构阶段或新增备份／hash。

接受前有限比较保护38完整raw模型原字相同、12页全部业务输入相同。加工页七个明确布局槽按原生record ID逐项核：原版127、Mod1950唯一记录新增正确source，其余存活TD原字同；十季表13列顺序、标题／单位／宽度、data-column-order、UTF16范围重建、registry和season route-index均正确。5JS变化精确在声明内，133资源、8个items/provider模块、CSS和外壳同；八个非作物页面整字同，两种植页仅共享fallback脚本变。两环境真实State/Storage接口确认v8only、旧7被忽略、source可见、matrix获取与其他业务defaults保持。比较第一轮遗漏data-column-order序号，补为逐列验证后投影通过，未改产品。

定点检查通过processing-state、equipment20、crop-applications、含fallback的crop-content、ProcessingProfessions10、ProcessingRenderTests5及对应JS／Python语法。当前源码14页面、输入／payload绑定通过；实际获取单元约束只按本批routes退役修正，种植页原约束保持，矩阵仍完整连55／278种苗资料与真实创建／获取provider。未重跑全部quick或旧完整实体套件。

Windows Chrome156.0.8078.74八身份8/8、运行错误0：原版／Mod、file／HTTP、PC／390触摸视口。40季节视图和18,584来源单元按native pack校验，真实V/MC筛选；header/body/colgroup/settings均13列、无route acquisition；当前v8合法order/show写入、重载恢复、reset、source排序、页2、公共详情／焦点／偏好、matrix获取按钮均过。首PC首次通过保留，只新增其余7身份。两Mod HTTP默认列图由root实看后作为临时资料清理；默认完整suite额外fresh隔离包装仅语法核对，不冒充重跑旧功能。

15本地输出逐字节读回、index最后替换，基准index和两gzip实际解压匹配。推进后正式strict38模型／12页／12报告／550冻结输入／26负例通过。当前52比较根为crop-processing-columns/build，下一明确接受批次整组替换。没有暂存、提交、推送或部署；清理后最终读回另记末节。


原实施接口：`sourceLabel:string` 是由 `plant.pack` 定位 `catalogue.sources` 得到的非空、不可 null、无单位显示字段。`priority_report` 显式接收 `source_catalogue`，`report.py` 提供相同目录，partial fallback 消费同一结构；不写回原始 registry，不由名称反推 ID。

## 清理与最终读回

2026-11-01沿固定原生PS5.1 schema3工具完成Plan、根独立before、子代理全范围只读审查、一次Apply和预载stdin after。108缓存目标／737文件／361,124,277字节／71目录退出，空0／单102／多6；52保留／66保护／内置7，缓存外废弃和排除0，重解析、冲突、残留、错误、缺失0。宿主实读5.1.26100.9711 Desktop、Restricted、五scope Undefined，无权限／启动拒绝、重试或安全设置修改。

删除后.build精确52文件／40JSON，15正式输出、index26,698,598字节与功能基准相同、两gzip真解压、275现役输入和正式strict38模型／12页／12报告／26负例重新读回通过。550冻结副本仅保留删除前实读证据，不虚读已删文件。当前比较根crop-processing-columns/build，下个明确接受批次整组替换；临时脚本和2张已实看图已退出，无待用户执行删除项。本批实现、验收、本地交付和清理全部完成，没有暂存、提交、推送或部署。
