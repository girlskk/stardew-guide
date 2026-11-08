# 源码职责与目录

> 类型：目录说明；适用：全部现役源码与构建输出；状态：现役。

产品源码按数据与静态产物生成、前端、维护工具和来源分开。`pipeline/` 与 `web/` 在根目录并列；PC 与手机分别消费纯 core，Python 不提供在线业务服务。当前目录已迁移，构建与验收状态由[项目状态](../status.md)维护。

```text
README.md / AGENTS.md                使用入口与执行约束
package.json / package-lock.json     根 JavaScript 依赖与命令
requirements-*.txt                   构建／采集依赖
index.html                          正式 PC 单文件手册
pipeline/src/stardew_guide/
  data/                             来源、事实与证据适配
  domain/                           显式输入的纯领域规则
  render/templates/                 PC 页面模型与唯一 HTML 模板
  build/                            输入声明、组装与交付
    stages/                         在执行目录运行的数据／页面生产阶段
web/
  core/                             已共享的纯 TypeScript 合同与能力
  pc/
    contracts/                      PC 条件、数据与消息合同
    features/                       PC 领域模型、状态、应用与视图
    ui/                             PC 公共组件、表格与样式
    platform/                       载体解码、生命周期与显示状态调度
    shell/                          PC 外壳与导航装载
  mobile/                           React / TypeScript / Taro 工程
    config/
    src/{pages,features,ui,platform}/
    src/crop/                       种子／作物列表与共用详情、独立资料装载
    src/forage/                     采集品普通分包页面及独立资料装载
    src/equipment/                  装备／饰品列表、唯一装备详情及共同资料装载
    src/artisan/                    工匠列表／详情、唯一压缩载荷及端内解码
tools/                              构建、采集、导出、检查与清理命令
tests/                              有效模型、集成、浏览器与辅助检查
data_sources/                       原始来源、证据及明确清单
.build/
  dependencies/                     仍有消费者的本地 pylibs 与 html-qa
  core/                             共享核心的 PC 编译资源
  mobile/                           手机数据、H5 与微信构建
outputs/
  reports/                          原版／Mod 独立报告
  checks/current/                   同用途覆盖的检查结果和有效比较基准
  exports/                          显式按需导出
```

## 找到真正的修改位置

| 任务 | 主要入口与边界 |
| --- | --- |
| 读取新游戏字段或来源 | `pipeline/src/stardew_guide/data/`；登记稳定 ID、版本、单位、空值和消费者 |
| 改价格、生长、产出等规则 | `domain/` 所属领域；纯规则只接显式事实，名称与来源读取留适配层 |
| 改 PC 生成内容或模板 | `render/`、`render/templates/`；同批更新构建声明 |
| 改 PC 交互 | `web/pc/features/<领域>/` 的 application/state/view/runtime；不要把领域规则加入 shell |
| 改共同实体详情 | `web/pc/features/items/` 组合各领域公开 facet；普通自身事实由 `data/item_details.py` 生产 |
| 改手机界面 | `web/mobile/src/pages` 路由、`features` 流程、`ui` 组件；`platform` 处理端内 I/O |
| 改已共享的鱼类查询 | `web/core/domains/fish/`；PC/手机消费范围分别由显式构建和导入决定 |
| 改构建与检查 | `tools/`、`tests/`；不会被产品运行时反向导入 |

## 当前入口与资源登记

`pipeline/src/stardew_guide/build/inputs.py` 以仓库根为基准声明的生产输入及 `RESOURCE_FILES` 是 PC 构建复制依据。`prepare_execution` 在每个 profile 的独立执行目录中只复制声明内容，不能递归复制源码目录顺带带入工具、测试或旧报告。新增模块同时接入导入、实际消费者、构建与适用检查。

`tools/build_core.cjs` 将鱼类价格和职业目录 TypeScript 分别编译为 `.build/core/fish-prices.js`、`.build/core/professions.js`，PC 构建显式消费；两端共同使用职业目录与合法父子选择，端内状态和存储独立。`tools/export_mobile.py` 分别生产 `.build/mobile/data/catalogue.json`、`crops.json`、`forage.json`、`equipment.json`、`artisan.json` 与原生图标；工匠另生成两端唯一交付的 `artisan.packed.json`，标准原文仅用于同批检查。领域合同与查询分别归对应 `web/core/domains/`，手机独立页面按需消费。`tools/mobile.mjs` 生成 H5、微信并提供预览和检查入口。

Python 模块按实际职责入包；`tools/build_unified.py`、`tools/fish_report.py` 仅引导包路径并调用公开入口，生产代码不反向导入工具。各生成阶段以显式执行目录作为当前工作目录，源码位置不决定 JSON 输出位置。每个 profile 下的执行 `work/` 仅表示隔离运行空间，不能当作已退出的仓库源码根。

## 数据、依赖与输出

来源清单、依赖声明和有效代码由 Git 管理；原始游戏／Mod来源及本机依赖按实际用途管理。源码仓库不等于完整游戏数据分发包；普通构建缺来源明确失败，不解析旧 HTML 补齐事实。

`.build/dependencies/pylibs`、`.build/dependencies/html-qa` 等仍有消费者的依赖，在替代环境通过实际验收前保留。当前运行准备见 [维护清单](maintenance-inventory.md)。`.build/dependencies/` 作为实际依赖受清理工具内置保护。证据数量与实际版本以现役 manifest 为准，目录文档不复制每批数量。

`.build` 同时包含可再生执行文件和仍有比较用途的接受输入，不能按缓存目录名整体删除。当前接受身份见 [项目状态](../status.md)，清理遵循 [唯一维护入口](cleanup-execution.md#单一维护入口)。
