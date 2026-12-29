$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$iconDirectory = Join-Path $PSScriptRoot 'res\drawable-xxxhdpi'
New-Item -ItemType Directory -Path $iconDirectory -Force | Out-Null

# A packaged alpha-only resource works with both ordinary status icons and chips.
# Draw at 4x the 24dp icon size, with consistent cap height and transparent padding.
foreach ($digit in 0..9) {
    $bitmap = New-Object Drawing.Bitmap 96,96
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $path = New-Object Drawing.Drawing2D.GraphicsPath
    $matrix = New-Object Drawing.Drawing2D.Matrix
    try {
        $graphics.Clear([Drawing.Color]::Transparent)
        $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $path.AddString([string]$digit, [Drawing.FontFamily]::GenericSansSerif,
            [int][Drawing.FontStyle]::Bold, 100, [Drawing.PointF]::Empty, [Drawing.StringFormat]::GenericTypographic)
        $bounds = $path.GetBounds()
        $scale = 76 / $bounds.Height
        $matrix.Translate(-$bounds.X, -$bounds.Y)
        $path.Transform($matrix)
        $matrix.Reset()
        $matrix.Scale($scale, $scale)
        $path.Transform($matrix)
        $matrix.Reset()
        $matrix.Translate((96 - $bounds.Width * $scale) / 2, 10)
        $path.Transform($matrix)
        $graphics.FillPath([Drawing.Brushes]::White, $path)
        $bitmap.Save((Join-Path $iconDirectory "ic_target_$digit.png"), [Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $matrix.Dispose()
        $path.Dispose()
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}
