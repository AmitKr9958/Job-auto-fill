<#
.SYNOPSIS
Stop local JobPilot Pro backend, frontend, and Ollama companion processes tracked under tmp/logs/*.pid.
#>
$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $RepoRoot "tmp\logs"
foreach ($name in @("backend", "frontend", "companion")) {
    $pidFile = Join-Path $LogDir "$name.pid"
    if (Test-Path $pidFile) {
        $procId = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
        if ($procId -match '^\d+$') {
            Stop-Process -Id ([int]$procId) -Force -ErrorAction SilentlyContinue
            Write-Host "Stopped $name (PID $procId)"
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
}
