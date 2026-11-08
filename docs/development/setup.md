# 开发环境与数据准备

> 类型：操作指南；适用：PC、独立 H5、微信及来源采集；状态：现役。

先从仓库根执行本文命令；本机维护目录以根 [AGENTS.md](../../AGENTS.md) 为准。完成环境与来源准备后，按任务进入 [PC 开发](pc.md)、[手机开发](mobile.md)或[检查指南](testing.md)。Python 用于数据生产与预计算，Node 用于构建与检查，首期没有在线业务后端。

## 安装普通构建依赖

准备 Python 3.12、Windows Python 启动器 `py`、Node.js 24 及 npm。精确依赖版本只以根 [requirements-build.txt](../../requirements-build.txt)、[package.json](../../package.json) 和唯一 [package-lock.json](../../package-lock.json) 为准。

```powershell
py -3.12 -m pip install -r requirements-build.txt
npm.cmd ci
py -3.12 -B -X utf8 tools/checks/check_environment.py
```

PC 的共享 core 构建也需要根 npm 依赖中的 esbuild。不要在手机子目录另装一套依赖或锁文件。已有 `.build/dependencies/pylibs` 和 `.build/dependencies/html-qa` 按其真实消费者保留；它们的归属与替换条件见[维护清单](../architecture/maintenance-inventory.md)。预检不会替你安装依赖，也不表示产品已构建或通过浏览器验收。

### PowerShell 找不到 Node 或 npm

若出现“无法将 npm 识别为 cmdlet”或 `CommandNotFoundException`，先安装[官方 Node.js 24 Windows 发行包](https://nodejs.org/en/download/archive/v24)，并确保包含 `node.exe` 和 `npm.cmd` 的安装目录已加入 Windows 用户或系统 PATH。应用内置的 Node 不代表 VS Code 或其他终端也能找到 Node/npm。

安装或修改 PATH 后，已有终端仍可能使用旧环境。关闭全部 VS Code 窗口后重新打开；也可以在当前 PowerShell 中重新读取持久化 PATH，再检查命令：

```powershell
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
node --version
npm.cmd --version
```

Node 应为项目要求的 24 主版本。Windows PowerShell 中使用 `npm.cmd ci`；其他 `npm run ...` 命令也可写成 `npm.cmd run ...`。若裸 `npm` 命中了 `npm.ps1` 并提示禁止运行脚本，直接使用 `npm.cmd`，无需修改执行策略。

## 来源准备

构建从 `data_sources/` 的现役清单读取游戏与 Mod 来源。Git 中仅纳管明确的项目清单、语义说明和图标证据；原始快照、游戏证据实体及本地依赖可能不随源码分发。其他电脑必须先具备生产清单声明的完整来源；缺失时停止并依据错误补齐来源，不从旧 HTML 或历史构建补事实。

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
| Node | --node → STARDEW_GUIDE_NODE → PATH node | 显式/环境位置错误不回退；实际主版本必须 24 |
| Playwright | --playwright → STARDEW_GUIDE_PLAYWRIGHT → 项目 node_modules，再 Node 所在目录/上级 node_modules | 名称/版本错误、package.json 缺失、chromium API 不可用失败；不启动浏览器 |
| basichtml | --basichtml → STARDEW_GUIDE_BASICHTML → 同上 → 已登记 html-qa/basichtml.cjs | 明确 npm 配置错误不 fallback；登记缺失/版本不符或 API 不可用失败；已安装包与仍使用的旧单文件不一致也失败 |
| Chrome | --chrome → STARDEW_GUIDE_CHROME → PROGRAMFILES/PROGRAMFILES(X86)/LOCALAPPDATA 的 Google/Chrome/Application/chrome.exe | 只通过 Windows 文件元数据读取 Google Chrome 名称/版本，不执行 chrome.exe；不存在、非 Google Chrome 或无版本失败，不承诺其他浏览器 |

所有显式相对路径相对调用工作目录解析；被选中模式消费的CLI/环境空字符串或空白配置明确失败，不当成自动发现。这些参数/环境变量属于preflight配置，不自动重写现有构建的PATH/sys.path。build模式检查Python/json5/Node；sources检查Python与四个采集包，不加载CLR；browser检查Python/Node/Playwright/真实Chrome文件版本；legacy-dom检查Python/Node/basichtml。没有输出文件参数，STDOUT一条JSON，成功0、失败1；依赖失败后的下游为not-run且整体失败。


预检通过但构建找不到命令时，核对同一终端中的实际解释器与 Node 路径。错误日志应保留实际执行身份；不要把旧环境测量值写成本次实测。
