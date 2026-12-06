# 加工路线的当前身份与条件合同

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

本合同维护证据适配、纯加工领域和页面投影中的路线身份与条件，不增加一级模块或个人存档输入。原修复原因见[历史计划](../plans/entity-contract-repairs-2026-11-04.md)，当前接受状态见[项目状态](../status.md)。

## 原生身份

纯规则接收按原生对象ID定位的对象、原生机器及顺序规则。步骤`output`与路线`final`只能引用真实原生物品；步骤`flavorKind:string|null`单独保存原生FLAVORED_ITEM类型，`preserve:string|null`保存原生原料ID。类型到实际物品的解释在原生规则入口完成，不注入同名虚拟对象，下游商品引用不再补桥。此层沿现役模型采用未qualified原生对象ID，公共引用才加namespace。

路线身份以原生投入、机器、规则及明确派生条件组成，显示名称与说明不参与身份。提前收获使用明确原生种苗及规则身份，不允许任意字符串的`__early`后缀成为身份解释协议。实体创建归属由数据层的同一原生声明结果提供，不由商品类型、名称或显示前缀反查。

## 条件与顺序

步骤与路线必填`conditionStatus:unconditional|conditional|unsupported`、`requirements:Requirement[]`。Requirement必填`id/machineId/ruleId/stage/query/expected/kind/playerId/mailId/mailState/sourceRef`：stage为trigger或output；expected为bool；kind为player-mail或native-query；sourceRef为machine及原顺序index；playerId/mailId/mailState仅在player-mail时为原生字符串，否则均null。id由原生machine、rule、trigger/output及query组成稳定复合身份。

有限条件解释区分静态真、静态假、需要玩家条件和未支持谓词。已证邮件条件保留Current／SigMansplainsHoney／Any及否定；未知谓词为native-query，不能当False或假定成立。后条候选累积前置条件expected:false，同规则多trigger/输出按原顺序分支。路线合并去重requirements，有未支持谓词为unsupported，其次非空为conditional，否则unconditional。

`results.conditionCoverage` 必填 `status`（`complete` 或 `partial`）和 `unresolved` 数组。每条未解析记录含id/machineId/ruleId/inputItemId/stage/query/reasonId/sourceRef，reasonId为unsupported-native-condition。该覆盖仅指条件解释，不声称全游戏渠道完整，不通过中文条件说明反推规则。

全量加工查询保留可成立的已知条件路线及必要未解析提示。自动最佳收益、默认收益规划、生长／职业参考与自动陈酿推荐只使用明确unconditional路线；条件路线展示适用数值与前提，不依据证据采集者个人邮件或存档裁剪。未支持谓词不伪造数值或可用性。本合同不要求任意GSQ解释框架。

本领域的确定性成品路线不接管已有种苗获取workflow：原生机器25、规则Default、OutputMethod精确为`StardewValley.Object, Stardew Valley: OutputSeedMaker`时由种子生产逻辑负责，不能把空ItemId猜成固定商品或利润。只对这一个已知原生方法明确分工，其他未知输出方法／缺真实商品不能靠通用continue掩盖。

## 生产者与消费者

`machine_data`负责当前规则资产和来源适配；`domain/crops/processing_routes`负责显式输入的纯规则结果、顺序与覆盖；`compute`和`domain/processing/records`负责完整结果及页面记录投影；收益选择、种植方法、职业和陈酿消费同一原生输出及显式条件状态。页面模型及前端消费结构化结果，不重复条件解释。

[路线成本](../../web/core/domains/processing/route-costs.mjs) 根据每份投入的煤炭用量和参考煤价，统一求当前辅料成本或净收益。PC 加工图鉴、PC 作物陈酿和手机加工／种植规划使用同一成本函数。作物的逐产物候选选择、收获工作量及种苗成本仍由作物模型处理。

`routes()`只返回当前`{routes,conditionCoverage}`结构，退出旧list出口。页面registry每条必填conditionStatus、requirements及conditionLabel；无条件和直卖记录的label为空，条件文案由适配调用现役条件翻译提供，未知仅给未解析说明，不把原始GSQ露给用户。加工目录必填 `conditionCoverage`。[当前作物模型、catalogue与views](crop-state.md#页面模型与最小事实)传递nativeSeedId与harvestRuleId。后者为normal／early-harvest两个域规则ID，当前early仅绑定原生Cornucopia_MungBeans且由扩展事实校验；旧模型不读，偏好结构未变化则保持各自当前版本。

PC 构建阶段把同场景种植、设备获取、条件语言资料及按原生配方身份索引的路线归属传给 `render/priority_report.py`。模板通过构建阶段提供的资源读取器装配。独立及嵌入报告使用同批输入，保留各自的行范围与页面结构。

同批覆盖计算、目录、陈酿、完整模型、加工方式对照、自动选择、排序／身份和独立回归。当前游戏原生资产适配按真实消费者保留；旧产品字段、虚拟对象和旧格式读取退出。

## 与料理原料来源的边界

料理原料来源已有按原生机器／rule／投入／产出／品质／preserve／必需材料定位的canonical单机事实时，作物单步汇总路线不再重复追加“未核实”镜像。原生条件状态与真实产量区间由该事实拥有；区间3—6与参考均值4.5不同，不能据此认定原生来源未核实。身份及覆盖核对不得使用显示名称、格式化sourceRefs路径或均值作为实体键。

复合加工关系由加工图鉴查询；物品详情优先保留实际单机取得来源和原料内链。不得为新路线再铺一套加工关系或无消费者的复合说明。真实未支持的原生规则仍明确未解析，不因本条去重被伪装为已支持。
