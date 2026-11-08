# 装备、怪物与地点的奖励查询统一

> 类型：验收记录；适用：PC 与当时共同窄屏呈现；状态：按原批次保留；执行结果见正文。

<!-- docs-evidence: {"../../outputs/checks/current/combat-unified-rewards-performance-after.json":{"startedAt":"2026-10-25T17:45:03.244Z","/candidate/path":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-unified-rewards\\candidate5\\index.html","/candidate/bytes":24575461},"../../outputs/checks/current/combat-unified-rewards-publication.json":{"batch":"combat-unified-rewards-2026-10-26","buildRoot":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-unified-rewards\\build5","candidate":"C:\\Users\\rli18\\Documents\\Stardew Valley\\work\\.build\\combat-unified-rewards\\candidate5\\index.html"}} -->

保留用途：装备、怪物与地点的奖励查询统一的当次需求、实施边界及执行限制。文中的版本、数量、“当前”和命令只对应所述批次；项目现在的状态见[项目状态](../status.md)，现役规则从[架构入口](../architecture/README.md)查询。

可点击机器结果已核对其批次或构建归属；同名结果被后续覆盖时，应退出相应历史证据链接并保留原执行数字。普通代码路径只记录当时输出位置，不用后来同名结果追认本批检查。

2026-10-26，按[专项方案](../plans/combat-unified-rewards.md)及[输入合同](../architecture/combat-inputs.md)维护现役战斗模块。前置正式文件为 24,559,339 字节，比较输入为 combat-location-rules/build2 的 52 份完整文件。保留已有工作，本批不提交、推送或部署。

## 审计与规则边界

原先三处共用基础概率与玩家说明，但装备和地点仍逐规则拼段落，怪物奖励采用按物品一行的表格。现统一为掉落奖励、数量、概率、条件与特殊规则四列；装备只列当前物品，其每种实际情况可以展开按地点归组的怪物来源。地点使用图鉴基础属性和本地点刷新／奖励入口，名称仍打开完整怪物资料。

源审计同时发现父级矿井规则覆盖五个矿区，逐奖励的内部楼层限制却只在中文说明里，导致小型光辉戒指可能被关联到冰霜或骷髅洞穴。现在由原生生产分支声明地点与内部楼层：516／518 为浅层，517／519 为冰霜，887 跨熔岩末段与深层；采石场内部矿井层 77377 真实满足深层分支，不能按地点名称排除。808 的内部层 >121、森林 292、沙漠节蛋的矿井内部层／非支线条件各自保持。危险怪物状态不是地点资格；史莱姆构造时传入的矿井参数也不冒充当前击杀地点。

产品和规则适配直接使用 schema4，必填新字段 locationScope、locationIds、mineLevelRange、scopeRuleId；装备适配2、采集来源1、偏好3保持。纯 Python 范围合同归 domain/combat/catalogue，数据适配调用它验证生产事实，浏览器 Model 校验同版本输入。没有旧数据双读或用户设置迁移。

同一物品在不同怪物、分支和地点有不同条件时分别计算；只有同一实际击杀可适用的 raw roll 集合才参与独立奖励计算。原生单选池的重复候选槽位保留其权重含义，不算成同时获得两件。合法通用规则没有已收录的适用刷新关联时，全局保留明确受限的未知来源；指定地点严格只接受已知交集，不能把未知当成全地点。已知刷新资料不声称覆盖所有可能出现方式，也不以当前玩家进度裁剪产品。

## 实施与检查状态

实施、实际产物验收、本地交付及唯一清理均已完成。最终 C5 构建63.664秒，[正式 index](../../index.html)为24,575,461字节；259生产输入／环境、413战斗来源保持，无新产品模块或空目录。没有 Git 提交、推送或线上部署。

视图共用单一奖励行／情况 renderer 和临时单选搜索。装备与地点展示来源折叠，怪物主体明确，不为每个奖励重复自己的全量地点来源表；通用奖励在怪物／地点独立折叠，固定装备唯一奖励默认可见。旧段落 renderer 退出。来源表不创建嵌套 colgroup，外层四列及共享测宽职责保持。来源和通用区按展开创建，重复展开复用；返回先恢复通用区，再确保其中来源内容存在，最后恢复内外滚动与焦点。单弹框历史使用原生 locationId、case 与 source row，不增加公开实体、路由或偏好。

前置性能为 file／HTTP × 原版／Mod × 5 个新上下文，4 个操作、16 组、80 个数值，错误0。四类最大 median 为戒指来源37.6ms、饰品来源40.4ms、地点详情123.9ms、怪物奖励41.9ms；后测沿用同事件到非空详情加两帧的定义，预算为前值加 max(50ms,25%) median、前值加 max(100ms,50%) maximum。未重测无关导航或原模块。

新实际浏览器矩阵主要验证 Model→View 消费与交互；其中的行和候选全集来自当前 Model，因此不单独用它声称概率来源正确。来源／概率真值由独立原生分支和合成反例检查承担，有限差异只允许顶层版本与四个新 player 字段，其余原始规则、顺序、数值、条件和来源必须完整保持。

检查总账（当时输出：`outputs/checks/current/combat-unified-rewards-checks.json`）12个不同登记检查通过，同批41次登记执行分别保留C1至C5身份；17条传输及25条检查入口合同通过。新纯反例覆盖跨怪物20%／30%不误合44%、共享与专属判定分离、FTM1／3件、W48两互斥槽只产1件、RockGolem两次独立3%合5.91%／最多2、不同规则来源不合率、区域独立奖励、未知受限来源、本地范围、稳定原生身份及惰性读取探针。实际两环境原生516／517、Woods292、W48及通用饰品另按新生产输入核实。

