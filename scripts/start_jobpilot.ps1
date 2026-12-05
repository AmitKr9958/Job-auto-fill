<#
.SYNOPSIS
Start JobPilot Pro locally (FastAPI backend on :8000 and Next.js frontend on :3000).
Uses existing local backend/.venv and frontend packages without touching production.
#>
$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $RepoRoot "tmp\logs"
New-Item -ItemType Directory -Path $LogDir -Force | Out-Null

$BackendPy = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $BackendPy)) { throw "Backend venv not found at $BackendPy" }

$BackendDir = Join-Path $RepoRoot "backend"
$FrontendDir = Join-Path $RepoRoot "frontend"

$env:ENVIRONMENT = if ($env:ENVIRONMENT) { $env:ENVIRONMENT } else { "development" }
$env:NEXT_PUBLIC_API_URL = if ($env:NEXT_PUBLIC_API_URL) { $env:NEXT_PUBLIC_API_URL } else { "http://127.0.0.1:8000" }
$env:ALLOW_INSECURE_LOCAL_API = "true"

$backendOut = Join-Path $LogDir "backend.out.log"
$backendErr = Join-Path $LogDir "backend.err.log"
$backendProc = Start-Process -FilePath $BackendPy `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $BackendDir `
    -RedirectStandardOutput $backendOut -RedirectStandardError $backendErr `
    -WindowStyle Hidden -PassThru
$backendProc.Id | Set-Content (Join-Path $LogDir "backend.pid")

$frontendOut = Join-Path $LogDir "frontend.out.log"
$frontendErr = Join-Path $LogDir "frontend.err.log"
$frontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run", "dev", "--", "--port", "3000", "--hostname", "127.0.0.1" `
    -WorkingDirectory $FrontendDir `
    -RedirectStandardOutput $frontendOut -RedirectStandardError $frontendErr `
    -WindowStyle Hidden -PassThru
$frontendProc.Id | Set-Content (Join-Path $LogDir "frontend.pid")

Write-Host "Started Backend (PID $($backendProc.Id)) -> http://127.0.0.1:8000"
Write-Host "Started Frontend (PID $($frontendProc.Id)) -> http://127.0.0.1:3000"
Write-Host "Logs: $LogDir"
