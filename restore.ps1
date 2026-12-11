param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile
)

$ErrorActionPreference = "Stop"
$BackupFile = (Resolve-Path $BackupFile).Path
if ([IO.Path]::GetExtension($BackupFile) -ne ".zip") {
    throw "Expected a .zip backup created by .\backup.ps1."
}

$root = $PSScriptRoot
$dataDir = Join-Path $root "localgrowth_pgdata"
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"

$confirm = Read-Host "Stop LocalGrowth OS completely. Restore '$BackupFile'? Type RESTORE to continue"
if ($confirm -ne "RESTORE") {
    Write-Host "Restore cancelled." -ForegroundColor Yellow
    exit 0
}

$tempDir = Join-Path $env:TEMP "localgrowth-restore-$timestamp"
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
try {
    Expand-Archive -Path $BackupFile -DestinationPath $tempDir -Force
    $restoredDir = Join-Path $tempDir "localgrowth_pgdata"
    if (-not (Test-Path $restoredDir)) {
        throw "The archive does not contain the expected localgrowth_pgdata folder. Existing data was not changed."
    }

    if (Test-Path $dataDir) {
        $safetyDir = Join-Path $root "backups\pre-restore-$timestamp"
        New-Item -ItemType Directory -Path $safetyDir -Force | Out-Null
        Copy-Item -Path $dataDir -Destination (Join-Path $safetyDir "localgrowth_pgdata") -Recurse
        Write-Host "Pre-restore data copy saved to $safetyDir" -ForegroundColor Yellow
        Remove-Item -Path $dataDir -Recurse -Force
    }

    New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
    Copy-Item -Path (Join-Path $restoredDir '*') -Destination $dataDir -Recurse -Force
    Write-Host "Database files restored. Start the app and verify your records before deleting any backup." -ForegroundColor Green
} finally {
    if (Test-Path $tempDir) {
        Remove-Item -Path $tempDir -Recurse -Force
    }
}
