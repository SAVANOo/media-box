[CmdletBinding()]
param(
    [ValidateSet("start", "android", "web")]
    [string]$Mode = "start"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path -LiteralPath (Join-Path $RepoRoot "package.json"))) {
    throw "package.json não encontrado em '$RepoRoot'."
}

$Host.UI.RawUI.WindowTitle = "Media Box — Savano"
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host " Media Box — Inicializador Local" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "Diretório: $RepoRoot"
Write-Host "Modo:      $Mode`n"

Push-Location $RepoRoot
try {
    switch ($Mode) {
        "android" {
            & npx.cmd expo run:android
        }
        "web" {
            & npx.cmd expo start --web
        }
        default {
            & npx.cmd expo start
        }
    }

    if ($LASTEXITCODE -ne 0) {
        throw "Expo encerrou com código $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}
