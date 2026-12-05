<#
.SYNOPSIS
Run full local verification suite across Backend (pytest), Frontend (lint + fail-closed build), and Chrome Extension (unit + CDP E2E).
#>
$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot

Write-Host "=== 1. Backend tests ==="
Push-Location (Join-Path $RepoRoot "backend")
& .\.venv\Scripts\python.exe -m pytest -q
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "=== 2. Frontend typecheck & production build ==="
Push-Location (Join-Path $RepoRoot "frontend")
& npm.cmd run lint
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
$env:NEXT_PUBLIC_API_URL = if ($env:NEXT_PUBLIC_API_URL) { $env:NEXT_PUBLIC_API_URL } else { "https://jobpilot-pro-api-staging.onrender.com" }
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "=== 3. Chrome Extension unit & CDP E2E ==="
Push-Location (Join-Path $RepoRoot "apps\extension")
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
& node tests/unit-universal-engine.mjs
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
& node tests/unit.mjs
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
& node tests/run-chrome-cdp.mjs
$extExit = $LASTEXITCODE
Pop-Location
exit $extExit
