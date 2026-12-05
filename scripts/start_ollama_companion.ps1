# Start the JobPilot Pro Local Ollama Companion strictly on 127.0.0.1:11435
# Usage: .\scripts\start_ollama_companion.ps1 [-AllowedOrigins "http://localhost:3000,https://your-app.vercel.app"]
param(
    [string]$AllowedOrigins = "http://localhost:3000,http://127.0.0.1:3000"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Py = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $Py)) {
    throw "Backend virtualenv python not found at $Py"
}

$env:COMPANION_ALLOWED_ORIGINS = $AllowedOrigins
Set-Location (Join-Path $RepoRoot "backend")
& $Py -m app.companion
