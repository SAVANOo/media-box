[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$TargetScript = Join-Path $PSScriptRoot "start-telemetry.ps1"
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $DesktopDir "Media Box - Diagnóstico PC.lnk"

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = "powershell.exe"
$Shortcut.Arguments = "-NoExit -ExecutionPolicy Bypass -File `"$TargetScript`""
$Shortcut.WorkingDirectory = $RepoRoot
$Shortcut.Description = "Inicia o receptor local de diagnóstico do Media Box com túnel HTTPS e QR Code"
$Shortcut.Save()

Write-Host "✅ Atalho criado em: $ShortcutPath"
