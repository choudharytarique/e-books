# Packages BOOKORA into BOOKORA.zip excluding node_modules and local .env secrets
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = Resolve-Path (Join-Path $ScriptDir "..")
$ParentDir = Split-Path -Parent $ProjectDir
$TempStage = Join-Path $ParentDir "_bookora_zip_stage"
$OutputZip = Join-Path $ParentDir "BOOKORA.zip"

if (Test-Path $TempStage) { Remove-Item -Recurse -Force $TempStage }
if (Test-Path $OutputZip) { Remove-Item -Force $OutputZip }

$StageProject = Join-Path $TempStage "BOOKORA"
New-Item -ItemType Directory -Path $StageProject -Force | Out-Null

# Use robocopy to mirror project cleanly while excluding node_modules, backups, .env, and zip artifacts
$null = robocopy $ProjectDir $StageProject /E /XD node_modules .git backups /XF .env BOOKORA.zip *.log
if ($LASTEXITCODE -ge 8) {
    throw "Robocopy failed with exit code $LASTEXITCODE"
}

Compress-Archive -Path $StageProject -DestinationPath $OutputZip -CompressionLevel Optimal
Remove-Item -Recurse -Force $TempStage

Write-Host "Created $OutputZip ($([Math]::Round((Get-Item $OutputZip).Length / 1MB, 2)) MB)" -ForegroundColor Green
