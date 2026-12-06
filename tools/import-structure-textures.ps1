param(
    [Parameter(Mandatory)]
    [string]$GregTechJar
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -Raw -LiteralPath (Join-Path $root 'src/factory/machines/construction/structure-textures.json') | ConvertFrom-Json
$destination = Join-Path $root 'public/structure-blocks'
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $GregTechJar).Path)
try {
    $images = @{}
    foreach ($mapping in $manifest.sources.PSObject.Properties) {
        $path = 'assets/gregtech/textures/blocks/' + $mapping.Value
        $entry = $zip.GetEntry($path)
        if ($null -eq $entry) { throw "Missing texture in GT5U: $path" }
        $stream = $entry.Open()
        try {
            $source = [Drawing.Bitmap]::new($stream)
            try {
                if ($source.Height -lt $source.Width -or $source.Height % $source.Width -ne 0) {
                    throw "Unexpected texture dimensions: $path"
                }
                $frame = $source.Clone([Drawing.Rectangle]::new(0, 0, $source.Width, $source.Width), $source.PixelFormat)
                try {
                    $buffer = [IO.MemoryStream]::new()
                    try {
                        $frame.Save($buffer, [Drawing.Imaging.ImageFormat]::Png)
                        $images[$mapping.Name] = $buffer.ToArray()
                    } finally { $buffer.Dispose() }
                } finally { $frame.Dispose() }
            } finally { $source.Dispose() }
        } finally { $stream.Dispose() }
    }
    foreach ($name in $images.Keys) {
        [IO.File]::WriteAllBytes((Join-Path $destination "$name.png"), $images[$name])
    }
    Write-Output "Imported $($images.Count) structure textures."
} finally {
    $zip.Dispose()
}
