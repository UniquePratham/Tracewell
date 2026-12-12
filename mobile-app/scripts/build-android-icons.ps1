# Builds the Android launcher icon set from assets/logo.gif.
#
# The GIF is an 800x450 canvas with the artwork (graduated test tube + teal drop)
# in the middle on a white background. The mark is cropped square around the ink,
# alpha is derived from luminance so antialiased edges survive, and the result is
# tinted with the Laboratory ink colour.
#
# Adaptive icons are 108dp canvases whose visible area is the central 72dp, so the
# artwork is scaled into a 66dp safe zone to survive every launcher mask.
param(
  [string]$Source = "assets\logo.gif",
  [string]$ResDir = "android\app\src\main\res"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$ink = [System.Drawing.Color]::FromArgb(255, 11, 24, 28)      # oklch(20% 0.02 220)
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

# 1b. Darkest ink luminance, so the strokes can be normalised to full opacity.
# The GIF draws mid-grey lines on white; using `255 - lum` directly leaves them
# at ~50% alpha, which tints to a washed-out grey instead of the ink colour.
$darkest = 255
for ($y = $minY; $y -le $maxY; $y++) {
  for ($x = $minX; $x -le $maxX; $x++) {
    $p = $img.GetPixel($x, $y)
    $lum = $p.R * 0.299 + $p.G * 0.587 + $p.B * 0.114
    if ($lum -lt $darkest) { $darkest = $lum }
  }
}
if ($darkest -gt 200) { $darkest = 200 }
$inkRange = 255 - $darkest

# 2. Square crop centred on the ink, with 8% breathing room.
$inkW = $maxX - $minX + 1
$inkH = $maxY - $minY + 1
$side = [int]([Math]::Max($inkW, $inkH) * 1.08)
$cx = [int](($minX + $maxX) / 2)
$cy = [int](($minY + $maxY) / 2)
$cropX = $cx - [int]($side / 2)
$cropY = $cy - [int]($side / 2)

# 3. Master mark: 1024x1024 RGBA, ink tinted, alpha from luminance.
$master = 1024
$mark = New-Object System.Drawing.Bitmap $master, $master, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
for ($y = 0; $y -lt $master; $y++) {
  $sy = $cropY + [int]($y * $side / $master)
  for ($x = 0; $x -lt $master; $x++) {
    $sx = $cropX + [int]($x * $side / $master)
    if ($sx -lt 0 -or $sy -lt 0 -or $sx -ge $w -or $sy -ge $h) { continue }
    $p = $img.GetPixel($sx, $sy)
    $lum = $p.R * 0.299 + $p.G * 0.587 + $p.B * 0.114
    # Normalise against the darkest ink, then apply a gain. The GIF's strokes are
    # thin and antialiased, so a straight luminance-to-alpha mapping leaves them
    # at partial opacity and the icon reads as washed-out grey at launcher size.
    $alpha = [int][Math]::Round((255 - $lum) * 255 / $inkRange * 2.2)
    if ($alpha -le 3) { continue }
    if ($alpha -gt 255) { $alpha = 255 }
    $mark.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($alpha, $ink.R, $ink.G, $ink.B))
  }
}

function New-Canvas([int]$size, [System.Drawing.Color]$fill) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear($fill)
  $g.Dispose()
  return $bmp
}

function Draw-Mark($canvas, [int]$contentSize, [System.Drawing.Color]$tint) {
  $g = [System.Drawing.Graphics]::FromImage($canvas)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

  # Recolour the master to the requested tint, keeping its alpha.
  $tinted = New-Object System.Drawing.Bitmap $master, $master, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y = 0; $y -lt $master; $y++) {
    for ($x = 0; $x -lt $master; $x++) {
      $p = $mark.GetPixel($x, $y)
      if ($p.A -eq 0) { continue }
      $tinted.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($p.A, $tint.R, $tint.G, $tint.B))
    }
  }

  $off = [int](($canvas.Width - $contentSize) / 2)
  $g.DrawImage($tinted, $off, $off, $contentSize, $contentSize)
  $g.Dispose()
  $tinted.Dispose()
}

