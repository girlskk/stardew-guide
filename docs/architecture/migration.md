# 尚未完成的架构迁移

> 类型：迁移映射；适用：Python 数据生产及 PC／core／独立手机职责拆分；状态：进行中。

当前实际目录见 [源码职责与目录](repository-layout.md)。本页记录已完成的边界切换和后续按真实消费者实施的共享迁移。

## 双端构建与验收的目录边界

仓库根只发布正式 PC `index.html`。PC 在 `.build/pc/current/` 保存正式工作产物和同批验收，最近构建尝试及独立检查结果归 `.build/pc/validation/`，候选与详细复验归 `.build/pc/tmp/`。PC 嵌入浏览器脚本从 `web/core/` 生成到 `.build/pc/browser-runtime/`，Taro 继续直接编译共享源码。

H5 和微信分别在 `.build/mobile/<目标>/current/` 交付，在同级 `tmp/` 独立组装和验收。双端共用的手机数据与图标归 `.build/mobile/inputs/current/`，导出执行副本按批暂存于 `inputs/tmp/`。正式端内验收写在各自的 `validation/`，双端共用验收归 `.build/mobile/validation/`。这些回执目录位于实际交付目录之外。

工作区维护回执、清理清单、PC 发布回执和按需导出分别归 `.build/maintenance/`、`.build/pc/release/` 与 `.build/pc/exports/`。已审定的性能预算归 `tests/performance/`。一轮新性能比较在同一个临时验收范围内读取正式版和候选版，使用同一浏览器和测量方法。仍用于复验的旧测量保留原执行身份。根 `outputs/` 已退出，现役读写入口使用上述位置。 [迁移验收](../status.md#公共来源与维护)

## 已完成的目录切换

检查源码按验证职责定位。规则、查询及状态归 `tests/model/`，其中手机专属状态归 `tests/model/mobile/`。实际生成资料的合同归 `tests/integration/`。页面验收归 `tests/runtime/`，按 `pc/`、`h5/` 和 `wechat/` 存放独立入口及各端专属用例，跨端共用样本由 `tests/fixtures/` 提供。目录切换同批更新检查注册、相对导入与操作指南。执行目标、实际构建输入和结果位置由现役检查合同维护。 [测试分层](../development/testing.md)

根目录职责已切换为并列的 `pipeline/` 与 `web/`，工具、检查、来源和生成空间分别归 `tools/`、`tests/`、`data_sources/`、`.build/`。最终职责、输入与入口由[源码地图](repository-layout.md)维护，本批实际构建与检查见[结构迁移记录](../review/repository-layout-2026-11-07.md)。

`pipeline/` 同时是数据生产目录和 Python 包，`build/`、`data/`、`domain/`、`render/` 直接位于其下。以生产职责命名包后，导入路径可直接区分数据生产与端内代码。命令从仓库根定位源码，独立场景从各自的执行根加载声明复制的同批包，依据现役路径登记公共证据的消费者。输入和执行方式见[源码地图](repository-layout.md#当前入口与资源登记)。

公共来源已按[公共来源合同](data-pipeline.md#公共来源的归并合同)切换至稳定的公共资产、作者内容、语义与图像库，生产者和消费者均已接入；新数据按原生ID融合。实际比较、产物验收与旧文件清理分别见[本批记录](../review/public-data-reorganization.md)。

手机水域和加工规划按其实际事实输入分别投影。PC 报告阶段提供来源和同场景获取资料，再由渲染器组装展示。加工路线的共同成本规则由加工领域发布，种植与加工的各端消费者显式引用。手机分包之间共用规划分类与加工方式模型，各分包持有自己的加载流程。当前入口见[源码地图](repository-layout.md#按功能找源码)。

PC 在根 `index.html` 和 `.build/pc/current/` 保留一套正式入口、工作产物和独立报告。新版本先在 `.build/pc/tmp/` 生成候选，发布前从正式入口与正式工作目录读取上一版进行对比。覆盖台账绑定同一套正式资料，内容检查读取实际候选和旧版。验收通过后才替换正式产物，机器结果记录检查结论及构建身份。报告随各自批次保存在对应场景的 `outputs/`。 [构建入口](../development/pc.md#选择正式交付或临时验收) · [当前验收](../status.md#产品与验收)

逐实体台账的完整明细供生成批次的覆盖核验读取，随候选写入 `.build/pc/tmp/` 下的同批目录。覆盖核验读取正式 `index.html`、`.build/pc/current/` 的两套场景资料和正式验收回执。批次通过后清理候选与完整明细，将精简核验回执归入被核验的正式 PC 工作目录。后续正式构建替换时，新批次按需生成自己的覆盖核验回执。 [运行覆盖核验](../development/testing.md#执行-pc-检查)

微信以 `.build/mobile/weapp/` 归集正式产物和临时项目。`.build/mobile/weapp/current/` 保留当前正式小程序并作为验收与开发者工具导入路径，`.build/mobile/weapp/tmp/` 为每次组装或临时预览提供独立批次目录。H5 产物由 `.build/mobile/h5/current/` 提供。 [微信构建入口](../development/mobile.md#构建微信小程序)

## 共享能力的后续迁移

PC 与手机单向消费 `web/core`，各自持有 UI、平台能力和运行状态。已共用职业规范化、鱼类售价选择及本批规划计算，Python 提供原生规则与计算事实。手机图鉴和规划均通过结构化导出接入，具体资料与分包见[手机开发指南](../development/mobile.md#检查与输出)，依赖和代码规则见[手机端开发规范](mobile-development.md)。

| 现役职责／位置 | 目标与当前状态 | 下一步完成或退出条件 |
| --- | --- | --- |
| Python data/domain/render/build 及生成阶段 | 生产 PC 资料与页面，并向手机提供静态图鉴资料和规划输入 | 新增领域通过公开结构化输入接入，数据和规则由实际生产层提供 |
| `web/core/domains/fish` | PC 与手机共用售价选择及 `sites.mjs`、`pond.mjs`、`smoking.mjs`；手机接入当前原生捕获与奖励资料 | Mod 投影影响可见候选，概率计算保留完整竞争鱼池 |
| `web/core/domains/professions` | 五技能职业树、原生身份及合法父子规范化已供PC公共条件与手机共同消费 | 职业选择与存储仍留各端，事件及其它PC条件不随本次提取整体迁移 |
| `web/core/domains/crops` | PC 与手机共用 `processing-costs.mjs` 和 `planting-model.mjs` 中的生长与加工规则。PC 的标准季收益使用 `season-calendar.mjs`，手机「种植规划」从实际播种日推算收获 | 手机分开查询播种日期窗口、成熟木本、换季保肥、蜂房花蜜和木桶陈酿 |
| `web/core/domains/forage` | 手机采集品合同、入口校验、查询及按来源依赖的Mod投影已接入；Python继续拥有出现事实、售价与食用规则 | 后续有真实PC共同消费者时再提取共同行为，不复制PC运行状态或依赖其页面模型 |
| `web/core/domains/equipment` | 手机装备合同、入口校验、查询及修改者／来源依赖投影；Python复用现役装备与公开工艺事实，纯`equipment_values`拥有等级、基础出售参考和提示属性换算 | 装备列表、详情、资料与原生图标归独立普通分包；不改变PC战斗查询、状态或计算范围 |
| `data/cooking_inputs`与`web/core/domains/artisan` | 机器共同输入组装由render下移数据适配；原料理和手机共同消费，core只拥有薄目录、条件选择及严格合同 | 当前单步加工页复用现役机器、风味、食用与职业规则；完整产物、数据和浏览器接受以项目状态为准 |
| `domain/crops/fertilizer`、`data/mobile_plants`与`web/core/domains/plants` | 年度阶段加速由现役纯规则公开同批16格事实；植物适配组合花／草药成员和真实木本语义，core负责薄目录、严格合同与依赖投影 | 作物／种子消费同一成熟事实，植物普通分包只投影年度摘要并跳唯一详情；普通树、果树、茶树和CustomBush保留各自规则，不复制PC状态或推导固定天数 |
| `web/core/domains/devices` 与 `web/core/domains/animals` | 手机消费设备、动物与畜产品的合同、校验及 Mod 投影。两端共用 `animals/planning.js` 的养殖、加工与史莱姆规则 | 由实际结构化来源提供动物、路线、品质与适用条件 |
| `web/core/domains/meals/pairing.js` 与 `web/core/domains/equipment/comparison.js` | 两端共用料理顺序与全匹配计算，以及装备差异判定。各自持有候选、查询、比较和交互状态 | 共用结果按事实、目标和明确原生身份得到，各端消费真实来源 |
| `web/pc/features/*` 中纯 model／部分 application 查询 | 适合共享的规则与共同查询逐领域进入 core；尚未整体迁移 | 明确输入输出、移除 DOM／存储／平台依赖，同批更新 PC/手机真实消费者及检查 |
| `web/pc/features/*` 中 state、runtime、view、controls 与 CSS | 已归 `web/pc/features`；端内交互与业务语义保持 | 端内状态、生命周期与公开入口保持单一所有者；只有发现真实共同纯能力时再拆分 |
| `web/pc/ui`、`web/pc/platform`、`web/pc/contracts` | 纯共同合同可进入 core；PC 控件／装载／通讯合同归 PC | 按真实职责逐项判断，不能把 shared 整体当跨端库 |
| `web/pc/ui/presentation.js` 与 `presentation.css` | 旧网页手机呈现退出后，PC 筛选／规划分组、列设置与列宽定义继续由本模块提供 | 生产清单、嵌入页及独立报告统一读取现役路径 |
| `web/pc/shell` 及 PC 存储、载体解码、iframe 通讯 | 现役外壳与平台能力已归 `web/pc`；不与手机共享运行实例 | 保持端内边界，不作为跨端共享候选；后续变更验证激活／释放／恢复 |
| `web/mobile` | 独立 Taro 工程提供图鉴与规划，微信按各领域装载普通分包 | 新领域按真实页面需求接入结构化资料，页数、预算及结果见[项目状态](../status.md) |

## 迁移的执行边界

规划共用鱼类和作物的 ESM 规则由 `tools/build_pc_runtime.cjs` 生成 PC 浏览器模块。养殖、配餐和装备差异的共用 JavaScript 由 PC 按现役资源嵌入，手机导入同一来源。计算规则提取同步现役调用、资料、入口与定点回归。两端实际结果见[规划接入验收](../review/mobile-planning-2026-11-21.md)。

每次先明确模块层次、输入输出、直接依赖和真实消费者，再改路径或抽取代码。共同参数规范化可以共享；页面实例、当前选择、列序、滚动、草稿和路由留对应端。只因名字叫 model 或 shared 不构成共享依据。

直接采用新的单一接口。迁移同批更新生产者、消费者、构建输入和适用检查；被替代文件与专属检查按统一清理流程退出，不增加旧导出、旧路径包装、字段别名或设置迁移。实际游戏来源与规则证据由真实消费者决定保留，来源升级独立于结构迁移。

鱼类售价矩阵选择首次跨端接入的执行记录见[首批验收](../review/mobile-first-slice-2026-11-07.md)。当前实现、验收和发布以[项目状态](../status.md)引用的记录为准。
