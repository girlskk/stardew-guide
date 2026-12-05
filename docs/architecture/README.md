# 系统架构

> 类型：架构总览；适用：PC、独立 H5、微信小程序及共用数据生产；状态：现役。

根目录采用 `pipeline/` 与 `web/` 并列；前者负责数据和静态产物生成，后者包含 PC、手机及共享 core。项目在构建时读取游戏与 Mod 证据，生成查询资料和页面；用户在前端选择条件并查询、计算。Python 是数据生产与预计算程序，当前不提供在线业务后端。产品覆盖和各端交付阶段分别见 [产品说明](../product.md) 与 [当前状态](../status.md)。

## 两条交付链与共享边界

```mermaid
flowchart LR
  E[游戏与 Mod 证据] --> P[Python 适配、规则与预计算]
  P --> R[PC 页面模型与模板]
  R --> I[单文件 index.html 与独立报告]
  P --> J[手机结构化 JSON 与图标]
  J --> T[React / TypeScript / Taro]
  T --> H[独立 H5]
  T --> W[微信小程序]
  C[web/core 共享规则与查询] --> I
  C --> T
```

图中箭头表示构建或运行时的数据与资源消费。Python 为手机生产图鉴与规划资料。手机构建使用各领域的数据合同检查同批静态资料；H5 和微信在页面需要时读取现役资料，再按玩家当前选择查询。PC 与手机共用职业规范化、售价选择、作物生长规则及加工路线择优、钓点、鱼塘、熏鱼、养殖、配餐与装备差异计算。手机按实际播种日推算作物收获，PC 的标准季收益使用经营季历。本地资料导出与实际验收见[手机开发](../development/mobile.md)和[迁移映射](migration.md)。

旧共同窄屏呈现按独立手机替换决定退出。PC 桌面保留其公共控件，独立 H5 与微信分别构建和验收。旧执行身份见[历史记录](mobile-integration.md)。

## 阅读与修改入口

| 要理解或修改的内容 | 文档 |
| --- | --- |
| 按功能找数据、计算和页面 | [按功能找源码](repository-layout.md#按功能找源码) |
| 各目录负责什么 | [目录职责](repository-layout.md#目录职责) |
| 来源如何变为产品数据，哪些层允许读文件 | [数据生产与依赖](data-pipeline.md) |
| PC 如何装载页面、保存状态和导航 | [PC 运行时](pc-runtime.md) |
| 独立手机如何组织、共享和接入平台 | [手机端开发规范](mobile-development.md) |
| 共享能力的后续迁移 | [迁移映射](migration.md) |
| 安装、构建、预览和检查 | [文档导航中的开发入口](../README.md) |

## 不变的职责边界

- 实体计算、关系、去重、引用与状态使用游戏原生 code/ID；派生记录以原生 ID 和明确规则 ID 构成稳定身份。名称只用于显示、文本搜索和名称排序。游戏规则读取原生属性时，必须先由 ID 定位记录。
- 领域规则接收显式事实与条件，不读取文件、环境、DOM 或本地存储。视图消费结构化结果，不从中文标题、列位置或格式化文字反推业务输入。
- 构建只组合明确生产输入和资源，不改变业务规则；产品源码不依赖工具、测试或历史产物。跨领域使用公开接口，shared 不反向依赖具体领域。
- 当前合法条件只影响筛选、计算和适用说明，不能按采集者的存档、职业、季节或进度裁掉查询能力。未知与零、不适用、无效果分别表达。
- 开发直接采用当前单一合同，生产者、消费者、资源声明与检查同批更新；不保留旧路径包装、字段别名、旧状态迁移或双格式读取。有效来源与规则证据按真实消费者保留。
- UI、平台 I/O 与运行状态由对应端持有；共享纯规则和共同查询不共享页面实例、DOM、路由或偏好存储。

## 领域与公共合同索引

| 范围 | 当前合同 |
| --- | --- |
| 综合图鉴 | [目录与复用边界](comprehensive-catalogue.md) |
| 作物 | [状态与语义列](crop-state.md)、[对象季节筛选](crop-season-filters.md) |
| 加工 | [加工图鉴](processing-atlases.md)、[路线身份与条件](processing-route-contract.md)、[设备制作与获取](device-acquisition-contract.md) |
| 手机工匠查询 | [单步加工、全局条件与压缩交付](mobile-development.md#工匠物品的数据与生产条件) |
| 鱼类 | [鱼类与加工状态](fish-processing-state.md)、[鱼塘对象季节](fish-object-season.md)；独立手机合同见手机规范 |
| 动物 | [状态与生命周期](animal-state.md) |
| 料理 | [领域功能、规则与数据](domains/cooking.md) |
| 战斗 | [领域功能与资料准入](domains/combat.md)、[有效输入与页面契约](combat-inputs.md) |
| 实体详情 | [公共接口与场景](entity-details.md)、[自身内容与字段](entity-detail-completeness.md)、[轻量描述](entity-descriptor.md) |
| 全局与局部条件 | [职业与事件](global-conditions.md)、[详情试算](conditional-detail-controls.md) |
| PC 打包与装载 | [明文手册](plaintext-handbook.md)、[有效输入](effective-inputs.md)、[页面启动](page-startup.md) |
| 表格与 UI | [表格呈现](table-presentation.md)、[PC UI 规范](ui-standards.md) |

修改某个领域只需进一步阅读其真实依赖的合同。历史修复与原预算从 [验收索引](../review/README.md) 按用途追溯，不作为新人理解架构的前置阅读。
