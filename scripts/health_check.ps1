<#
.SYNOPSIS
Check health of JobPilot Pro local services: Backend (:8000), Frontend (:3000), Ollama (:11434), Companion (:11435), and Extension dist/.
#>
$RepoRoot = Split-Path -Parent $PSScriptRoot

function Check-Url([string]$Label, [string]$Url) {
    try {
        $resp = Invoke-WebRequest -Uri $Url -TimeoutSec 5 -UseBasicParsing
        Write-Host ("[OK]   {0,-22} {1} (HTTP {2})" -f $Label, $Url, $resp.StatusCode)
    } catch {
        Write-Host ("[DOWN] {0,-22} {1} ({2})" -f $Label, $Url, $_.Exception.Message.Split("`n")[0])
    }
}

Check-Url "Backend API" "http://127.0.0.1:8000/api/v1/health"
Check-Url "Frontend Web" "http://127.0.0.1:3000"
Check-Url "Ollama Local" "http://127.0.0.1:11434/api/tags"
Check-Url "Ollama Companion" "http://127.0.0.1:11435/health"

$ExtManifest = Join-Path $RepoRoot "apps\extension\dist\manifest.json"
if (Test-Path $ExtManifest) {
    Write-Host "[OK]   Extension Build        $ExtManifest"
} else {
    Write-Host "[MISS] Extension Build        Run npm.cmd run build in apps\extension"
}
