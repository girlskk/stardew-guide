# 开发环境与数据准备

> 类型：操作指南；适用：PC、独立 H5、微信及来源采集；状态：现役。

先从仓库根执行本文命令；本机维护目录以根 [AGENTS.md](../../AGENTS.md) 为准。完成环境与来源准备后，按任务进入 [PC 开发](pc.md)、[手机开发](mobile.md)或[检查指南](testing.md)。Python 用于数据生产与预计算，Node 用于构建与检查，首期没有在线业务后端。

## 安装普通构建依赖

准备 Python 3.12、Windows Python 启动器 `py`、Node.js 26 LTS 及随附的 npm。Node.js 的可用版本范围由根 `package.json` 的 `engines.node` 声明。项目依赖版本见根 [requirements-build.txt](../../requirements-build.txt)、[package.json](../../package.json) 和唯一 [package-lock.json](../../package-lock.json)。

```powershell
py -3.12 -m pip install -r requirements-build.txt
npm ci
py -3.12 -B -X utf8 tools/checks/check_environment.py
```

PC 的共享 core 构建也需要根 npm 依赖中的 esbuild。不要在手机子目录另装一套依赖或锁文件。已有 `.build/dependencies/pylibs` 和 `.build/dependencies/html-qa` 按其真实消费者保留；它们的归属与替换条件见[维护清单](../architecture/maintenance-inventory.md)。预检不会替你安装依赖，也不表示产品已构建或通过浏览器验收。

仅导出手机资料时，公共来源和 Python 构建依赖准备完成后可直接使用 `py -3.12 -B -X utf8 tools/export_mobile.py`。这个 Python 入口使用手机的结构化执行清单。Node 用于 PC 交付与 H5／微信打包，以及通过 npm 启动命令。

### PowerShell 找不到 Node 或 npm