新增浏览器矩阵（当时输出：`outputs/checks/current/combat-unified-rewards-browser.json`）40个不同身份／132次执行、五份定向消费者72个不同身份／148次执行，合计112不同身份／280次实际执行，最终全部接受。Windows Chrome155.0.8059.85，file／HTTP × 原版／Mod × PC1366／手机390触摸模拟，page／console／request错误0。只复核本批受影响获取、奖励、搜索、刷新入口和返回，没有重跑全部装备属性或原五模块交互。

第一次8项断言误用innerText核对闭合内容，改用已渲染textContent；后续惰性表又暴露4项新矩阵及3项旧消费者在原生toggle任务完成前读取count，改为等待实际表格可见，只复测受影响条件。产品没有因此改动，默认闭合、搜索自动展开、单选不保存、所有情况和中文条件断言保留。一次跨构建应用比较曾把另一复制入口的品牌context传入，正确被guard拒绝；比较夹具改为各自入口构造context，没有放宽产品guard。实际人工查看8张最终C5视图，涵盖戒指已展开来源、饰品、地点怪物表及本地点怪物奖励的PC／手机；其它自动图不冒称人工全看，全部临时图片随后退出。手机仅为视口／触摸模拟，没有新增真机或iOS承诺。

## 性能定位与结果

C2后测14组通过，两Mod地点约282–284ms超预算；来源表按展开创建并用原生分组轻量计数后C3约223ms，延后无用搜索／完整规则组、指定pair直接用本地点关系后C4约197–198ms，仍未达预算。没有放宽预算或反复重测全部组。

实际C4单次CDP采样定位到奖励名称validLink→Application.entity→Model.itemSources约88ms：只验证状态／名称却提前计算全局获取来源。C5将现有acquisition字段改同位置可枚举getter，原Model缓存仍唯一负责；来源、完整实体JSON、内容排除与释放后已返事实行为保持。该Profiler点击229.7ms包含采样开销，只作诊断；共享测宽约21ms、showModal约39ms没有被当作新规则重写。原trace／profile按明确退出条件随缓存清理，精简数字保留于本记录。

[最终性能](../../outputs/checks/current/combat-unified-rewards-performance-after.json)16个受影响组均通过原预算：装备来源8组保持已通过C3身份，地点／怪物8组为C5；后测共40组／200数值，前置16组／80数值。C5Mod地点file106.4ms／HTTP106.2ms median、最高108.1ms，原版39.1–40.1ms；C5怪物奖励32.4–40.5ms median，最高41.5ms。预热仍按原ring→trinket→location→monster顺序，未选动作只作前置、不保留新计时；每组的执行cohort、前值和预算均明确。

## 完整差异与本地交付

有限差异（当时输出：`outputs/checks/current/combat-unified-rewards-delta.json`）38模型／12页／12报告、518冻结输入及552片段同批绑定；非战斗36模型、10页、12报告逐字节同原基准。combat只增加四个player字段和顶层版本，其余全部原始规则／顺序／数值／条件／来源等同。C1至C5完整combat-data始终相同：原版3,096,091字节、Mod7,221,791字节。

C2只调整公开来源展示顺序，已知地点在前、未知在后，全部身份与概率不变；C3计数与C4延迟／pair优化均比较两环境567／775装备、49／67怪物及12／37地点完整奖励输出；C4另比较全部74＋339＝413原生pair详情及本地怪物行完整JSON，逐字段相等，无归一化。C5与C4的数据、Model、内容与概率源逐字节同一，应用契约（当时输出：`outputs/checks/current/combat-unified-rewards-c5-contract.json`）核对1126／1736物品的公开身份和键顺序，以及516、527、FrogEgg、W14完整获取来源相等。惰性仅改变真实消费时机。

[本地交付](../../outputs/checks/current/combat-unified-rewards-publication.json)15输出index最后替换，完整基准index及两gzip真正解压等同两完整bundle，12页与料理／combat各两载荷读回完整。当前严格（当时输出：`outputs/checks/current/architecture-semantics-validation.json`）38模型／12页／12报告、26负控、518源码绑定通过。本批没有重新部署或重新核验线上；前置发布记录为e9f90ab。

## 清理与保留

原生PS5.1.26100.9711／Desktop实读effective Restricted、五scope Undefined。唯一schema3清单沿固定入口Plan→独立全部before→一次Apply→预加载stdin独立after均exit0；同一批号实际读取后用于Plan与Apply，无系统策略／ACL改动、拒绝或绕路。197目标（196缓存＋1已合账中间收据）／3,640文件／1,659,231,466字节退出，52保留／219保护／内置7／excluded0；残留、错误及缺失0。

独立复核（当时输出：`outputs/checks/current/cleanup-verification.json`）before核对400目录、28空／135单／34多目标、全部绝对范围／reparse／交叠／Plan文件长度及518冻结副本；after实读.build精确52文件／40JSON、259现役源及413战斗证据引用，15正式输出／完整基准／两gzip／全部载荷仍完整。旧比较集、五轮候选／冻结副本、Chrome操作、图片、CPU诊断及一次性比较脚本退出；删除后的候选／冻结绑定只继承真实before，不虚读已删文件。当前比较集为combat-unified-rewards/build5，下次明确接受批次整组替换；没有新增备份、恢复点或哈希机制。
