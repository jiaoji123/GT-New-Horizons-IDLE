param(
  [Parameter(Mandatory)] [string] $ForgeJar,
  [Parameter(Mandatory)] [string] $GsonJar,
  [Parameter(Mandatory)] [string] $LwjglJar,
  [Parameter(Mandatory)] [string] $OpenGlJar,
  [Parameter(Mandatory)] [string] $OutputDirectory
)

$ErrorActionPreference = 'Stop'
$forge = (Resolve-Path -LiteralPath $ForgeJar).Path
$gson = (Resolve-Path -LiteralPath $GsonJar).Path
$lwjgl = (Resolve-Path -LiteralPath $LwjglJar).Path
$opengl = (Resolve-Path -LiteralPath $OpenGlJar).Path
$classes = Join-Path ([System.IO.Path]::GetTempPath()) ('fzgtnh-vending-icons-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $classes | Out-Null
try {
  $source = Join-Path $PSScriptRoot 'VendingIconExporter.java'
  javac --release 8 -encoding UTF-8 -cp "$forge;$gson;$lwjgl;$opengl" -d $classes $source
  if ($LASTEXITCODE -ne 0) { throw 'javac failed' }
  $output = (New-Item -ItemType Directory -Force -Path $OutputDirectory).FullName
  $artifact = Join-Path $output 'FZGTNH-Vending-Icon-Exporter-1.0.0.jar'
  jar cf $artifact -C $classes fzgtnh -C $PSScriptRoot requests.json
  if ($LASTEXITCODE -ne 0) { throw 'jar failed' }
  Write-Output $artifact
}
finally {
  [System.IO.Directory]::Delete($classes, $true)
}
