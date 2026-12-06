# 作物对象季节筛选与子页签

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

换季页面输入直接消费`acquisitions[seed].outdoorSeasonal:boolean`，无单位、不可null，经`plant_acquisition.build`传入。`season_transition`只读取明确布尔结论，说明、状态中文及单独地点规则名字不决定是否进入换季表，缺失或非布尔值明确失败。限时齐豆订单、早收终止变体、明确disabled与相邻季节/跨年语义保持。获取来源按稳定游戏ID、资产及规则字段联接，显示文案不能作为适用性证据。

季节与全年分区直接消费上述结构化适用性，不保留无生产者的status文字条件；购买分类直接接`seedPurchaseAvailable`真布尔值，不把说明、报价或个人progress当作购买证据。作物、果树与灌木均覆盖，显式disabled协议保持。

纯`domain/crops/cultivation.evaluate(seed,crop,early=...,extension=...)`接收基础种苗ID、同场景作物、显式早收布尔和绿豆扩展记录，返回五类稳定地点策略及`outdoorSeasonal/yearRoundLocations/raised/needsWatering/earlyHarvest`结构化事实。`data/planting_conditions.py`负责读取真实资产、核对语义证据、准备来源引用和栽培事实。`data/cultivation_notes.py`根据显式策略生成种植说明，来源适配与全年榜排除说明共用。季节报告消费同场景 `acquisitions[seed].cultivation`，无需重新读取游戏资料。游戏当前XNB整数枚举与SMAPI符号枚举属于显式来源适配，不是旧用户数据兼容。

核对日期：2026-10-31。控件和换季表继续首次实际可见时挂载；现役统一偏好为v9。R0至R7已在B45完成，本文只说明现役查询及呈现合同；构建、功能、性能和交付身份由[架构入口](README.md)指向，不因文档核对声称重测。

温室／姜岛、花蜜、陈酿三处对象季节筛选表示第一列对象的适应季节。它是查询条件，不能替代种植规划的收益场景、播种日期、肥料或全年环境条件，也不能进入利润、产量或设备工作量公式。默认显示全部季节，单季筛选只改变行集合，同一行的金额、概率和排序原值保持不变。

## 明确来源与身份

全年和花蜜使用稳定 `data-plant-id`，陈酿使用明确 plantingId／routeId 关联。对象查询由CropApplication读取同批unlocks中由种苗ID定位的原生 `seasons` 数组，不从DOM反取业务数据；模板中的 `data-applicable-seasons` 仅保留其实际呈现/检查用途。已删除的“生长与获取”入口不恢复。季节只接受 `spring/summer/fall/winter`，空数组表示未标注适应季节；不从中文季节列、第一列名称、列号或获取说明反推。该字段不进入收益公式。

陈酿适配新增 `results.aging[].plantingId:string`，同一完整记录在职业数据重算中保留该字段。它直接由 compute 已有 `for pl in plants` 陈酿生成循环的 `pl.seed` 提供，表示该条路线第一列原料的种植来源；没有单位、不能为 null 或空值，适用于vanilla／modded两基础环境及有效事件条件，不更新数据快照。它不影响原 `item/name/path/rawCount` 等字段或任何收益。

陈酿行输出专用 `data-source-planting-id`，表职责为 `aging`；渲染层通过此明确 lineage 输出同一来源的适应季节，不按名称或只按 item 猜测。它不使用通用 `data-plant-id`，因此不会无意接入原有 disabled 移除或内容集投影，陈酿记录范围继续由原 row_packs 管理。行上的季节查询数据保留原来源，不依赖内容投影后可能已被过滤的种苗维护条目。陈酿控制器只组合季节和原有搜索，不增加种苗获取控件或另一套收益计算。

全部查询由同一作物应用组合：对象适应季节、来源、种植类型、产物类型及搜索按组内OR、组间AND共同决定有序行集合。种苗获取多选已退出，真实获取事实仍供详情。排序、职业和价格更新后继续呈现应用结果，不让多个监听分别覆盖行可见性。空季节数组仅在全部季节中保留，不能默认为四季适用。

## 偏好与公开接口

