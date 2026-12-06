#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ManifestPath,
    [Parameter(Mandatory = $true)]
    [string]$ExpectedBatch,
    [Parameter(Mandatory = $true)]
    [ValidateSet('Plan', 'Apply')]
    [string]$Mode
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if (
    $PSVersionTable.PSVersion.Major -ne 5 -or
    $PSVersionTable.PSVersion.Minor -ne 1 -or
    $PSVersionTable.PSEdition -ne 'Desktop'
) {
    throw 'Native Windows PowerShell5.1 required'
}

$taskRoot = [IO.Path]::GetFullPath((Split-Path $PSScriptRoot -Parent)).TrimEnd([char[]]'\/')
$taskPrefix = $taskRoot.TrimEnd('\') + '\'
$taskBuild = [IO.Path]::GetFullPath((Join-Path $taskRoot '.build')).TrimEnd([char[]]'\/')
$taskBuildPrefix = $taskBuild.TrimEnd('\') + '\'
$taskMaintenance = Join-Path $taskBuild 'maintenance'
$taskSourceRoot = Join-Path $taskRoot 'data_sources'
$taskOutputRoot = Join-Path $taskRoot 'outputs'
$taskManifestPath = [IO.Path]::GetFullPath($ManifestPath).TrimEnd([char[]]'\/')
$taskConsolePath = Join-Path $taskRoot 'CON'
$taskConsoleLiteralPath = if ($taskConsolePath.StartsWith('\\')) {
    '\\?\UNC\' + $taskConsolePath.Substring(2)
} else {
    '\\?\' + $taskConsolePath
}
$taskCleaningConsoleFile = $false

function Assert-OrdinaryPath([string]$Path) {
    $taskAncestor = $Path
    while ($taskAncestor -and $taskAncestor.Length -ge $taskRoot.Length) {
        if (Test-Path -LiteralPath $taskAncestor) {
            $taskItem = Get-Item -LiteralPath $taskAncestor -Force
            if ($taskItem.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw ('Reparse path: ' + $taskAncestor)
            }
        }
        if ($taskAncestor.Equals($taskRoot, [StringComparison]::OrdinalIgnoreCase)) {
            break
        }
        $taskAncestor = Split-Path $taskAncestor -Parent
    }
}

function Get-ConsoleFileAttributes {
    # 原生 PowerShell 的文件系统提供程序可能把同名普通文件当作设备名。
    try {
        return [IO.File]::GetAttributes($taskConsoleLiteralPath)
    } catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] {
        return $null
    }
}

function Get-ConsoleNamedFile {
    $taskAttributes = Get-ConsoleFileAttributes
    if ($null -eq $taskAttributes) {
        return $null
    }
    if ($taskAttributes -band [IO.FileAttributes]::ReparsePoint) {
        throw ('Reparse path: ' + $taskConsolePath)
    }
    if ($taskAttributes -band [IO.FileAttributes]::Directory) {
        throw ('Expected an exact obsolete file: ' + $taskConsolePath)
    }
    return [IO.FileInfo]::new($taskConsoleLiteralPath)
}

function Test-CleanupPath([string]$Path) {
    if (
        $taskCleaningConsoleFile -and
        $Path.Equals($taskConsolePath, [StringComparison]::OrdinalIgnoreCase)
    ) {
        return $null -ne (Get-ConsoleFileAttributes)
    }
    return Test-Path -LiteralPath $Path
}

function Resolve-ManifestPath($Relative, [bool]$CacheOnly) {
    if (
        $Relative -isnot [string] -or
        [string]::IsNullOrWhiteSpace($Relative) -or
        [IO.Path]::IsPathRooted($Relative) -or
        $Relative -match '[:*?]'
    ) {
        throw 'Expected an explicit workspace-relative path'
    }
    foreach ($taskPart in $Relative.Split([char[]]'\/')) {
        if (
            $taskPart -eq '..' -or
            $taskPart.EndsWith('.') -or
            $taskPart.EndsWith(' ') -or
            $taskPart.IndexOfAny([IO.Path]::GetInvalidFileNameChars()) -ge 0
        ) {
            throw 'Expected an explicit workspace-relative path'
        }
    }
    $taskPath = [IO.Path]::GetFullPath((Join-Path $taskRoot $Relative)).TrimEnd([char[]]'\/')
    if (-not $taskPath.StartsWith($taskPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw ('Outside workspace: ' + $taskPath)
    }
    if (
        $CacheOnly -and
        -not $taskPath.StartsWith($taskBuildPrefix, [StringComparison]::OrdinalIgnoreCase)
    ) {
        throw ('Outside build cache: ' + $taskPath)
    }
    Assert-OrdinaryPath $taskPath
    return $taskPath
}

function Test-PathOverlap([string]$First, [string]$Second) {
    return $First.Equals($Second, [StringComparison]::OrdinalIgnoreCase) -or
    $First.StartsWith($Second.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) -or
    $Second.StartsWith($First.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)
}

function Save-Manifest {
    $taskManifest |
        ConvertTo-Json -Depth 30 |
        Set-Content -LiteralPath $taskManifestPath -Encoding UTF8
}

if (-not $taskManifestPath.StartsWith($taskPrefix, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Manifest must be inside the workspace'
}
if (-not [IO.Path]::GetDirectoryName($taskManifestPath).Equals(
        $taskMaintenance,
        [StringComparison]::OrdinalIgnoreCase
    )) {
    throw 'Manifest must be a direct file in .build/maintenance'
}
$taskManifestPath = Resolve-ManifestPath ($taskManifestPath.Substring($taskPrefix.Length)) $false
if (-not (Test-Path -LiteralPath $taskManifestPath -PathType Leaf)) {
    throw ('Expected an ordinary manifest file: ' + $taskManifestPath)
}
$taskManifest = Get-Content -LiteralPath $taskManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json

if (
    (
        $taskManifest.schemaVersion -isnot [int] -and
        $taskManifest.schemaVersion -isnot [long]
    ) -or
    $taskManifest.schemaVersion -ne 3 -or
    $taskManifest.batch -isnot [string] -or
    [string]::IsNullOrWhiteSpace($taskManifest.batch) -or
    $taskManifest.batch -ne $ExpectedBatch -or
    $taskManifest.workspace -isnot [string] -or
    -not $taskManifest.workspace.Equals($taskRoot, [StringComparison]::OrdinalIgnoreCase)
) {
    throw 'Wrong manifest schema, batch or workspace'
}

foreach ($taskName in @(
        'cacheTargets',
        'obsoleteFiles',
        'emptySourceDirectories',
        'retainedInputs',
        'protectedPaths',
        'excludedTargets'
    )) {
    if ($taskManifest.$taskName -isnot [Array]) {
        throw ('Expected explicit path array: ' + $taskName)
    }
}

$taskCategories = @('cacheTargets', 'obsoleteFiles', 'emptySourceDirectories')
if ($taskManifest.PSObject.Properties['retiredOutputDirectories']) {
    if ($taskManifest.retiredOutputDirectories -isnot [Array]) {
        throw 'Expected explicit path array: retiredOutputDirectories'
    }
    $taskCategories += 'retiredOutputDirectories'
}

$taskKeep = @($taskManifest.retainedInputs | ForEach-Object {
        Resolve-ManifestPath $_ $true
    })
$taskProtected = @($taskManifest.protectedPaths | ForEach-Object {
        Resolve-ManifestPath $_ $false
    })
$taskExcluded = @($taskManifest.excludedTargets | ForEach-Object {
        Resolve-ManifestPath $_ $false
    })

foreach ($taskPath in $taskKeep) {
    if (-not (Test-Path -LiteralPath $taskPath -PathType Leaf)) {
        throw ('Missing retained input: ' + $taskPath)
    }
}
foreach ($taskPath in $taskProtected) {
    if (-not (Test-Path -LiteralPath $taskPath)) {
        throw ('Missing protected path: ' + $taskPath)
    }
}

$taskBuiltIn = @($taskManifestPath, [IO.Path]::GetFullPath($PSCommandPath).TrimEnd([char[]]'\/'))
foreach ($taskRelative in @(
        'index.html',
        '.build/pc/current/vanilla/outputs',
        '.build/pc/current/modded/outputs',
        '.git',
        '.codex',
        '.build/dependencies',
        '.build/maintenance'
    )) {
    $taskBuiltIn += Resolve-ManifestPath $taskRelative $false
}

$taskTargets = @()
$taskExistingTargets = @()
$taskFiles = @()
$taskDirectories = @()

foreach ($taskCategory in $taskCategories) {
    foreach ($taskRelative in $taskManifest.$taskCategory) {
        $taskTarget = Resolve-ManifestPath $taskRelative ($taskCategory -eq 'cacheTargets')
        $taskParent = [IO.Path]::GetDirectoryName($taskTarget)
        if (
            $taskCategory -eq 'obsoleteFiles' -and
            (
                $taskTarget.Equals($taskBuild, [StringComparison]::OrdinalIgnoreCase) -or
                $taskTarget.StartsWith($taskBuildPrefix, [StringComparison]::OrdinalIgnoreCase)
            )
        ) {
            throw ('Obsolete file cannot be a build cache path: ' + $taskTarget)
        }
        if (
            $taskCategory -eq 'emptySourceDirectories' -and
            -not $taskParent.Equals($taskSourceRoot, [StringComparison]::OrdinalIgnoreCase)
        ) {
            throw ('Expected a direct data_sources child directory: ' + $taskTarget)
        }
        if (
            $taskCategory -eq 'retiredOutputDirectories' -and
            -not $taskTarget.Equals($taskOutputRoot, [StringComparison]::OrdinalIgnoreCase)
        ) {
            throw ('Expected the retired outputs root directory: ' + $taskTarget)
        }
        foreach ($taskOther in $taskTargets) {
            if (Test-PathOverlap $taskTarget $taskOther.path) {
                throw ('Overlapping cleanup targets: ' + $taskTarget)
            }
        }
        foreach ($taskProtection in @($taskKeep) + @($taskProtected) + @($taskExcluded) + @($taskBuiltIn)) {
            if (Test-PathOverlap $taskTarget $taskProtection) {
                throw ('Protected cleanup target: ' + $taskTarget)
            }
        }

        $taskKind = 'missing'
        if (
            $taskCategory -eq 'obsoleteFiles' -and
            $taskTarget.Equals($taskConsolePath, [StringComparison]::OrdinalIgnoreCase)
        ) {
            $taskCleaningConsoleFile = $true
            $taskItem = Get-ConsoleNamedFile
            if ($null -ne $taskItem) {
                $taskKind = 'file'
                $taskExistingTargets += $taskTarget
                $taskFiles += [pscustomobject]@{
                    path = $taskTarget
                    bytes = [long]$taskItem.Length
                }
            }
        } elseif (Test-Path -LiteralPath $taskTarget) {
            $taskExistingTargets += $taskTarget
            $taskItem = Get-Item -LiteralPath $taskTarget -Force
            $taskKind = if ($taskItem -is [IO.DirectoryInfo]) {
                'directory'
            } else {
                'file'
            }
            if (
                $taskCategory -eq 'obsoleteFiles' -and
                $taskItem -isnot [IO.FileInfo]
            ) {
                throw ('Expected an exact obsolete file: ' + $taskTarget)
            }
            if (
                $taskCategory -eq 'emptySourceDirectories' -and
                $taskItem -isnot [IO.DirectoryInfo]
            ) {
                throw ('Expected an empty source directory: ' + $taskTarget)
            }
            if (
                $taskCategory -eq 'retiredOutputDirectories' -and
                $taskItem -isnot [IO.DirectoryInfo]
            ) {
                throw ('Expected a retired output directory: ' + $taskTarget)
            }

            $taskEntries = [Collections.Generic.Stack[IO.FileSystemInfo]]::new()
            $taskEntries.Push($taskItem)
            while ($taskEntries.Count -gt 0) {
                $taskEntry = $taskEntries.Pop()
                if (
                    ($taskEntry.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                    -not $taskEntry.FullName.StartsWith(
                        $taskPrefix,
                        [StringComparison]::OrdinalIgnoreCase
                    ) -or
                    (
                        $taskCategory -eq 'cacheTargets' -and
                        -not $taskEntry.FullName.StartsWith(
                            $taskBuildPrefix,
                            [StringComparison]::OrdinalIgnoreCase
                        )
                    )
                ) {
                    throw ('Unexpected cleanup descendant: ' + $taskEntry.FullName)
                }
                if ($taskEntry -is [IO.DirectoryInfo]) {
                    $taskDirectories += $taskEntry.FullName
                    foreach ($taskChild in @(Get-ChildItem -LiteralPath $taskEntry.FullName -Force)) {
                        $taskEntries.Push($taskChild)
                    }
                } else {
                    if ($taskCategory -eq 'emptySourceDirectories') {
                        throw ('Non-directory in empty source tree: ' + $taskEntry.FullName)
                    }
                    if ($taskCategory -eq 'retiredOutputDirectories') {
                        throw ('Non-directory in empty output tree: ' + $taskEntry.FullName)
                    }
                    $taskFiles += [pscustomobject]@{
                        path = $taskEntry.FullName
                        bytes = [long]$taskEntry.Length
                    }
                }
            }
        }

        $taskTargets += [pscustomobject]@{
            category = $taskCategory
            path = $taskTarget
            kind = $taskKind
        }
    }
}

$taskBytes = [long]0
foreach ($taskFile in $taskFiles) {
    $taskBytes += $taskFile.bytes
}

$taskStats = [pscustomobject]@{
    targets = $taskTargets.Count
    files = $taskFiles.Count
    bytes = $taskBytes
    targetEntries = @($taskTargets)
    retainedPaths = @($taskKeep)
    protectedPaths = @($taskProtected)
    builtInProtectedPaths = @($taskBuiltIn)
    excludedPaths = @($taskExcluded)
    directoryPaths = @($taskDirectories | Sort-Object)
    fileEntries = @($taskFiles | Sort-Object path)
}

if ($Mode -eq 'Plan') {
    $taskManifest | Add-Member -NotePropertyName planned -NotePropertyValue $taskStats -Force
    $taskManifest | Add-Member -NotePropertyName status -NotePropertyValue 'planned' -Force
    Save-Manifest
    $taskStats | Select-Object targets, files, bytes | ConvertTo-Json -Compress
    exit 0
}

if (
    $taskManifest.status -ne 'planned' -or
    (ConvertTo-Json -InputObject $taskManifest.planned -Depth 8 -Compress) -cne
    (ConvertTo-Json -InputObject $taskStats -Depth 8 -Compress)
) {
    throw 'Cleanup inputs changed or were not planned'
}

# 所有绝对目标、祖先、后代及受保护的输入均已通过前面的检查。
$taskErrors = @()
foreach ($taskTargetEntry in $taskTargets) {
    $taskTarget = $taskTargetEntry.path
    $taskAppliedPath = $taskTarget
    if (Test-CleanupPath $taskTarget) {
        try {
            if ($taskTargetEntry.category -eq 'cacheTargets') {
                Remove-Item -LiteralPath $taskTarget -Recurse -Force
            } elseif ($taskTargetEntry.category -in @('emptySourceDirectories', 'retiredOutputDirectories')) {
                $taskTargetPrefix = $taskTarget + '\'
                $taskTree = $taskStats.directoryPaths | Where-Object {
                    $_.Equals($taskTarget, [StringComparison]::OrdinalIgnoreCase) -or
                    $_.StartsWith($taskTargetPrefix, [StringComparison]::OrdinalIgnoreCase)
                } | Sort-Object Length -Descending
                foreach ($taskDirectory in $taskTree) {
                    $taskAppliedPath = $taskDirectory
                    Assert-OrdinaryPath $taskDirectory
                    [IO.Directory]::Delete($taskDirectory, $false)
                }
            } elseif (
                $taskCleaningConsoleFile -and
                $taskTarget.Equals($taskConsolePath, [StringComparison]::OrdinalIgnoreCase)
            ) {
                Assert-OrdinaryPath $taskTarget
                $taskItem = Get-ConsoleNamedFile
                if ($null -ne $taskItem) {
                    $taskItem.Delete()
                }
            } else {
                Remove-Item -LiteralPath $taskTarget -Force
            }
        } catch {
            $taskErrors += [pscustomobject]@{
                path = $taskAppliedPath
                phase = 'filesystem'
                error = $_.Exception.Message
            }
            break
        }
    }

}

$taskDeletedFiles = 0
$taskDeletedBytes = [long]0
foreach ($taskFile in $taskFiles) {
    if (-not (Test-CleanupPath $taskFile.path)) {
        $taskDeletedFiles++
        $taskDeletedBytes += $taskFile.bytes
    }
}

$taskRemaining = @($taskTargets | Where-Object {
        Test-CleanupPath $_.path
    }).Count
$taskMissing = @($taskKeep | Where-Object {
        -not (Test-Path -LiteralPath $_ -PathType Leaf)
    }).Count
$taskMissingProtected = @($taskProtected | Where-Object {
        -not (Test-Path -LiteralPath $_)
    }).Count
$taskPending = @($taskExcluded | Where-Object {
        Test-Path -LiteralPath $_
    }).Count

$taskResult = [pscustomobject]@{
    nativePowerShellVersion = $PSVersionTable.PSVersion.ToString()
    eligibleRemaining = $taskRemaining
    excludedRemaining = $taskPending
    remaining = ($taskRemaining + $taskPending)
    retained = $taskKeep.Count
    protected = $taskProtected.Count
    missingRetained = $taskMissing
    missingProtected = $taskMissingProtected
    deletedFiles = $taskDeletedFiles
    deletedBytes = $taskDeletedBytes
    errors = $taskErrors
}
$taskManifest | Add-Member -NotePropertyName execution -NotePropertyValue $taskResult -Force
$taskDeletedTargets = @($taskExistingTargets | Where-Object {
        -not (Test-CleanupPath $_)
    }).Count

$taskManifest | Add-Member -NotePropertyName actualDeleted -NotePropertyValue ([pscustomobject]@{
        targets = $taskDeletedTargets
        files = $taskDeletedFiles
        bytes = $taskDeletedBytes
    }) -Force
$taskManifest.status = if (
    $taskRemaining -or
    $taskMissing -or
    $taskMissingProtected -or
    $taskPending -or
    $taskErrors.Count
) {
    'partial'
} else {
    'complete'
}
$taskManifest.planned = $taskStats | Select-Object targets, files, bytes
Save-Manifest
$taskResult | ConvertTo-Json -Depth 5 -Compress
if ($taskRemaining -or $taskMissing -or $taskMissingProtected -or $taskErrors.Count) {
    exit 1
}
