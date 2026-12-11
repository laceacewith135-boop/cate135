$ErrorActionPreference = "Stop"

Write-Host "=== LocalGrowth OS - Windows Setup ===" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js 20+ is required. Install it from https://nodejs.org/ and reopen PowerShell."
}
$nodeVersion = [version]((node --version).TrimStart("v"))
if ($nodeVersion.Major -lt 20) {
    throw "Node.js 20 or newer is required. Detected $nodeVersion."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "npm was not found. Reinstall Node.js with npm included."
}

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example. Review local settings if needed." -ForegroundColor Green
} else {
    Write-Host ".env already exists. Existing settings were preserved." -ForegroundColor Yellow
}

Write-Host "Installing application dependencies..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) {
    throw "npm install failed. Fix the reported dependency error before starting the app."
}

Write-Host ""
Write-Host "Setup complete. The app uses its embedded local PGlite database; Docker/PostgreSQL is not required by the current runtime." -ForegroundColor Green
Write-Host "Run .\start.ps1 to start LocalGrowth OS." -ForegroundColor Green
