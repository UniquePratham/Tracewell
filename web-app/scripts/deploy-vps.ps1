# One-shot TraceWell deploy. Run from the project folder:  .\scripts\deploy-vps.ps1
# You are asked for the root password ONCE (to install a deploy key); everything after uses the key.
# Works in Windows PowerShell 5.1 and PowerShell 7.
#
# The original demo instance has been decommissioned. Set $Target and $Url to
# your own host before running this.
$ErrorActionPreference = 'Continue'   # native-command stderr must not abort; we check $LASTEXITCODE
Set-Location (Split-Path $PSScriptRoot -Parent)
$Target = 'root@YOUR_SERVER_IP'
$Key = "$env:USERPROFILE\.ssh\tracewell_deploy"
$Url = 'https://YOUR_HOSTNAME'
$Opts = @('-i', $Key, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new')
function Fail($msg) { Write-Host $msg -ForegroundColor Red; exit 1 }

if (-not (Test-Path $Key)) { cmd /c "ssh-keygen -t ed25519 -N `"`" -f `"$Key`"" | Out-Null }

ssh @Opts $Target 'echo ok' 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Installing deploy key - enter the root password when asked." -ForegroundColor Yellow
  Get-Content "$Key.pub" | ssh -o StrictHostKeyChecking=accept-new $Target 'mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys'
  if ($LASTEXITCODE -ne 0) { Fail 'Key install failed' }
  ssh @Opts $Target 'echo ok' 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) { Fail 'Key installed but key login still fails' }
}
Write-Host 'Key login OK.' -ForegroundColor Green

$before = curl.exe -s -o NUL -w '%{http_code}' "$Url/api/qr/resolve?code=TW-001"
Write-Host "BEFORE /api/qr/resolve: $before"

$src = @('src/app/api/qr/resolve/route.ts', 'src/app/api/incidents/[id]/resolve/route.ts', 'src/lib/custody/events.ts')
$files = $src + @('tests/handover-lineage.test.ts', 'tests/event-append-lock.test.ts', 'tests/incident-resolve.test.ts', 'tests/public-lookup.test.ts', 'README.md')

$backup = ($src | ForEach-Object { "cp '/opt/tracewell/$_' '/opt/tracewell/$_.bak-20261204'" }) -join ' && '
ssh @Opts $Target $backup
if ($LASTEXITCODE -ne 0) { Fail 'Backup failed - nothing changed on the server.' }
Write-Host 'Backed up source files.'

# Upload to flat temp names, then move into place (avoids bracket/glob issues in remote paths)
ssh @Opts $Target 'rm -rf /tmp/twdeploy && mkdir -p /tmp/twdeploy'
$moves = @()
for ($i = 0; $i -lt $files.Count; $i++) {
  $f = $files[$i]
  # relative path: scp would read an absolute "C:\..." as a remote host named "C"
  scp @Opts -q ('.\' + ($f -replace '/', '\')) "${Target}:/tmp/twdeploy/f$i"
  if ($LASTEXITCODE -ne 0) { Fail "Upload failed: $f (server files not yet replaced)" }
  $moves += "mkdir -p `$(dirname '/opt/tracewell/$f') && mv /tmp/twdeploy/f$i '/opt/tracewell/$f'"
  Write-Host "Uploaded $f"
}
ssh @Opts $Target ($moves -join ' && ')
if ($LASTEXITCODE -ne 0) { Fail 'Moving files into place failed' }

Write-Host 'Building... (a few minutes)'
ssh @Opts $Target 'cd /opt/tracewell && docker compose -f docker-compose.prod.yml up -d --build 2>&1 | tail -20; exit ${PIPESTATUS[0]}'
$buildOk = ($LASTEXITCODE -eq 0)
Start-Sleep -Seconds 20
ssh @Opts $Target 'docker ps; docker logs tracewell-app --tail 50 2>&1'

$after = curl.exe -s -o NUL -w '%{http_code}' "$Url/api/qr/resolve?code=TW-001"
Write-Host "AFTER /api/qr/resolve: $after (expected 403)"
$pagesOk = $true
foreach ($p in '/', '/login', '/verify', '/api/sethu/health') {
  $c = curl.exe -s -o NUL -w '%{http_code}' "$Url$p"
  Write-Host "$p = $c"
  if ($p -ne '/api/sethu/health' -and $c -ne '200') { $pagesOk = $false }
}

if (-not $buildOk -or $after -ne '403' -or -not $pagesOk) {
  Write-Host 'Deploy check FAILED - restoring backups and rebuilding.' -ForegroundColor Red
  $restore = ($src | ForEach-Object { "cp '/opt/tracewell/$_.bak-20261204' '/opt/tracewell/$_'" }) -join ' && '
  ssh @Opts $Target "$restore && cd /opt/tracewell && docker compose -f docker-compose.prod.yml up -d --build 2>&1 | tail -5"
  exit 1
}
Write-Host 'DEPLOY OK' -ForegroundColor Green
