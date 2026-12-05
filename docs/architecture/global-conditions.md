# 全局职业、事件与计算条件接口

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

通用查询原则：职业与事件是计算条件，不能用当前使用者的选择裁剪产品功能或限定查询情形。所有支持的合法分支、不适用条件及切换路径都应可查询并验收。重构永远不兼容旧配置或数据结构；采用单一当前契约，结构变化直接版本化并从默认值开始，不设计旧值迁移、别名或恢复。

## 计算条件与设备交互

煤炭价格、干草价格和平均每日运气由外壳及独立报告的公共“计算条件”面板维护，与游戏环境、职业加成、已解锁事件并列。领域页不建立对应编辑器、独立存储键或间接读取接口。当前schemaVersion 1完整快照以 `assumptions` 对象提供这些参数；当前合法快照缺少新字段时使用明确默认值，不读取或迁移已废弃的动物/鱼类局部设置，职业和事件选择保留。

字段均为有限 JSON number，不接受字符串、null、布尔值或空输入：`coalPrice` 为 g/个，默认 250，范围 [0, +∞)；`hayPrice` 为 g/份，默认 50，范围 [0, +∞)；`dailyLuck` 为游戏每日运气的平均值，默认 0，范围 [-0.1, 0.125]。价格是用户估算投入成本，不是物品直接卖价；每日运气不是食物/装备运气等级，不虚构没有现有规则支持的效果。无效存储字段独立回到默认值；编辑中的非法值保留上次有效计算条件并显示错误，不广播、不保存，不能把空输入误当成零。`normalize`、`selectAssumption` 和 `derive` 均为纯接口，后者通过 `assumptions` 对象暴露规范数值；条件切换沿用修订号、停用与缓存恢复的同一生命周期。

煤炭消费覆盖熏鱼、钓鱼点熏制比较、动物加工及有煤炭辅料的作物加工；干草消费动物饲料成本；每日运气消费现有动物随机产物概率，以及地点规则明确启用每日运气的钓鱼概率。钓点条目提供 `applyDailyLuck:boolean`，缺值表示游戏默认 false，来源为同批 Data/Locations 的 `ApplyDailyLuck`，不按鱼名推断。地点判定先对启用项的 Chance 加每日运气；未忽略鱼类限制时，鱼类判定在等级/水深修正、0.9 上限之后再加同一每日运气，两次独立判定的概率相乘。忽略鱼类限制只进行地点判定；随机判定的有效概率分别限制在 [0,1]，启用项遵循单精度运算。未启用项、鱼品质及鱼售价不受每日运气影响。本机 `StardewValley.GameData.dll/xml` 1.6.15.24356 的 SpawnFishData.GetChance/ApplyDailyLuck 与现有稳定证据 `game.game-location` 的 GetFishFromLocationData/CheckGenericFishRequirements 共同核实该顺序；食物/装备运气等级没有被合并。每个模型接收明确数值。喂草天数、可出门天数、松露数量、技能等级、品质、季节等领域或不同场景条件继续在其实际页面维护。

设备选择只统一视图与真实公共行为，作物与动物保留各自设备目录及偏好作用域。共享组件属于前端视图层，输入设备稳定 ID、显示名称、当前选择和操作回调，输出用户选择意图；不读取存储、不计算收益，不从中文设备名称推导 ID。共用多选下拉、全选/清空、选择摘要、外部点击关闭和 Escape 返回焦点，以及公共样式。共同快捷操作只消费各领域显式设备目录及当前选择，不恢复已退出的参考设备状态。新增真实资源必须同批接入 RESOURCE_FILES、报告嵌入与产物验证，替代后的重复监听与样式退出。

作物煤价适配的纯模型为 `web/core/domains/crops/processing-costs.mjs`，只接收显式路线、产出计划、设备集合和煤价，不读取 DOM 或存储。路线提供 `coalUnits`（number，个煤/个最初原料，无煤为0）及 `coalReferencePrice`（number，g/个，有煤路线当前快照为15，无煤路线为0）；原 `net`/`auxiliaryCosts` 是此参考成本下的预计算，模型用数量乘单价差重定价，并重新比较完整候选路线，保持物品382的直接售价15不变。单步、多步、种植全部方式/已选设备/指定设备及果树、全年种植共用该模型。`plantingMetadata` 按稳定种苗ID声明 kind、growth、regrow、harvests、cost、seedCost、seedPurchaseAvailable；cost是来源参考值，seedCost是经营利润投入，seedPurchaseAvailable是数据适配的明确金币购买资格。无购买的已获得作物种苗按0投入，有购买但未核实报价仍为null；所有季总额/日历/全年利润消费seedCost，成熟木本仍不摊初购价。获取来源不是免费获得声明；无购买途径不等于没有真实获取渠道。陈酿行对应固定明确路线，只有扣辅料后的 `perRaw` 绑定新增 `data-coal-units`/`data-coal-reference-price`，最终总售价及陈酿自身额外增值不随煤价改变。适用路线按当前结构化字段判断，不以某批条目数限定消费者。Python生成的参考数值继续用于独立对照；打开交互报告时使用全局默认250g煤价，静态Markdown明确参考成本与交互报告的区别。

