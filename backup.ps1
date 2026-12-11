$ErrorActionPreference = "Stop"

$root = $PSScriptRoot
$dataDir = Join-Path $root "localgrowth_pgdata"
if (-not (Test-Path $dataDir)) {
    throw "Local database directory was not found: $dataDir"
}

$lockFiles = @("postmaster.pid", "PG_VERSION.lock")
foreach ($name in $lockFiles) {
    if (Test-Path (Join-Path $dataDir $name)) {
        throw "The database may still be running or locked. Stop LocalGrowth OS completely before backing up."
    }
}

$backupDir = Join-Path $root "backups"
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupFile = Join-Path $backupDir "localgrowth-pglite-$timestamp.zip"

Write-Host "Creating a file-level backup of the stopped local database..." -ForegroundColor Cyan
Compress-Archive -Path $dataDir -DestinationPath $backupFile -CompressionLevel Optimal
if (-not (Test-Path $backupFile) -or (Get-Item $backupFile).Length -eq 0) {
    throw "Backup archive was not created correctly."
}

Write-Host "Backup created: $backupFile" -ForegroundColor Green
Write-Host "Keep a copy on a separate drive. This backup includes the local PGlite data directory only." -ForegroundColor Yellow
