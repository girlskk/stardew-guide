# 清理执行与失败定位

> 类型：操作合同；适用：维护工作区内缓存、已退役检查结果、明确废弃文件和空来源目录；状态：现役。

本页维护唯一删除入口、范围保护和失败处理规则。当前接受输入与保护用途见[项目状态](../status.md)及[维护清单](maintenance-inventory.md)；每次实际结果归该批 review 与当前清理回执，不在本文追加批次统计。历史实现原因与原预算按[原架构计划](../plans/architecture-remediation-2026-10-12.md)追溯。

删除前先确认用途已结束、真实消费者已退出，且有效规则／未完成项已归位。不得按日期、扩展名、Git 未跟踪状态或被旧文引用判断去留；不新增恢复点、备份包或文件哈希准备。

## 单一维护入口

现役实现为[cleanup_workspace.ps1](../../tools/cleanup_workspace.ps1)。旧cleanup_build_cache.ps1与逐批manual删除实现已退出，无别名、旧schema读取或独立删除循环。后续禁止内联Remove-Item循环、跨Shell删除、逐批重写guard／统计或自删除脚本。人工交接也只给同一工具、同一精确清单的正常命令。

清单位于工作区 `.build/maintenance/`，按照用途写入直属普通文件。工具接受 schemaVersion 整数 3、workspace 绝对根、非空 batch 和下列显式路径数组。`retiredOutputDirectories` 仅在退出空的旧根目录时填写。

- cacheTargets：仅根 .build 后代的明确文件或目录；workspace根和.build本身均拒绝。
- obsoleteFiles：工作区内、缓存之外、已确认无消费者的精确普通文件；不接受目录、通配、ADS或递归。
- retiredOutputDirectories：只接受已退役且整棵子树为空的根 `outputs/`。树内发现文件或重解析点时拒绝清理。确认可退出的旧文件先按照 `obsoleteFiles` 完成独立批次，再对空目录树执行 Plan／Apply。
- emptySourceDirectories：`data_sources/` 下明确退役的一级目录。整个子树只能包含普通目录，任何文件（包括隐藏文件）或重解析点都会拒绝整批。
- retainedInputs：.build内当前真实比较输入，必须存在且为普通文件，独立计数。
- protectedPaths：现役来源、数据、依赖、说明、功能／性能输入等明确保护文件或目录，必须存在。
- excludedTargets：已拒绝或仍待处理目标；不自动重新授权或删除。

清单路径统一按字面路径读取；`[CP]`、`[FTM]` 等名称中的方括号是合法普通字符，不作通配展开，`*`、`?` 和 ADS 冒号仍拒绝。

工作区根目录确有一个名为 `CON` 的普通文件时，可在 `obsoleteFiles` 精确登记。原生 PowerShell 5.1 文件提供程序可能将同名路径报为缺失，工具在核对规范化路径、祖先和保护范围后，按扩展文件系统路径读取该目标的属性及长度并执行非递归删除。Plan、计数和回执仍使用规范化的工作区绝对路径。此入口处理磁盘上的普通文件，目录及重解析点均拒绝。

工具和清单自身、正式 `index.html`、`.build/pc/current/` 中两场景的 `outputs/` 正式报告目录、`.git`、`.codex`、`.build/dependencies` 和 `.build/maintenance` 始终内置保护。绝对路径统一去除尾分隔符，再按 Windows 目录分隔边界和大小写比较。所有删除目标一起检查重复和父子重叠，并与全部 retained、protected、excluded 及内置保护集合核对冲突。保护项之间可以重叠。目标、已有祖先和逐层子树的 reparse 均先检查再下行。全部目标完成预检后才允许第一项删除。

Plan 只枚举并保存类别、路径、文件或目录类型、目录集合、文件路径与长度及全部保护集合。Apply 重新预检并精确比较，变化或缺少 Plan 会拒绝。对空来源子树和空的旧根 `outputs/`，从子目录到根逐个执行非递归删除。执行前复核普通路径，运行时有新文件或子目录进入目标时，非递归删除失败。所有类别遇到首个文件系统错误即停止。按实际存在性登记真正删除的目标、文件、字节，以及 eligible、excluded、retained、protected 缺失。退出后保留精简计数。

