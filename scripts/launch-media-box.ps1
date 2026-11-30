[CmdletBinding()]
param(
    [ValidateSet("android", "start", "web")]
    [string]$Mode = "android",
    [switch]$Rebuild
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path -LiteralPath (Join-Path $RepoRoot "package.json"))) {
    throw "package.json não encontrado em '$RepoRoot'."
}

$env:JAVA_TOOL_OPTIONS = "-Dfile.encoding=UTF-8"
$Host.UI.RawUI.WindowTitle = "Media Box — Savano"
Write-Host "=========================================" -ForegroundColor Green
Write-Host " Media Box — Inicializador Local" -ForegroundColor Green
Write-Host "=========================================" -ForegroundColor Green
Write-Host "Diretório: $RepoRoot"
Write-Host "Modo:      $Mode`n"

function Ensure-AndroidEmulator {
    $sdk = $env:ANDROID_HOME
    if (-not $sdk) { $sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk" }
    $adb = Join-Path $sdk "platform-tools\adb.exe"
    $emu = Join-Path $sdk "emulator\emulator.exe"
    if (-not (Test-Path $adb)) { throw "adb.exe não encontrado em '$adb'." }

    $devices = (& $adb devices | Select-String -Pattern "\tdevice$")
    if (-not $devices) {
        if (-not (Test-Path $emu)) { throw "emulator.exe não encontrado em '$emu'." }
        $avds = (& $emu -list-avds | Where-Object { $_.Trim() -ne "" })
        $targetAvd = ($avds | Select-Object -First 1)
        if (-not $targetAvd) { throw "Nenhum AVD Android configurado no SDK." }

        Write-Host "Iniciando emulador Android ($targetAvd)..." -ForegroundColor Yellow
        Start-Process -FilePath $emu -ArgumentList "-avd", $targetAvd -WindowStyle Normal | Out-Null
        & $adb wait-for-device | Out-Null

        for ($i = 0; $i -lt 60; $i++) {
            $boot = (& $adb shell getprop sys.boot_completed 2>$null).Trim()
            if ($boot -eq "1") { break }
            Start-Sleep -Seconds 2
        }
        Write-Host "Emulador pronto." -ForegroundColor Green
    }

    return $adb
}

Push-Location $RepoRoot
try {
    switch ($Mode) {
        "android" {
            $adb = Ensure-AndroidEmulator
            $installed = (& $adb shell pm list packages com.savano.mediabox 2>$null)
            if ($Rebuild -or -not ($installed -match "com.savano.mediabox")) {
                Write-Host "Compilando e instalando Development Build no emulador..." -ForegroundColor Cyan
                $link = "C:\Temp\mb-build"
                if (-not (Test-Path "C:\Temp")) { New-Item -ItemType Directory -Force -Path "C:\Temp" | Out-Null }
                if (Test-Path $link) { cmd /c rmdir "$link" }
                cmd /c mklink /J "$link" "$RepoRoot" | Out-Null
                try {
                    Push-Location $link
                    & npx.cmd expo run:android
                }
                finally {
                    Pop-Location
                    if (Test-Path $link) { cmd /c rmdir "$link" }
                }
            } else {
                Write-Host "App já instalado! Abrindo Metro + Media Box no emulador..." -ForegroundColor Cyan
                Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-Command", "cd '$RepoRoot'; npx.cmd expo start --dev-client" | Out-Null
                Start-Sleep -Seconds 3
                & $adb shell monkey -p com.savano.mediabox -c android.intent.category.LAUNCHER 1 | Out-Null
            }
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
