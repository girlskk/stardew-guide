# 星露谷数据手册

星露谷数据手册提供游戏资料查询与收益规划，覆盖原版和已核实的 Mod 内容。PC 使用单文件手册；独立手机端采用适合手机的图鉴与详情交互，分别构建 H5 和微信小程序。

## 产品入口

| 入口 | 内容与使用方式 |
| --- | --- |
| PC 手册 | 用 Windows Chrome 打开根目录 `index.html`，支持离线；功能包括综合图鉴、作物、加工、鱼类、动物、料理和战斗 |
| 独立手机 H5 | 按下文启动本机预览；分组图鉴首页提供种子、作物、花、树、灌木、鱼类、钓点、采集品、装备、饰品和工匠物品等查询，Mod、事件与职业在“我的”统一管理；其他图鉴显示接入状态 |
| 微信小程序 | 生成独立产物后导入微信开发者工具；实际平台验收状态见项目状态 |
| [已发布网站](https://girlskk.github.io/stardew-guide/) | 线上发布与本地最新产物可能不同，以发布记录为准 |

[产品范围](docs/product.md)说明各功能和平台边界；[当前状态](docs/status.md)区分实现、验收、发布与尚未完成项。旧手册中的共同手机呈现已经停止维护，新手机端独立建设。

## 快速开始

以下命令在仓库根目录的 PowerShell 中执行。准备 Node.js 24（含 npm）、Python 3.12 和 `py` 启动器；构建前还需具备项目来源清单声明的数据文件。完整环境及来源准备见[开发环境](docs/development/setup.md)。

首次安装或依赖声明变更后：

```powershell
py -3.12 -m pip install -r requirements-build.txt
npm.cmd ci
```

### 手机 H5

```powershell
npm.cmd run mobile:data
npm.cmd run mobile:build:h5
npm.cmd run mobile:preview
```

打开 <http://127.0.0.1:4173/>。预览只监听本机，按 `Ctrl+C` 停止；当前使用构建后静态预览，修改页面后重新构建并刷新，修改来源或导出逻辑时先重新生成数据。

作物及相关年度种植目录提供独立的“种植设置”，选择肥料和临水条件；列表、种子与共用详情读取同一设置。生长时间后的农业学家、肥料、临水标签仅显示实际生效状态，不提供职业编辑。花按真实物品分类与标签查询，树与灌木按植株查询并关联产物；草药不设独立分类，已有资料仍按真实关联使用。具体范围与操作见[手机开发指南](docs/development/mobile.md)。

### 微信小程序

完成依赖安装和 `mobile:data` 后：

```powershell
$env:WECHAT_APP_ID = "wx07374f1aa5915cf4"
npm.cmd run mobile:build:weapp
```

导入 `.build/mobile/weapp/`。AppID 设置、开发者工具验收和各端输出位置见[手机开发指南](docs/development/mobile.md)。

### PC 构建

已经存在的 `index.html` 可以直接使用。重建 PC 手册执行：

```powershell
py -3.12 -B -X utf8 tools/checks/check_environment.py
py -3.12 -B -X utf8 tools/build_unified.py
```

默认统一构建会更新正式 `index.html` 和报告。候选构建、调试及独立报告见[PC 开发指南](docs/development/pc.md)；发布流程见[交付与发布](docs/development/release.md)。

## 技术与代码位置

Python 在构建期读取证据、适配数据、计算规则并输出 PC 页面或手机数据，不需要运行在线业务后端。PC 保持现有 JavaScript 前端；手机使用 React／TypeScript／Taro。共享 core 提供已明确共享的纯能力，各端 UI 与运行状态独立。

| 路径 | 职责 |
| --- | --- |
| `pipeline/src/stardew_guide/` | Python 数据、领域规则、渲染和构建 |
| `web/core/` | 已抽取的共享纯合同与查询／价格选择 |
| `web/mobile/` | 独立手机工程 |
| `web/pc/features/`、`web/pc/ui/`、`web/pc/shell/` | 现役 PC 领域前端及外壳；具体路径见源码地图 |
| `tools/`、`tests/` | 维护工具与有效检查 |
| `data_sources/` | 有当前消费者的数据来源与证据 |
| `.build/` | 构建缓存及有明确用途的接受输入 |

完整职责和当前迁移范围见[系统架构](docs/architecture/README.md)与[源码地图](docs/architecture/repository-layout.md)。

## 开发与文档

- 新人从[文档导航](docs/README.md)进入，按任务阅读对应开发指南与领域合同。
- 修改前遵守 [AGENTS.md](AGENTS.md)；修改文档先遵守[文档维护规范](docs/standards/documentation.md)。
- 按[检查指南](docs/development/testing.md)选择检查；手机完整检查读取已生成的数据和双端产物。
- [当前计划](docs/plans/README.md)说明待完成工作，[验收索引](docs/review/README.md)提供实际执行证据。
- 文档修改后运行 `py -3.12 -B -X utf8 tools/checks/check_docs.py`。