若找不到 `node` 或 `npm`，安装 Node.js 26 LTS 对应系统架构的 Windows 安装包，并确认 Node.js 的安装目录已加入 Windows 用户或系统 PATH。VS Code 终端从其进程环境查找 Node.js 和 npm。 [官方 Node.js 26.14.0 下载](https://nodejs.org/en/download/archive/v26.14.0)

安装或修改 PATH 后，已有终端仍可能使用旧环境。关闭全部 VS Code 窗口后重新打开；也可以在当前 PowerShell 中重新读取持久化 PATH，再检查命令：

```powershell
$machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$env:Path = $machinePath + ';' + $userPath
node --version
npm --version
```

`node --version` 应显示 `v26.x`。如果 PowerShell 的执行策略阻止 `npm.ps1` 启动，可在 Windows 命令提示符运行 `npm --version` 确认安装。

## VS Code 的 Python 导入解析

在 VS Code 中打开仓库根目录。Pylance 通过[工作区设置](../../.vscode/settings.json)从该根目录解析 `pipeline` 包，编辑器沿用所选的诊断级别。构建和导出命令运行时也从仓库根定位包，隔离的场景阶段从各自的执行根加载同批源码。

## 代码书写工具

从仓库根执行。沿用上面的 Node.js 和根 npm 安装，格式检查另用 Python 3.12 和 PowerShell 7 的 `pwsh`。安装分析器的命令需要提供 `Save-PSResource` 的 Microsoft.PowerShell.PSResourceGet 和可用的 PSGallery。

```powershell
py -3.12 -m pip install --target .build/dependencies/style-python -r requirements-style.txt
$modulePath = '.build/dependencies/powershell'
New-Item -ItemType Directory -Force $modulePath | Out-Null
$analyzer = @{ Name = 'PSScriptAnalyzer' }
$analyzer.Version = '1.24.0'
Save-PSResource @analyzer -Repository PSGallery -Path $modulePath -TrustRepository

$styleFiles = 'tools/checks/check_style.py', 'tools/checks/check_powershell.ps1'
$styleFiles += 'eslint.config.mjs'
npm run style:check -- @styleFiles
```

Ruff 版本见[维护依赖](../../requirements-style.txt)，分析器版本与[脚本入口](../../tools/checks/check_powershell.ps1)一致。工具从仓库本地依赖运行。编辑器启用 EditorConfig，并选择与仓库一致的格式化器。工具升级须同步版本、安装说明、配置和适用检查。全量和定点用法见[检查指南](testing.md#源码格式与可读性)。

根依赖通过 `@typescript/native` 安装 TypeScript 7.0.2 的 `tsc`，供手机工程的构建前和独立类型检查使用。ESLint 10.16.0 通过 `typescript-eslint` 8.72.1 解析源码，后者从 `typescript` 加载编译器 API。这个包名指向微软的 `@typescript/typescript6` 6.0.2，锁文件将其实际 API 版本固定为 TypeScript 6.0.3。两套工具都由根 `npm ci` 安装。版本与别名以[依赖声明](../../package.json)和[锁文件](../../package-lock.json)为准。

## 来源准备

Python 数据生产默认以仓库根目录为来源根。公共来源库放在其他位置时，将 `STARDEW_GUIDE_SOURCE` 设为包含 `data_sources/` 的父目录。数据生产从该来源根读取公共清单及声明的游戏和 Mod 资产、语义证据。手机导出还会在当前工作树核对声明的手机证据。手机导出和手机构建均从仓库根下的 `data_sources/icons/manifest.json` 读取清单内记录的图像。

PC 统一构建和手机数据导出的来源校验均要求来源根下存在 `.build/dependencies/pylibs/json5/__init__.py`。普通依赖预检可以从当前 Python 解释器找到 `json5`，因此仍需确认上述本地包目录已准备。默认来源根缺少该包时，在仓库根使用 `py -3.12 -m pip install --target .build/dependencies/pylibs -r requirements-build.txt` 安装锁定的构建依赖。使用外部来源根时，安装目标为该来源根下的对应目录。

源码克隆取得的是所检出版本实际跟踪的文件。其他电脑先按生产清单补齐未分发的公共资产及证据，缺失时依据构建报错补齐声明输入。现役工作树与版本管理的区别见[维护清单](../architecture/maintenance-inventory.md#版本管理与文件分类)。

普通构建和手机数据导出消费已采集来源，无须访问游戏安装。只有实际采集 XNB 等来源时才准备 [requirements-sources.txt](../../requirements-sources.txt) 及采集所需安装环境：

```powershell
py -3.12 -m pip install -r requirements-sources.txt
py -3.12 -B -X utf8 tools/checks/check_environment.py --sources
```

`--sources` 只核对采集依赖，不加载 CLR 或执行采集。采集输入、稳定来源身份和落点见[采集约定](../architecture/source-tools.md)。快照升级与源码结构调整分别接受，不把来源升级夹带在普通构建中。

## 浏览器检查准备

PC 验收使用 Windows Google Chrome；H5 的约定视口／触摸模拟与微信开发者工具检查分别记录。安装根 npm 依赖后可执行：

```powershell
py -3.12 -B -X utf8 tools/checks/check_environment.py --browser --legacy-dom
```

微信开发者工具和 AppID 的使用见[手机开发](mobile.md)。各端实际已验证范围见[项目状态](../status.md)。

## 依赖声明与可发现运行环境

| 配置 | CLI → 环境 → 自动发现优先级 | 缺失/错误行为 |
| --- | --- | --- |
| 模式 | --build/--sources/--browser/--legacy-dom 可组合；一个都不选时只 build | 各模式分别登记结果，不把未运行列成通过 |
| Python包位置 | --pylibs → STARDEW_GUIDE_PYLIBS → 发现模式优先.build/dependencies/pylibs，再当前解释器安装 | 明确配置时元数据与实际模块必须均在该目录，不从别处fallback；发现模式允许解释器安装但元数据与模块必须同一安装根。缺目录/包、错误版本、跨安装不符失败；生产代码尚未统一使用此变量，当前仍优先本地pylibs |
| Node | --node → STARDEW_GUIDE_NODE → PATH node | 显式/环境位置错误不回退；实际主版本必须 26 |
| Playwright | --playwright → STARDEW_GUIDE_PLAYWRIGHT → 项目 node_modules，再 Node 所在目录/上级 node_modules | 名称/版本错误、package.json 缺失、chromium API 不可用失败；不启动浏览器 |
| basichtml | --basichtml → STARDEW_GUIDE_BASICHTML → 同上 → 已登记 html-qa/basichtml.cjs | 明确 npm 配置错误不 fallback；登记缺失/版本不符或 API 不可用失败；已安装包与仍使用的旧单文件不一致也失败 |
| Chrome | --chrome → STARDEW_GUIDE_CHROME → PROGRAMFILES/PROGRAMFILES(X86)/LOCALAPPDATA 的 Google/Chrome/Application/chrome.exe | 只通过 Windows 文件元数据读取 Google Chrome 名称/版本，不执行 chrome.exe；不存在、非 Google Chrome 或无版本失败，不承诺其他浏览器 |

所有显式相对路径相对调用工作目录解析；被选中模式消费的CLI/环境空字符串或空白配置明确失败，不当成自动发现。这些参数/环境变量属于preflight配置，不自动重写现有构建的PATH/sys.path。build模式检查Python/json5/Node；sources检查Python与四个采集包，不加载CLR；browser检查Python/Node/Playwright/真实Chrome文件版本；legacy-dom检查Python/Node/basichtml。没有输出文件参数，STDOUT一条JSON，成功0、失败1；依赖失败后的下游为not-run且整体失败。


预检通过但构建找不到命令时，核对同一终端中的实际解释器与 Node 路径。错误日志应保留实际执行身份；不要把旧环境测量值写成本次实测。
