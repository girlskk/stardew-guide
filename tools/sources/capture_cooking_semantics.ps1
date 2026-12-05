param(
    [Parameter(Mandatory = $true)]
    [string]$GameRoot,
    [Parameter(Mandatory = $true)]
    [string]$Output
)

$ErrorActionPreference = 'Stop'
$resolvedGame = [IO.Path]::GetFullPath($GameRoot)
$resolvedOutput = [IO.Path]::GetFullPath($Output)
$workRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$stagingRoot = [IO.Path]::GetFullPath((Join-Path $workRoot '.build'))
if (-not $resolvedOutput.StartsWith(
        $stagingRoot + [IO.Path]::DirectorySeparatorChar,
        [StringComparison]::OrdinalIgnoreCase
    )) {
    throw 'Semantic collection output must be beneath .build'
}
if (Test-Path -LiteralPath $resolvedOutput) {
    throw 'Semantic collection does not overwrite existing files'
}
[Reflection.Assembly]::LoadFrom((Join-Path $resolvedGame 'smapi-internal/Mono.Cecil.dll')) | Out-Null

$requests = @(
    @{
        id = 'game'
        path = 'Stardew Valley.dll'
        methods = @(
            'TryCreateBuffsFromData',
            'GetFoodOrDrinkBuffs',
            'ModifyItemBuffs',
            'healthRecoveredOnConsumption',
            'staminaRecoveredOnConsumption',
            'doneEating',
            'ItemMatchesForCrafting',
            'clickCraftingRecipe',
            'MonsterMusk',
            'GetDyeColor',
            'GetColorFromTags'
        )
    },
    @{
        id = 'SpaceCore'
        path = 'Mods/SpaceCore/SpaceCore.dll'
        methods = @(
            'RedirectedCreateRecipe',
            'OnItemEaten',
            'OnAdded',
            'OnRemoved',
            'getHealthRegen',
            'getStaminaRegen'
        )
    },
    @{
        id = 'ExtraMachineConfig'
        path = 'Mods/ExtraMachineConfig/ExtraMachineConfig.dll'
        methods = @(
            'applyCraftingChanges',
            'getUsedIngredients',
            '<applyCraftingChanges>b__0'
        )
    },
    @{
        id = 'SnS'
        path = 'Mods/Sword & Sorcery/[SMAPI] Sword & Sorcery/SwordandSorcery.dll'
        methods = @('OnItemEaten')
    }
)

$records = @()
foreach ($request in $requests) {
    $path = Join-Path $resolvedGame $request.path
    if (-not (Test-Path -LiteralPath $path)) {
        if ($request.id -eq 'SnS') {
            $manifestPath = Join-Path $resolvedGame 'Mods/Sword & Sorcery/[SMAPI] Sword & Sorcery/manifest.json'
            $manifestText = Get-Content -LiteralPath $manifestPath -Raw
            $entryMatch = [regex]::Match($manifestText, '"EntryDll"\s*:\s*"([^"]+)"')
            if (-not $entryMatch.Success) {
                throw 'SnS manifest has no declared EntryDll'
            }
            $path = Join-Path (Split-Path -Parent $manifestPath) $entryMatch.Groups[1].Value
        } else {
            throw ('Missing semantic assembly: ' + $path)
        }
    }
    $assembly = [Mono.Cecil.AssemblyDefinition]::ReadAssembly($path)
    try {
        $methods = @()
        foreach ($type in $assembly.MainModule.GetTypes()) {
            foreach ($method in $type.Methods) {
                $include = $request.methods -contains $method.Name
                if (
                    $request.id -eq 'game' -and
                    $type.FullName -eq 'StardewValley.Buffs.BuffManager' -and
                    @(
                        'Apply',
                        'GetValues'
                    ) -contains $method.Name
                ) {
                    $include = $true
                }
                if (
                    $request.id -eq 'SpaceCore' -and
                    $type.FullName -eq 'SpaceCore.CustomCraftingRecipe' -and
                    $method.Name -eq '.cctor'
                ) {
                    $include = $true
                }
                if (
                    $request.id -eq 'game' -and
                    $type.FullName -eq 'StardewValley.Objects.ColoredObject' -and
                    $method.Name -eq 'drawInMenu'
                ) {
                    $include = $true
                }
                if (
                    $request.id -eq 'game' -and
                    $type.FullName -eq 'StardewValley.Object' -and
                    $method.Name -eq 'getPriceAfterMultipliers'
                ) {
                    $include = $true
                }
                if (
                    $request.id -eq 'game' -and
                    $type.FullName -eq 'StardewValley.Objects.Cask' -and
                    @(
                        'OutputCask',
                        'GetDaysForQuality',
                        'GetNextQuality',
                        'checkForMaturity',
                        'DayUpdate',
                        'IsValidCaskLocation'
                    ) -contains $method.Name
                ) {
                    $include = $true
                }
                if (
                    $request.id -eq 'ExtraMachineConfig' -and
                    @(
                        'GetExtraRequirementsImpl',
                        'GetFuelsForThisRecipe',
                        'getItemCountInListByTags'
                    ) -contains $method.Name
                ) {
                    $include = $true
                }
                if (
                    $request.id -eq 'ExtraMachineConfig' -and
                    $type.FullName -eq 'Selph.StardewMods.ExtraMachineConfig.MachineHarmonyPatcher' -and
                    $method.Name -eq '.cctor'
                ) {
                    $include = $true
                }
                if (
                    $request.id -eq 'game' -and
                    $type.FullName -eq 'StardewValley.ItemContextTagManager' -and
                    $method.Name -eq 'DoesTagQueryMatch'
                ) {
                    $include = $true
                }
                if (
                    $request.id -eq 'game' -and
                    @(
                        'CreateFlavoredWine',
                        'CreateFlavoredJuice',
                        'FLAVORED_ITEM'
                    ) -contains $method.Name
                ) {
                    $include = $true
                }
                if ($include -and
                    $method.HasBody) {
                    $methods += [ordered]@{
                        declaringType = $type.FullName
                        name = $method.Name
                        signature = $method.FullName
                        instructions = @($method.Body.Instructions | ForEach-Object {
                                $_.ToString()
                            })
                    }
                }
            }
        }
        $records += [ordered]@{
            id = $request.id
            assembly = $request.path
            assemblyVersion = $assembly.Name.Version.ToString()
            methods = $methods
        }
    } finally {
        $assembly.Dispose()
    }
}

$result = [ordered]@{
    schemaVersion = 1
    id = 'cooking.semantic-rules'
    capturedAt = [DateTimeOffset]::UtcNow.ToString('o')
    purpose = 'Independent cooking identity, recovery, timing, ordering, regeneration and flavor rule evidence'
    assemblies = $records
}

[IO.Directory]::CreateDirectory((Split-Path -Parent $resolvedOutput)) | Out-Null
[IO.File]::WriteAllText(
    $resolvedOutput,
    ($result | ConvertTo-Json -Depth 12),
    (New-Object Text.UTF8Encoding($false))
)
Write-Output ('Captured cooking semantic assemblies: ' + $records.Count)
