# Extracts a static mark from public/logo.gif and builds the brand asset set.
#
# The GIF is 800x450 with the tube centred and a teal drop above it. The mark is
# the tube plus the drop, cropped square, with alpha derived from luminance so
# antialiased edges survive. Colours come from the Laboratory theme tokens.
param(
  [string]$Source = "public\logo.gif",
  [string]$OutDir = "public\brand"
)

Add-Type -AssemblyName System.Drawing

$ink   = [System.Drawing.Color]::FromArgb(255, 11, 24, 28)    # oklch(20% 0.02 220)
$paper = [System.Drawing.Color]::FromArgb(255, 239, 245, 245) # oklch(96.5% 0.006 200)

$src = (Resolve-Path $Source).Path
$img = New-Object System.Drawing.Bitmap $src
$w = $img.Width
$h = $img.Height

# 1. Ink bounding box across the whole frame (tube + drop).
$minX = $w; $minY = $h; $maxX = -1; $maxY = -1
for ($y = 0; $y -lt $h; $y++) {
  for ($x = 0; $x -lt $w; $x++) {
    $p = $img.GetPixel($x, $y)
    $lum = $p.R * 0.299 + $p.G * 0.587 + $p.B * 0.114
    if ($lum -lt 200) {
      if ($x -lt $minX) { $minX = $x }
      if ($x -gt $maxX) { $maxX = $x }
      if ($y -lt $minY) { $minY = $y }
      if ($y -gt $maxY) { $maxY = $y }
    }
  }
}
if ($maxX -lt 0) { throw "No ink found in $Source" }

# 2. Square crop centred on the ink, with 12% breathing room.
$inkW = $maxX - $minX + 1
$inkH = $maxY - $minY + 1
$side = [int]([Math]::Max($inkW, $inkH) * 1.12)
$cx = [int](($minX + $maxX) / 2)
$cy = [int](($minY + $maxY) / 2)
$cropX = $cx - [int]($side / 2)
$cropY = $cy - [int]($side / 2)

$master = 1024

function New-Mark([System.Drawing.Color]$tint) {
  $bmp = New-Object System.Drawing.Bitmap $master, $master, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y = 0; $y -lt $master; $y++) {
    $sy = $cropY + [int]($y * $side / $master)
    for ($x = 0; $x -lt $master; $x++) {
      $sx = $cropX + [int]($x * $side / $master)
      if ($sx -lt 0 -or $sy -lt 0 -or $sx -ge $w -or $sy -ge $h) { continue }
      $p = $img.GetPixel($sx, $sy)
      $lum = $p.R * 0.299 + $p.G * 0.587 + $p.B * 0.114
      $alpha = [int][Math]::Round(255 - $lum)
      if ($alpha -le 3) { continue }
      if ($alpha -gt 255) { $alpha = 255 }
      $bmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($alpha, $tint.R, $tint.G, $tint.B))
    }
  }
  return $bmp
}

function Save-Resized($bitmap, [int]$size, [string]$path) {
  $scaled = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($scaled)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.DrawImage($bitmap, 0, 0, $size, $size)
  $g.Dispose()
  $scaled.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $scaled.Dispose()
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$inkMark = New-Mark $ink
Save-Resized $inkMark 512 (Join-Path $OutDir "tracewell-mark.png")
Save-Resized $inkMark 64  (Join-Path $OutDir "tracewell-mark-64.png")
Save-Resized $inkMark 32  (Join-Path $OutDir "tracewell-mark-32.png")
Save-Resized $inkMark 180 "src\app\apple-icon.png"
Save-Resized $inkMark 64  "src\app\icon.png"
$inkMark.Dispose()

$paperMark = New-Mark $paper
Save-Resized $paperMark 512 (Join-Path $OutDir "tracewell-mark-inverse.png")
$paperMark.Dispose()

$img.Dispose()

Write-Output "Brand assets written to $OutDir and src\app"
Get-ChildItem $OutDir -Filter "tracewell-mark*" | Select-Object Name, Length
