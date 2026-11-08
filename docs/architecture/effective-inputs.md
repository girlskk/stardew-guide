# 公共页面与有效输入契约

> 类型：架构合同；适用：PC 手册及其公共数据与呈现；独立手机范围以手机合同为准；状态：现役。

现役鱼类加工事实采用[schema3带原料名称合同](processing-atlases.md#鱼类加工带原料名称的显示合同)：物品名称来自objects原生ID映射，设备名称／归属／时间条件来自machines原生ID映射，步骤只保存本步骤的明确原生事实；鱼类领域生成稳定加工记录身份并消费这些事实。没有旧schema1／2读取、字段别名、通用补丁或从显示文字反查身份，页面及外壳不拥有解引用后的价格规则。当前事实与全部全局条件仍沿统一有效输入进入同一个领域应用。

现役打包为 `stardew-guide-v7`，包含种植、加工、鱼类、动物、料理、战斗六份公共定义和 vanilla／modded 两环境。战斗职责见[战斗契约](combat-inputs.md)，原公共页面方案与验收按[历史计划](../plans/unified-effective-pages.md)追溯。目标是让界面、规则、环境事实和状态分别有明确入口。原版与已核实 Mod 组合保留各自的真实证据；每个模块只维护一个公共页面定义，环境提供明确输入。这里描述当前实现，不增加另一套补丁执行器或数据格式兼容路径。

## 四层与外壳

| 层 | 当前职责与入口 | 不承担的职责 |
| --- | --- | --- |
| 数据适配 | `guide_context.py`、`data/` 从显式来源取得原版或已核实 Mod 事实；前端领域 content adapter 按明确环境和内容包输出有效输入 | 不读取个人存档推断默认解锁，不用中文名定位实体，不模拟任意卸载组合 |
| 领域计算 | `domain/` 与 `web/pc/features/*/*model.js` 消费事实及全局条件，计算价格、产出、成本、收益与规则资格；详情独立preview作为显式查询输入，不覆盖全局条件或偏好 | 不读取 DOM、localStorage、文件或环境变量，不在模板和打包中重复公式 |
| 状态与应用 | 各领域 state/application 维护合法筛选、规划、排序、查询和计算缓存；`create({input})` 只消费有效输入 | 不从 JSON script 再次抓取事实，不重新投影内容包，不根据格式化文字恢复业务值 |
| 页面与视图 | `render/` 声明公共定义和环境槽；runtime/视图读取明确传输输入并呈现应用结果 | 不通过改写 script.textContent 把业务结果交给另一控制器，不根据列位置猜规则 |

外壳负责环境和内容包选择、模块导航、上下文发送、准备／激活／停用／释放及失败重试。它绑定公共页面定义和当前环境输入，不计算领域价格。环境事实变化需要新建相应应用；同一有效输入中的全局职业、事件、规划变化由应用按依赖更新结果和缓存。当前版本合法设置继续按既有环境范围保存、恢复；没有旧键迁移或旧协议回退。

## 前端唯一有效输入边界

公共纯契约为 `web/pc/contracts/effective-input.js`。入口为：

```js
const context = GuideEffectiveInput.create({
  environment: 'vanilla', // 或 'modded'
  contentPacks: null     // null 表示当前环境全量；数组为明确选择的原生包 ID
});
const input = DomainContent.resolve(explicitFacts, context);
const app = DomainApplication.create({input});
```

`create` 只接受精确的两个输入字段，拒绝未知环境、未知包、重复包及原版下的 Mod 包。包身份使用 `MC/MF/AM/SVE/RSV/ES/SNS/BF/CR`，原版所有者为 `V`。`context` 提供明确的 `environment`、有序 `contentPacks`、`partial`、`allows`、`requires` 和 `conditions`；条件适用性复用 `global-conditions.js` 的 `effective`。现役料理证据中的 `OTHER` 属于不可勾选来源事实，完整证据仍保留，部分选择不纳入这些来源。

`resolve` 通过 `GuideEffectiveInput.define(context, facts, view)` 输出唯一结构：`{schemaVersion:1, context, facts, view}`。`facts` 是领域计算与查询所需的显式数据，`view` 只放原生身份集合、延期行选择等呈现所需结构。应用入口统一校验当前结构及当前 context，不能传入自行伪造的旧对象。这个契约不遍历任意对象路径，也不提供通用覆写指令。

| 模块 | 领域适配器 | 有效输入的真实内容 |
| --- | --- | --- |
| 种植 | `crops/content-model.js.resolve`；`crops/inputs.js` 负责 DOM 传输读取 | catalogue、methods、unlocks、views、transition、acquisitions；view 给出可见种苗、设备及延期行身份 |
| 加工 | 同一作物内容适配器，消费加工自身明确输入 | registry、index、chains、设备与种苗获取事实；与种植共用内容归属规则，应用和偏好保持加工职责 |
| 鱼类 | `fish/content-model.js.resolve` | 完整 fish/ponds/sites 及投影后的 projectedFish/projectedPonds/projectedSites；完整竞争池保留用于概率计算，不能仅因某来源未显示就删除竞争事实 |
| 动物 | `animals/content-model.js.resolve` | 完整 data 与 visibleData；sourceCatalogues 为明确查询目录。应用消费已投影数据，视图不再次按 Mod 条件裁剪模型 |
| 料理 | `cooking/content-model.js.resolve` | 完整 data 与 visibleData，物品、配方、获取和原料来源关系按原生 ID 一并投影；配对缓存仍归料理应用 |
| 战斗 | `combat/content-model.js.resolve` | 完整 data 与 visibleData；物品、装备、怪物、地点、刷新、奖励、工艺、技能与讨伐奖励按原生 ID 和依赖闭包投影，保留明确原版恢复事实及真实规则范围；应用消费唯一投影 |

DOM 读取只在明确传输边界进行。普通 script JSON 保持来源原文；料理／战斗 runtime 在传输边界严格解码 gzip 包装后，将完整原始 JSON 写回各自的数据节点，供真实 DOM 消费者读取。后续消费者复用结构化 input；不把内容筛选或领域计算后的投影 JSON 写回页面。独立作物和加工报告也提供同源 `crop-content-data`，并在相关 JSON 块已声明后执行同一输入适配器。领域本身不依赖内嵌或独立报告的 DOM 布局。

事件不是另一种完整环境。苏珊事件 `5407917` 对应 `conditions.events.susan`，其原生物品 `303/346/459` 价格事实由现役证据适配器提供，作物、加工、料理的领域计算消费。未包含 SVE 时有效条件关闭。事件变化更新相应价格、收益、排序和缓存，不切换第三套页面。

## 每模块唯一公共页面定义

`render/page_assembly.py` 当前只接受 assembly schema2：

```text
{schemaVersion:2,
 definition:{parts:[{literal}|{ref}|{input}],
             fragments:{fN:{identity,kind,text}}},
 inputs:{stableSlotId:{kind,text}}}
```

`definition` 保存公共模板结构、控件、资源及执行顺序。资源只能为 `script/style`，以 `resource:<真实源码路径>` 声明；`fN` 只是序列化引用，不是业务实体身份。两环境同模块的原始 definition 必须精确相等，构建不允许以环境专属页面图代替这个条件。

环境输入由生产者调用 `parameter(identity,text,kind)` 声明。`data:` 对应明确 JSON 输入（料理／战斗为严格传输包装），`view:` 对应明确预制视图，`text:` 对应环境属性和标题。所有槽必须被使用；缺失、未知、多余、冲突、类型与身份前缀不符或私有 token 泄漏直接失败。`finish` 只展开本次生产声明的 token，不分析完成的 HTML。

种植表按五季节和 seasonal/comparison/woody 角色分别声明 table 输入，另有全年、花蜜、陈酿 table；季节宿主、标签、控制器和控件保持公共。加工按季节分别声明设备选项与 table，延期行池为自己的明确输入。来源说明、适用范围和数据目录各有明确槽。不能把完整页面或整季正文装进一个输入来隐藏重复页面结构。

打包采用 `stardew-guide-v7`：全站只有六个公共 definition，环境仅提供输入引用。相同槽身份、类型及完整文本的输入共享一个存储片段；不同事实继续分别保存。reader 绑定定义和输入并恢复完整文档，各 iframe 独立执行。独立报告和构建验收仍保留完整页，不引入旧格式读取。正式协议拒绝无用／未知片段，原版首开只需要当前原版输入。

## 新增、修改与来源追溯

每次维护差异时，依次核对原生实体、原版事实、Mod 最终事实、所属包、作者修改、适用配置及实际消费者。实体所属包回答“记录来自哪里”，修改者回答“谁改变了现有规则”，两者必须分开。`pack:V` 不能证明该实体仍采用原版规则。

原版与 Mod 快照按现役 manifest 保留，Mod 作者的 `Changes`／原生规则和配置用于解释真实差异。JSON pointer 中的数组位置仅是证据定位，不构成产品实体身份。来源路径、翻译名和显示标签也不构成身份。

以下真实来源示例说明所有者、修改者与获取渠道的区别；原有限比较的执行身份见[原环境事实比较](../plans/unified-effective-pages.md#原环境事实比较的保留身份)：

- **修改原版实体。** 种苗 `301`、产物 `398` 的所属包仍为 `V`。`2026-10-02/mods/[CP] Cornucopia More Crops/manifest.json` 明确作者包 ID 为 `Cornucopia.MoreCrops`。其 `content.json` 显式 Include `data/objectreplacements.json` 和 `data/teabushes.json`；实际配置开启 Extended Crops、关闭 Disable Grape Bushes。`objectreplacements.json#/Changes/5/Fields/301` 将基础物品价改为 300，`#/Changes/6/Entries/301` 删除原版作物定义，`teabushes.json#/Changes/1/Entries/(O)301` 以 16 天成熟灌木产出 `(O)398`。原版 `Data_Crops.json#/301` 为 10 天、3 天复收。最终模型分别保留正确原版／Mod 事实，购买成本为 60／600g，不能与基础物品价 30／300g混为一项。
- **新增实体。** 同一 `teabushes.json` 的原生 `(O)Cornucopia_WhiteGrapeSeeds` 产出 `(O)Cornucopia_WhiteGrape`。它在原版模型不存在，在 Mod 模型由 `MC` 所有；它与原版葡萄 `301/398` 是不同实体。
- **为原版物品新增独立来源。** 原生 `(O)167` 保留同一物品身份。East Scarp 的 `assets/Data/Shops.json` 为原生商店 `Lemurkat.EastScarp_JojaMetroMart` 添加独立 offer，价格 75g；Bear Family 的 `Data/Shops.json` 为 `MadDog.HashtagBearFam_CellarVendingMachine` 添加 `MadDog.HashtagBearfam_JojaCola` offer，25g、`TIME 600 2400`、每日库存 6。作者 manifest、实际 `Changes` pointer、最终获取记录和 `sourceRefs` 在上述记录中逐项对应。增加商店来源不意味着增加另一个 Joja 可乐物品，也不能合并掉不同商店与条件。

当前存储只共享已经声明、完全相等的完整槽；来源样例或有限比较不能推导任意字段覆写、跨环境记录恢复或自动归因规则。

部分包选择继续表示“在已核实 Mod 组合中筛选当前可查询内容和适用条件”。最终快照和个别作者 patch 不能证明所有安装顺序、配置、卸载和兼容组合，因此不把部分勾选描述为完整模拟卸载。新增支持的事实仍沿现有适配器和领域所有者进入，不复制页面，不新增运行时追溯账本。

## 适用检查

领域输入、应用、状态、生命周期及实际产物检查各验证自己的边界。公共定义跨环境精确相等，环境输入和完整产物与声明生产者绑定，业务模型与报告按本次实际变化准备比较；不以新基线自比证明接受前行为。

当前PC验收采用Windows Chrome的file／HTTP实际入口，产品范围及同批接受输入见[项目状态](../status.md)，检查选择见[检查指南](../development/testing.md)。原公共页面批次中的有限模型／页面数量、允许差异和旧assembly比较工具属于[历史执行](../plans/unified-effective-pages.md)；它们不成为当前清单、产品兼容入口或已通过的默认结论。临时比较材料在接受后按清理合同退出。
