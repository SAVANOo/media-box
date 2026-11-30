[CmdletBinding()]
param(
    [ValidateSet("android", "start", "web")]
    [string]$Mode = "android"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$LaunchScript = Join-Path $PSScriptRoot "launch-media-box.ps1"
$IconPath = Join-Path $RepoRoot "assets\media-box.ico"

if (-not (Test-Path -LiteralPath $LaunchScript)) {
    throw "Script de inicialização não encontrado: '$LaunchScript'."
}

if (-not (Test-Path -LiteralPath $IconPath)) {
    throw "Ícone não encontrado: '$IconPath'."
}

$DesktopDir = [Environment]::GetFolderPath("Desktop")
if ([string]::IsNullOrWhiteSpace($DesktopDir) -or -not (Test-Path -LiteralPath $DesktopDir)) {
    throw "Não foi possível localizar a pasta Área de Trabalho."
}

$ShortcutPath = Join-Path $DesktopDir "Media Box.lnk"

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = "powershell.exe"
$Shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$LaunchScript`" -Mode $Mode"
$Shortcut.WorkingDirectory = $RepoRoot
$Shortcut.IconLocation = "$IconPath,0"
$Shortcut.Description = "Media Box — Baixe vídeo e áudio de TikTok, Twitter/X e YouTube"
$Shortcut.Save()

Write-Host "[OK] Atalho criado na Área de Trabalho: $ShortcutPath" -ForegroundColor Green
Write-Host "     Ícone: $IconPath"