正常执行固定为同一原生入口，清单必须先可审阅；以下命令从项目根运行。审阅后从同一清单读取一次实际batch，Plan与Apply复用该值，不硬编码历史批次，也不在Apply前改取另一个清单的batch：

~~~powershell
$cleanupManifest = '.build/maintenance/cleanup-disposition.json'
$cleanupBatch = (
    Get-Content -LiteralPath $cleanupManifest -Raw -Encoding UTF8 | ConvertFrom-Json
).batch
$systemRoot = $env:SystemRoot
if (
    [string]::IsNullOrWhiteSpace($systemRoot) -or
    [IO.Path]::GetPathRoot($systemRoot).Length -lt 3
) {
    throw 'SystemRoot must be an absolute Windows directory'
}
$nativePowerShell = Join-Path $systemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
$cleanupArguments = @(
    '-NoProfile'
    '-ExecutionPolicy', 'Bypass'
    '-File', 'tools/cleanup_workspace.ps1'
    '-ManifestPath', $cleanupManifest
    '-ExpectedBatch', $cleanupBatch
)
& $nativePowerShell @cleanupArguments -Mode Plan

# 完成下述独立预检并停止目标写入后，保持同一清单与batch再执行。
& $nativePowerShell @cleanupArguments -Mode Apply
~~~

Plan后核对全部绝对目标与保护集合，停止构建和其他目标写入，再Apply；完成后独立核对精确目标、清单声明的当前保留输入、正式 index、同批完整场景资料包及正式报告。长度快照没有文件锁或内容哈希，同路径同长度变化不属它的内容身份保证；无法保持静止就停止，不能把快照当备份。

首次目标权限或启动前策略拒绝后停止对应删除，不换Shell、工具、编码、包装、入口或策略重试。用户后续明确重新授权这些精确目标时，可按原边界正常执行一次；新拒绝仍停止。启动前拒绝由调用方记录phase=launch-rejected，脚本无法捕获尚未启动的自身错误；脚本加载／guard／统计／filesystem各按实际层记录，具体原因未返回就写未知。

## 失败层与停止规则

以下错误属于不同层次，不能统称为“文件没有删除权限”：

| 层次 | 实际证据 | 判断与处理 |
| --- | --- | --- |
| PowerShell脚本加载 | 用户直接运行ps1时PSSecurityException／“禁止运行脚本” | 正文尚未正常执行，记录脚本加载层，不写成 NTFS 删除错误。正常入口已固定原生宿主与单进程 Bypass；出现首次拒绝后仍须遵守停止规则，不修改系统策略或换入口重试。 |
| 内部范围guard | 已加载脚本主动抛“清理目标不在明确范围内” | 属于脚本范围实现／清单问题。旧正文已退出，不能补写具体正则或分隔符为已知根因。现役工具按绝对路径和分隔边界统一检验。 |
| 内部统计实现 | StrictMode报告找不到Sum成员 | 统计代码对返回对象的成员作了不成立假设；精确触发集合未保留，不声称只有空集合会失败。现役代码显式数组及long累加，空／单／多均有实际测试。 |
| 执行工具启动前策略 | CreateProcess前返回blocked by policy | 删除进程没有启动，不是PowerShell／NTFS返回的删除错误；未提供内部规则或具体原因。停止并记录，不换入口试探。 |
| 文件系统执行 | 现役隔离测试真实锁住文件，Remove-Item抛错 | 记录已删除和仍存目标，首错停止，后续目标不得触及，不声称回滚。 |


命令和自动清理调用从绝对 `SystemRoot` 定位 `System32/WindowsPowerShell/v1.0/powershell.exe`。`SystemRoot` 缺失或为相对路径时，在启动脚本前结束。命令中的 Bypass 仅作用于新进程脚本加载，不授予文件权限，不改变系统策略／ACL或执行工具的启动前决定。首次权限或启动前拒绝必须停止，不能为探明审批规则反复试删；具体原因没有返回时保持未知。

