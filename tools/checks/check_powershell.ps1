#requires -Version 5.1
[CmdletBinding()]
param(
    [switch]$Write,
    [Parameter(Mandatory, Position = 0, ValueFromRemainingArguments)]
    [string[]]$Path
)

$ErrorActionPreference = 'Stop'
$root = (Get-Item -LiteralPath $PSScriptRoot).Parent.Parent.FullName
$module = '.build/dependencies/powershell/PSScriptAnalyzer/1.24.0/PSScriptAnalyzer.psd1'
Import-Module (Join-Path $root $module)
$settings = Join-Path $PSScriptRoot 'PSScriptAnalyzerSettings.psd1'
$failed = $false

foreach ($file in $Path) {
    $item = Get-Item -LiteralPath $file
    if ($item.Extension -notin '.ps1', '.psm1', '.psd1') {
        throw "Expected PowerShell source: $file"
    }

    $bytes = [IO.File]::ReadAllBytes($item.FullName)
    $bom = $bytes.Length -ge 3 -and [BitConverter]::ToString($bytes, 0, 3) -eq 'EF-BB-BF'
    $encoding = [Text.UTF8Encoding]::new($bom, $true)
    $offset = $encoding.GetPreamble().Length
    $source = $encoding.GetString($bytes, $offset, $bytes.Length - $offset)
    if ($source.Contains([char]0)) {
        throw "Expected UTF-8 PowerShell source: $file"
    }
    if ([string]::IsNullOrWhiteSpace($source)) {
        continue
    }

    if ($Write -and $item.Name -eq 'cleanup_workspace.ps1') {
        Write-Warning "$file is check-only. Review any changes manually."
    } elseif ($Write) {
        $hasCrLf = $source.Contains("`r`n")
        $mixed = $hasCrLf -and $source -match '(?<!\r)\n'
        if ($mixed -or $source -match '\r(?!\n)') {
            throw "Cannot preserve mixed or CR-only line endings: $file"
        }
        $newline = "`n"
        if ($hasCrLf) {
            $newline = "`r`n"
        }

        $formatted = Invoke-Formatter -ScriptDefinition $source -Settings $settings
        $formatted = $formatted -replace '\r?\n', $newline
        if ($formatted -cne $source) {
            $errors = $null
            $null = [Management.Automation.Language.Parser]::ParseInput(
                $formatted, [ref]$null, [ref]$errors
            )
            if ($errors.Count) {
                throw "Cannot write invalid PowerShell: $file"
            }
            [IO.File]::WriteAllText($item.FullName, $formatted, $encoding)
            $source = $formatted
        }
    }

    foreach ($issue in Invoke-ScriptAnalyzer -ScriptDefinition $source -Settings $settings) {
        $failed = $true
        '{0}:{1}:{2} {3} {4}' -f (
            $file, $issue.Line, $issue.Column, $issue.RuleName, $issue.Message
        )
    }
}

exit [int]$failed
