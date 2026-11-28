param(
  [Parameter(Mandatory)] [string] $ForgeJar,
  [Parameter(Mandatory)] [string] $GsonJar,
  [Parameter(Mandatory)] [string] $OutputDirectory
)

$ErrorActionPreference = 'Stop'
$forge = (Resolve-Path -LiteralPath $ForgeJar).Path
$gson = (Resolve-Path -LiteralPath $GsonJar).Path
$classes = Join-Path ([System.IO.Path]::GetTempPath()) ('fzgtnh-smeltery-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $classes | Out-Null
try {
  $source = Join-Path $PSScriptRoot 'TinkersSmelteryExporter.java'
  javac --release 8 -encoding UTF-8 -cp "$forge;$gson" -d $classes $source
  if ($LASTEXITCODE -ne 0) { throw 'javac failed' }
  $output = (New-Item -ItemType Directory -Force -Path $OutputDirectory).FullName
  $artifact = Join-Path $output 'FZGTNH-Tinkers-Smeltery-Exporter-1.0.0.jar'
  jar cf $artifact -C $classes fzgtnh
  if ($LASTEXITCODE -ne 0) { throw 'jar failed' }
  Write-Output $artifact
}
finally {
  [System.IO.Directory]::Delete($classes, $true)
}
