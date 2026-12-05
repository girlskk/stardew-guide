# 星露谷数据手册

星露谷数据手册提供游戏资料查询与收益规划，覆盖原版和已核实的 Mod 内容。PC 使用单文件手册；独立手机端提供图鉴、收益规划与条件设置，分别构建 H5 和微信小程序。

要修改某个功能，可以直接[按功能找源码](docs/architecture/repository-layout.md#按功能找源码)，查看对应的数据、计算和页面入口。

## 产品入口

| 入口 | 内容与使用方式 |
| --- | --- |
| PC 手册 | 用 Windows Chrome 打开根目录 `index.html`，支持离线；功能包括综合图鉴、作物、加工、鱼类、动物、料理和战斗 |
| 独立手机 H5 | 按下文启动本机预览。通过“图鉴”查询种植、采集、料理、加工、养殖、装备和怪物等资料，通过“规划”比较收益和搭配；Mod、事件与职业在“我的”统一管理 |
| 微信小程序 | 生成独立产物后导入微信开发者工具；实际平台验收状态见项目状态 |
| [已发布网站](https://girlskk.github.io/stardew-guide/) | 线上发布与本地最新产物可能不同，以发布记录为准 |

[产品范围](docs/product.md)说明各功能和平台边界；[当前状态](docs/status.md)区分实现、验收、发布与尚未完成项。原单文件手册的手机呈现已批准退出。当前手机产品为独立 H5 与微信小程序。

## 快速开始

以下命令在仓库根目录的 PowerShell 中执行。准备 Node.js 26 LTS（含 npm）、Python 3.12 和 `py` 启动器。首次构建还需配齐游戏与 Mod 来源，并在来源根下准备 `.build/dependencies/pylibs/`。具体步骤见[构建依赖](docs/development/setup.md#安装普通构建依赖)和[来源准备](docs/development/setup.md#来源准备)。

首次安装或依赖声明变更后：

```powershell
py -3.12 -m pip install -r requirements-build.txt
npm ci
```

### 手机 H5

```powershell
npm run mobile:data
npm run mobile:build:h5
npm run mobile:preview
```

打开 <http://127.0.0.1:4173/>。预览只监听本机，按 `Ctrl+C` 停止；当前使用构建后静态预览，修改页面后重新构建并刷新，修改来源或导出逻辑时先重新生成数据。

图鉴、规划和种植设置的操作见[手机开发指南](docs/development/mobile.md)。

### 微信小程序

完成依赖安装和 `mobile:data` 后执行下列命令。构建默认读取源项目配置中的 AppID。

```powershell
npm run mobile:build:weapp
```

在微信开发者工具导入 `.build/mobile/weapp/current/`。临时预览运行 `npm run mobile:build:weapp:tmp`，导入终端打印的批次目录。AppID 设置和验收步骤见[手机开发指南](docs/development/mobile.md#构建微信小程序)。

### PC 构建

已经存在的 `index.html` 可以直接使用。重建 PC 手册执行：

```powershell
py -3.12 -B -X utf8 tools/checks/check_environment.py
py -3.12 -B -X utf8 tools/build_unified.py
```

默认统一构建会更新正式 `index.html` 和 `.build/pc/current/` 中的报告。候选构建、调试及独立报告见[PC 开发指南](docs/development/pc.md)。发布流程见[交付与发布](docs/development/release.md)。

## 仓库里的文件怎么用

| 想做的事 | 看哪里 |
| --- | --- |
| 改功能或核对规则 | `pipeline/` 是数据生产与构建源码，`web/` 是前端与共享规则，`data_sources/` 提供游戏和 Mod 来源。具体文件见[功能对照表](docs/architecture/repository-layout.md#按功能找源码) |
| 打开手册或找本地结果 | 根 `index.html` 是纳入 Git 的正式 PC 单文件。独立报告在 `.build/pc/current/<环境>/outputs/`，H5 与微信分别在 `.build/mobile/<端>/current/`，检查结果按端归验证目录，工作区维护结果归 `.build/maintenance/` |
| 查依赖或构建输入 | `node_modules/` 是本机 npm 安装，`.build/` 还存放构建工作目录、本地依赖和验收需要的输入。用途与保留条件见[维护清单](docs/architecture/maintenance-inventory.md#版本管理与文件分类) |

完整文件地图见[目录职责](docs/architecture/repository-layout.md#目录职责)，从游戏来源到各端产物的流程见[系统架构](docs/architecture/README.md)。

## 开发与文档

- 新人从[文档导航](docs/README.md)进入，按任务阅读对应开发指南与领域合同。
- 修改前遵守 [AGENTS.md](AGENTS.md)；修改文档先遵守[文档维护规范](docs/standards/documentation.md)。
- 按[检查指南](docs/development/testing.md)选择检查；手机完整检查读取已生成的数据和双端产物。
- 想找下一项工作，看[尚未关闭的工作](docs/status.md#尚未关闭的工作)。想核对某次执行，看[验收与审查记录](docs/review/README.md)。
- 文档修改后运行 `py -3.12 -B -X utf8 tools/checks/check_docs.py`。