function Save-Png($bitmap, [string]$path) {
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

# Adaptive icons: 108dp canvas, artwork inside a 66dp safe zone.
$densities = [ordered]@{
  "mdpi"    = 1.0
  "hdpi"    = 1.5
  "xhdpi"   = 2.0
  "xxhdpi"  = 3.0
  "xxxhdpi" = 4.0
}

foreach ($name in $densities.Keys) {
  $scale = $densities[$name]
  $dir = Join-Path $ResDir "mipmap-$name"
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }

  # Remove the Expo default artwork so only one icon source remains. Both the
  # .webp files Expo ships and any earlier .png set are cleared, otherwise aapt2
  # fails with "Duplicate resources" for the same resource name.
  Get-ChildItem $dir -Filter "ic_launcher*" -File | Remove-Item -Force

  $canvasSize = [int](108 * $scale)
  $safeSize = [int](66 * $scale)
  $legacySize = [int](48 * $scale)

  # Adaptive foreground: transparent, mark in the safe zone.
  $fg = New-Canvas $canvasSize ([System.Drawing.Color]::Transparent)
  Draw-Mark $fg $safeSize $ink
  Save-Png $fg (Join-Path $dir "ic_launcher_foreground.png")
  $fg.Dispose()

  # Adaptive background: solid paper.
  $bg = New-Canvas $canvasSize $paper
  Save-Png $bg (Join-Path $dir "ic_launcher_background.png")
  $bg.Dispose()

  # Monochrome: the launcher tints this, so it only needs alpha.
  $mono = New-Canvas $canvasSize ([System.Drawing.Color]::Transparent)
  Draw-Mark $mono $safeSize ([System.Drawing.Color]::Black)
  Save-Png $mono (Join-Path $dir "ic_launcher_monochrome.png")
  $mono.Dispose()

  # Legacy square icon (pre-Android 8 launchers).
  $legacy = New-Canvas $legacySize $paper
  Draw-Mark $legacy ([int]($legacySize * 0.72)) $ink
  Save-Png $legacy (Join-Path $dir "ic_launcher.png")
  $legacy.Dispose()

  # Legacy round icon.
  $round = New-Canvas $legacySize ([System.Drawing.Color]::Transparent)
  $g = [System.Drawing.Graphics]::FromImage($round)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $brush = New-Object System.Drawing.SolidBrush $paper
  $g.FillEllipse($brush, 0, 0, $legacySize - 1, $legacySize - 1)
  $g.Dispose()
  $brush.Dispose()
  Draw-Mark $round ([int]($legacySize * 0.66)) $ink
  Save-Png $round (Join-Path $dir "ic_launcher_round.png")
  $round.Dispose()

  Write-Host "  mipmap-$name  canvas=$canvasSize  safe=$safeSize  legacy=$legacySize"
}

# Play Store / Expo icon and splash, plus the in-app static marks.
$store = New-Canvas 1024 $paper
Draw-Mark $store 760 $ink
Save-Png $store "assets\icon.png"
$store.Dispose()

# Adaptive icon layers referenced by app.json. These must be regenerated too:
# Expo's defaults are the blue "A" mark and a construction-grid background, and
# leaving them in place means the launcher shows Expo's logo, not ours.
$adaptive = New-Canvas 1024 $paper
Draw-Mark $adaptive 680 $ink
Save-Png $adaptive "assets\adaptive-icon.png"
$adaptive.Dispose()

$adFg = New-Canvas 1024 ([System.Drawing.Color]::Transparent)
Draw-Mark $adFg 620 $ink
Save-Png $adFg "assets\android-icon-foreground.png"
$adFg.Dispose()

$adBg = New-Canvas 1024 $paper
Save-Png $adBg "assets\android-icon-background.png"
$adBg.Dispose()

$adMono = New-Canvas 1024 ([System.Drawing.Color]::Transparent)
Draw-Mark $adMono 620 ([System.Drawing.Color]::Black)
Save-Png $adMono "assets\android-icon-monochrome.png"
$adMono.Dispose()

$splash = New-Canvas 1024 ([System.Drawing.Color]::Transparent)
Draw-Mark $splash 620 $ink
Save-Png $splash "assets\splash-icon.png"
$splash.Dispose()

# Android's own splash drawable. `expo prebuild` copies assets/splash-icon.png
# into drawable-*/splashscreen_logo.png only when app.json declares a splash
# config; without it the generated drawable stays Expo's placeholder grid. Write
# the per-density drawables directly so the splash is correct either way.
$splashDensities = [ordered]@{
  "mdpi"    = 288
  "hdpi"    = 432
  "xhdpi"   = 576
  "xxhdpi"  = 864
  "xxxhdpi" = 1152
}
foreach ($name in $splashDensities.Keys) {
  $dir = Join-Path $ResDir "drawable-$name"
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  $size = $splashDensities[$name]
  $bmp = New-Canvas $size ([System.Drawing.Color]::Transparent)
  Draw-Mark $bmp ([int]($size * 0.42)) $ink
  Save-Png $bmp (Join-Path $dir "splashscreen_logo.png")
  $bmp.Dispose()
  Write-Host "  drawable-$name  splash=$size"
}

$favicon = New-Canvas 48 $paper
Draw-Mark $favicon 36 $ink
Save-Png $favicon "assets\favicon.png"
$favicon.Dispose()

# In-app marks: transparent, so they sit on any surface.
$appMark = New-Canvas 512 ([System.Drawing.Color]::Transparent)
Draw-Mark $appMark 512 $ink
Save-Png $appMark "assets\brand-mark.png"
$appMark.Dispose()

$appMarkInv = New-Canvas 512 ([System.Drawing.Color]::Transparent)
Draw-Mark $appMarkInv 512 $paper
Save-Png $appMarkInv "assets\brand-mark-inverse.png"
$appMarkInv.Dispose()

$mark.Dispose()
$img.Dispose()

Write-Host "Done. Icons written to $ResDir and assets\."