普通工具始终拒绝 reparse。检查夹具遗留联接只由该测试自身的资源生命周期处理：先核对自身脚本副本、明确清单、精确 case 命名和同 case 目标，登记释放后创建，保留真实目标及哨兵；不能扩展为第二套通用删除入口。普通文件和目录仍全部交给唯一 schema3 工具。

## 独立复核与结果

Plan 前明确清单及所有普通类型／祖先路径；Plan 后由独立读者核对完整目标、目录、逐文件长度和保留／保护／排除集合。需要证明前后内容保持时，独立读者在同一进程内保留真实 before 内容或比较所需状态，Apply 后完成对应复核；无法冻结相关输入就停止，不把不存在的快照或已经退出的执行副本当作证据。

清理后实查精确目标是否退出、保留输入与保护路径是否存在，独立核对正式 index、同批完整场景资料包及报告。对并行写入、提前退出或未完成字节比较分别记录限制，不能把限定范围读回扩大为全仓内容保持。失败报告实际已删除和仍存范围，不声称回滚。

工作区维护只覆盖 `.build/maintenance/` 下的 `cleanup-disposition.json`、`cleanup-independent-review.json` 和 `cleanup-verification.json`。保留精简计数、失败层、限制和未完成范围。原始操作流水、临时 reader 和无消费者图片在用途结束后按同一工具退出。

手机 H5 和微信正式构建替换各端 `current/` 后，使用同一原生工具清除刚移出的上一份产物。构建脚本用 `.build/maintenance/` 的直属临时清单登记当前正式目录和唯一待清理目录，复核 Plan 中的绝对路径和新构建身份后执行 Apply，再检查正式产物及待清理目录。各端替换回执写在各自的 `validation/`。失败时停止该次清理并报告具体路径。用于调试的微信临时项目在实际用途结束后单独退出。

PC 固定保留一份 `.build/pc/current/`，待读回已交付产物后，按精确清单清理本轮成功切换时退出的上一份正式工作产物。完整构建通过内置结构及语法校验和交付读回后，清理当轮无需后续读取的渲染 JSON 与独占语法检查目录。只装配时清理本轮语法检查目录。若正式 `index.html` 内容发生变化，同时清理上一版的实体覆盖回执。每次均通过原生 Plan 核对目标、文件长度和保留项，再执行 Apply 并复核。构建执行回执分别记录交付和清理，清理失败停止本轮命令并报告具体阶段。

托管临时验收只清理本轮在 `.build/pc/tmp/` 下创建的批次目录，须等所有选定检查与文档审计通过。选做逐实体覆盖核验时，完整台账也随批次清理，精简覆盖回执归入对应正式工作目录的 `validation/`。失败的批次保留原始诊断，最新临时验收结果写在 `.build/pc/validation/pc-temporary-acceptance.json`。手工诊断候选在用途结束后仍使用本页的精确清理入口。正式构建和临时验收的回执独立于手工维护清理批次。

正式资产和证据导入支持[明确消费已用完的暂存输入](source-tools.md#暂存与公共数据融合)。通过正式写入和读回后，原生 Plan／Apply 只处理本次读取的普通文件；开始清理和执行 Apply 前都核对实际读取的原字节，稳定公共资料列入保护范围。清理阶段独立记录结果，暂存目录及其他资料按原用途保留。

## 防复发验收

[原生契约测试](../../tests/integration/test_cleanup_execution.py)在隔离工作区只操作自建夹具，覆盖原生解析／宿主拒绝、空单多统计、空来源子树、隐藏文件、真实同名 `CON` 文件、尾分隔符、目标和保护冲突、Plan 后变化、真实联接与锁文件首错停止。夹具测试不授权实际用户目标删除，也不授权拒绝后的重试。

修改工具或其契约时执行受影响检查；文档整理不重复未改变工具的历史验收。固定入口消除已确认的项目内分叉，不承诺外部审批永不拒绝。历史通过数字留在所属执行记录，不能据此跳过本次真实目标的 Plan 与独立复核。