对象季节归当前统一作物键`stardew-guide-crops-v9:<profile>`的`objectSeasons:{year-round,honey,aging}`。原版和Mod隔离，Susan共用Mod；每个选择仅接受`all/spring/summer/fall/winter`，默认all，各对象视图独立，不跟随经营季节。旧分散键和旧结构完全退出，不迁移。完整字段、默认和模块边界见[作物状态](crop-state.md)。

`CropPlantingState`只规范化显式偏好，`CropPlantingModel.matchesObjectSeason`只接收季节ID数组和规范选择。`CropStorage`负责注入式I/O：读取失败保留最近内存，首次默认；成功读取但缺失、坏JSON或非法版本重置当前默认。写入失败保留会话选择，恢复不能用磁盘中的前一值覆盖未保存选择。`crop-preference-status`分别提示读／写失败；成功写入不冒充读取已经恢复。

`CropPage.objectSeason(view)`与`setObjectSeason(view,season)`供季节控件查询和更新；控制器通过共同生命周期恢复、绘制和释放。旧`GuideCropObjectSeasons`及restore入口退出。`web/pc/features/crops/season-filters.js`提供种植／加工／木本的季节导航和三个对象视图的就地查询，所有监听均可释放；停用不绘制。查询不重算季净利，也不把温室作物限制成只能在室外适生季种植。

`GuideCropSeasonFilters.mount({bar,kind,view,read,onChange,isActive})` 是唯一当前控件入口。kind为route时view只取planting／woody／processing，kind为object时只取year-round／honey／aging；返回refresh／navigate／dispose。领域控制器提供显式读写回调。PC 修改路由季节时直接导航，修改对象季节时就地提交偏好。控件从回调读取当前值，不从 DOM 反推业务状态。停用时拒绝操作，`dispose` 撤销监听并移除自身节点。

嵌入页先建立runtime，再安装transition和panels参与者，随后安装作物controls；当前面板先决定可见表，controls才建立查询记录、排序和列交互。`mountSeasonTransition(host,season)`只在该季换季面板首次可见时解析数据并建立表，之后复用原表和当前筛选。动态表与静态表共用列、季节及释放接口，不预先为五季建立换季DOM。独立报告保留完整直接表格，不依赖嵌入面板来提供查询内容。

季节查询只改变行集合。单项收益按规范计划和路线、当前全局价格及合法设备明确评价；当前缓存依赖见[作物状态](crop-state.md#规范方法载荷与单项评价)。季节导航和查询不得重新引入整套静态`plants`结果，也不能使未显示区域缺少后续可查询情形。

## 横向子页签

`web/pc/ui/view-tabs.css` 是共同横向下划线页签的唯一样式，作物子表、加工视图和鱼塘视图直接消费同一资源。容器使用 `guide-view-tabs`，选中状态来自现有 `aria-selected` 或 `active`；领域继续管理自己的视图身份、路由和偏好。资源同批接显式构建清单及实际独立／嵌入报告，不通过外部 CSS import 破坏单文件离线使用，不新增通用 JS 框架。

验收需核对正确行子集、跨季与空季节、组合查询、职业／价格变化、缓存往返与当前合法偏好、只读存储、两基础环境及有效事件条件下的独立报告；完整记录、公式和显示数值应保持原值。横向页签及左侧主导航另外通过实际桌面布局和键盘操作核对，不将文档或小模型检查记为交付通过。


## 室外经营季节与连续利润（2026-10-24）

2026-10-24的[加工图鉴与连续利润批次](../plans/processing-atlases-season-profit.md)曾采用精确跨季相位，该实现已由[每季新种与跨季成熟复收估算](../plans/crop-planting-modes.md)替代，不作为现役日程规则或旧格式兼容。

现役seasonal／comparison明确接收 `new-each-season|continuous-regrowth`：每季新种在每个适生季按所选日期重新计算生长和播种；跨季连续的每段首季正常新种，后续相邻复收季按已成熟植株估算，不承接前季精确收获相位。all下后续复收季采用完整28天，非复收每季新种；单季计算窗口和成本归属见[两种室外种植模式与现金归属](crop-state.md#两种室外种植模式与现金归属)。经营季节属于收益场景，对象适应季仍只筛行；原生季节来自显式数据，不从行标签或换季表反推。
