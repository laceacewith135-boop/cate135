$ErrorActionPreference = "Stop"

Write-Host "=== Starting LocalGrowth OS ===" -ForegroundColor Cyan

$envPath = Join-Path $PSScriptRoot ".env"
if (-not (Test-Path $envPath)) {
    throw ".env file not found. Run .\setup.ps1 first."
}

Get-Content $envPath | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
        $parts = $line.Split("=", 2)
        $key = $parts[0].Trim()
        $val = $parts[1].Trim().Trim('"').Trim("'")
        if ($key) { Set-Item -Path "env:$key" -Value $val }
    }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js is required. Run .\setup.ps1 after installing Node.js 20+."
}
if (-not (Test-Path (Join-Path $PSScriptRoot "node_modules"))) {
    throw "Dependencies are missing. Run .\setup.ps1 first."
}

$env:PORT = if ($env:PORT) { $env:PORT } else { "3000" }
$env:OLLAMA_BASE_URL = if ($env:OLLAMA_BASE_URL) { $env:OLLAMA_BASE_URL } else { "http://127.0.0.1:11434" }
$env:OLLAMA_MODEL = if ($env:OLLAMA_MODEL) { $env:OLLAMA_MODEL } else { "qwen3:1.7b" }

if (Get-Command ollama -ErrorAction SilentlyContinue) {
    Write-Host "Ollama CLI detected. Local AI will be available when its service and configured model are running." -ForegroundColor Green
    Write-Host "Check models with: ollama list" -ForegroundColor DarkGray
} else {
    Write-Host "Ollama not detected. The agency app can still run; local AI will show as unavailable until Ollama is installed." -ForegroundColor Yellow
}

Write-Host "Starting LocalGrowth OS at http://localhost:$env:PORT" -ForegroundColor Green
Write-Host "Persistent local database: .\localgrowth_pgdata" -ForegroundColor DarkGray
npm run dev
if ($LASTEXITCODE -ne 0) {
    throw "LocalGrowth OS exited with an error. Review the messages above."
}
