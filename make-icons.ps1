Add-Type -AssemblyName System.Drawing

$assetDir = Join-Path $PSScriptRoot 'assets'
foreach ($size in @(192, 512)) {
    $bitmap = [System.Drawing.Bitmap]::new($size, $size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#1d2020'))

    $scale = $size / 512.0
    $linePen = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#596260'), [single](3 * $scale))
    $currentBrush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#eeeee9'))
    $targetBrush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#a9cbd2'))
    $font = [System.Drawing.Font]::new('Segoe UI Light', [single](210 * $scale), [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $format = [System.Drawing.StringFormat]::new()
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center

    $graphics.DrawLine($linePen, [single](64 * $scale), [single](256 * $scale), [single](448 * $scale), [single](256 * $scale))
    $graphics.DrawString('3', $font, $currentBrush, [System.Drawing.RectangleF]::new(0, [single](43 * $scale), $size, [single](205 * $scale)), $format)
    $graphics.DrawString('7', $font, $targetBrush, [System.Drawing.RectangleF]::new(0, [single](264 * $scale), $size, [single](205 * $scale)), $format)
    $graphics.FillEllipse($targetBrush, [single](248 * $scale), [single](248 * $scale), [single](16 * $scale), [single](16 * $scale))

    $bitmap.Save((Join-Path $assetDir "icon-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $format.Dispose()
    $font.Dispose()
    $targetBrush.Dispose()
    $currentBrush.Dispose()
    $linePen.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}