成品售价、扣辅料后净回款与加工增值分别使用明确结构化字段，比较依据、推荐及视图消费遵守[鱼类与加工当前计价合同](fish-processing-state.md#路线产物步骤与计价)。全局成本只调整实际适用的辅料，不改变物品本身的售价事实或静态参考口径。

共享条件与设备交互的原实施、验收及清理身份见[历史架构计划](../plans/architecture-remediation-2026-10-12.md)与[原执行记录](../review/global-features-2026-10-13.md)。当前状态见[项目状态](../status.md)，不在本合同维护历史检查计数或未完成阶段流水。

## 所有权与直接依赖

- `web/core/domains/professions/catalogue.ts`：PC与手机共同职业目录及合法父子选择。输入未知职业记录或显式选择，输出五技能的原生`level5`／`level10`记录；仅依赖标准对象，不读取平台、存储或环境。切换父职业清除不兼容子职业，目录与返回值不成为端内状态所有者。
- `web/pc/contracts/global-conditions.js`：消费共同职业目录与规范化，保留PC事件目录、完整条件及职业标志派生。输入显式 JSON，输出规范条件；无 DOM、存储和金额公式。浏览器资源先装载共同职业的明确构建产物，Node消费者直接消费同一TS源码。
- `web/pc/shell/conditions-runtime.js`：外壳条件状态与页面传输适配。外壳及独立报告管理唯一选择，内嵌页面只接收；输入存储、用户选择、环境及版本消息，输出完整条件和订阅通知。直接依赖上述纯契约及浏览器存储/消息接口。
- `web/pc/shell/conditions-panel.js/css`：维护视图。消费契约目录与 runtime，输出合法 5/10 级选择和事件选择；不计算领域收益。统一外壳在作物、鱼类和动物页面顶部始终使用同一面板。
- `pipeline/src/stardew_guide/render/global_controls.py` 与 `render/templates/global-controls.html`：显式嵌入公共资源与维护模板。独立报告有一个面板，统一手册内页没有重复面板；脚本位于领域控制器之前。构建输入显式登记上述真实文件，不递归打包依赖环境。
- `pipeline/src/stardew_guide/domain/shared/object_prices.py`：物品售价资格的纯共享规则，接收游戏原始英文内部名和类别，输出牧场主适用资格。作物、动物和鱼塘的数据适配使用同一公开接口；页面模型接收显式 `rancherEligible` 布尔字段。英语内部名匹配沿用 Object 游戏规则，不从中文显示名或 DOM 判断；无文件、环境或具体领域依赖。植物奶酪、植物蛋黄酱等虽非动物原料但符合游戏英文名规则的加工物，仍按该公开资格判断。

`global_controls.script_source(shell=True)`仅由外壳显式组装启动上下文；默认资源组装不覆盖普通／嵌入报告自己的profile/context。物品资料提供宿主以明确`readOnly`运行时启动：不读写环境／全局条件键、不调用持久化setContext，也不注册会保存条件的BFCache恢复监听；环境和条件只来自父报告当前请求。普通手册及独立报告的合法保存与恢复策略保持，公开provider查询不激活业务视图。完整引用、准备／取消／重试和实际验收见[实体详情](entity-details.md)。

领域通过 `GuideConditionRuntime.current()` 取得规范快照，`onChange(callback)` 订阅并返回释放函数。`GuideConditions.normalize(value)`、`hasProfession(value, id)`、`derive(value)` 为纯接口；模型接收派生条件，不操作隐藏 checkbox。视图停用可推迟渲染，重新激活使用最新完整条件，不能回写旧全局选择。

## 规范条件

`schemaVersion: 1`，`revision` 为非负安全整数；`professions` 包含 farming/foraging/mining/fishing/combat，每项 `{level5: string|null, level10: string|null}`。职业稳定 ID 沿用游戏 0–29：耕种 0/1 → 2/3、4/5；钓鱼 6/7 → 8/9、10/11；采集 12/13 → 14/15、16/17；采矿 18/19 → 20/21、22/23；战斗 24/25 → 26/27、28/29。10 级只能属于选定的 5 级，清空或换父分支清掉不兼容项。默认均为空，合法父职业的效果由条件派生，不叠加互斥分支。

`events` 包含布尔 bearKnowledge/susan/rivera/artifactGuide/goldenCracker，以及已知稳定 ID 数组 fishingEvents（1056732/5553210/69069247）。事件目录区分剧情、已读书籍与统一计算条件：古物鉴定指南表示已读产生古物售价效果；饼干表示适用对象已经使用，动物和鱼塘共用，猪由模型排除。默认全部关闭，未选 SVE/RSV 的对应事件保留选择但暂停应用。职业跨环境保持同一玩家条件。

`derive` 输出 farmingMode（none/nonartisan/artisan）、fishingProfession（0/1/2）以及 artisan/rancher/coopmaster/shepherd/tiller/gatherer/botanist/tapper/blacksmith/gemologist/agriculturist 等实际标志；金额、概率、质量和生长规则由领域负责。

## 状态与消息

新外壳环境键与全局条件键采用新版本，从默认值开始，不读取旧职业/书籍/饼干与旧环境状态；旧领域键退出，新的领域偏好单独保存。保存失败继续使用本次内存选择并显示未保存，不能伪称持久化成功。

浏览器前进/后退将整个外壳或独立报告从 BFCache 恢复（`pageshow.persisted=true`）时，统一读取当前版本的已保存条件；JSON 可解析且 schemaVersion 正确时，规范化后覆盖内存选择，更新 revision 并广播，不为 `unsaved` 增加内存优先分支。存储缺失、版本不符、JSON 解析或读取失败时沿用现有内存条件。此为当前同步策略，未保存选择不承诺跨该恢复边界保留。保存失败期间当前页面仍可用内存条件计算；应用内部路由切换及 iframe 停用/激活不是整个页面的 BFCache 恢复，不据此读取旧存储。领域偏好的既有存储策略保持各自合同，不扩展本次全局条件决定。

全局条件消息为 `{type:'stardew-conditions', schemaVersion:1, revision, conditions}`，来源必须是当前父窗口；外壳接收页面消息时还验证当前 iframe 实例。首次握手、激活与缓存返回发送完整当前快照；已接收页面拒绝较小或重复修订号。route/ready/link 继续承担导航，route 不夹带另一套职业、事件或熊知识字段；旧单字段协议退出。释放取消订阅，迟到载入或旧实例消息不得覆盖新页面。

传输顺序为：新建和未ready的frame保持hidden，当前合法ready后先显示，再按conditions→route发送。首次合法revision 0仍须接收；子页在路由显示目标区域后activate，父外壳退出并行的直接updateConditions/activate调用，只保留隐藏、失败和淘汰所需deactivate/dispose。停用缓存接收新条件只更新内存，返回路由再绘制。各领域通过[统一启动器](page-startup.md)在真实prepare与尾部消费者准备完成后ready，不恢复专属starter、旧协议或备用读取。

导航协议只接受protocolVersion:1。内页发送ready(kind)及link(hash)，外壳发送route(view, season, topic)；外壳验证已登记iframe来源，ready还核对实际kind，link只接受当前活动实例。内页验证parent来源和版本，无版本/未知版本直接拒绝。动物通过GuidePage公开生命周期接入，隐藏iframe的任何激活请求均拒绝，避免排队中的路由或BFCache恢复事件重开停用页面。全局条件协议的schemaVersion/revision含义保持独立。

独立报告使用同一目录、条件与维护组件。场景依赖的苏珊切换由明确报告场景导航承接，携带当前规范条件，不能迁入旧值或产生独立职业语义。URL 条件只消费一次，保存后移除，后续刷新不重放旧快照。字段内部的单位、倍率、取整和适用对象见各领域规则及其独立预期检查。

删除按生成源、载荷、控件、状态、路由、脚本/样式和检查同时退出；正常筛选、弹框、有效帮助路由和停用缓存保留。按永久不兼容原则，旧detail/compare路由别名和重定向已退出，未知路由使用当前默认页。文件退出遵守[唯一清理合同](cleanup-execution.md#单一维护入口)，首次权限或启动前拒绝停止精确目标，按实际失败层记录，不绕过拒绝重试。
