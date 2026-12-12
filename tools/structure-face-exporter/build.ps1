param(
    [Parameter(Mandatory)] [string]$PrismLibraries,
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '../../dist/fzgtnh-structure-export')
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
function Find-Library([string]$Directory, [string]$Pattern) {
    $file = Get-ChildItem -LiteralPath (Join-Path $PrismLibraries $Directory) -Recurse -File -Filter $Pattern |
        Where-Object Name -NotMatch 'natives|sources|javadoc' | Sort-Object FullName -Descending | Select-Object -First 1
    if (!$file) { throw "Missing Prism library $Directory" }
    $file.FullName
}
$dependencies = @(
    (Find-Library 'net/minecraftforge/forge' 'forge-1.7.10-*-universal.jar')
    (Find-Library 'com/google/code/gson/gson' 'gson-*.jar')
    (Find-Library 'org/lwjgl/lwjgl' 'lwjgl-*.jar')
    (Find-Library 'org/lwjgl/lwjgl-opengl' 'lwjgl-opengl-*.jar')
)
$work = Join-Path ([IO.Path]::GetTempPath()) ('fzgtnh-structure-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
try {
    python (Join-Path $root 'tools/sync-multiblock-faces.py') --requests (Join-Path $work 'requests.json')
    if ($LASTEXITCODE -ne 0) { throw 'Failed to prepare the structure IDs' }
    javac --release 8 -encoding UTF-8 -cp ($dependencies -join [IO.Path]::PathSeparator) -d $work (Join-Path $PSScriptRoot 'StructureFaceExporter.java')
    if ($LASTEXITCODE -ne 0) { throw 'Failed to compile the structure exporter' }
    $output = (New-Item -ItemType Directory -Force -Path $OutputDirectory).FullName
    $file = Join-Path $output 'FZGTNH-Structure-Face-Exporter-1.0.0.jar'
    jar cf $file -C $work fzgtnh -C $work requests.json
    if ($LASTEXITCODE -ne 0) { throw 'Failed to package the structure exporter' }
    Write-Output $file
}
finally {
    $resolved = [IO.Path]::GetFullPath($work)
    $temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
    if ($resolved.StartsWith($temp, [StringComparison]::OrdinalIgnoreCase) -and
        [IO.Path]::GetFileName($resolved) -match '^fzgtnh-structure-[a-f0-9]{32}$') {
        [IO.Directory]::Delete($resolved, $true)
    }
}
