[CmdletBinding()]
param(
    [string]$ApkPath = "",
    [string]$PackageId = "com.savano.mediabox",
    [string]$TestUrl = "https://youtu.be/Z3_jY015bsE",
    [int]$WaitSeconds = 8
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($ApkPath)) {
    $Candidate = Join-Path $RepoRoot "dist\media-box-release-x86_64.apk"
    if (Test-Path -LiteralPath $Candidate) {
        $ApkPath = $Candidate
    }
    else {
        $ApkPath = "C:\Temp\mb-build\android\app\build\outputs\apk\release\app-release.apk"
    }
}

if (-not (Test-Path -LiteralPath $ApkPath)) {
    throw "APK de release não encontrado em '$ApkPath'."
}

$Adb = if ($env:ANDROID_HOME) {
    Join-Path $env:ANDROID_HOME "platform-tools\adb.exe"
} else {
    "adb"
}

$Devices = & $Adb devices | Select-String -Pattern "\tdevice$"
if (-not $Devices) {
    throw "Nenhum dispositivo ou emulador Android conectado no adb."
}

Write-Host "==> Instalando APK release: $ApkPath"
$PrevEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$InstallOut = & $Adb install -r $ApkPath 2>&1
$InstallCode = $LASTEXITCODE
$ErrorActionPreference = $PrevEAP

if ($InstallCode -ne 0 -and ($InstallOut -join "`n") -match "INSTALL_FAILED_UPDATE_INCOMPATIBLE") {
    Write-Host "==> Assinatura anterior incompatível (ex.: debug). Desinstalando e reinstalando..."
    & $Adb uninstall $PackageId | Out-Null
    & $Adb install $ApkPath
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao instalar APK após desinstalação."
    }
}
elseif ($InstallCode -ne 0) {
    throw "Falha ao instalar APK:`n$($InstallOut -join "`n")"
}

& $Adb logcat -c

Write-Host "==> Abrindo $PackageId/.MainActivity..."
& $Adb shell am start -n "$PackageId/.MainActivity" | Out-Null
Start-Sleep -Seconds 4

$AppPid = (& $Adb shell pidof $PackageId).Trim()
if ([string]::IsNullOrWhiteSpace($AppPid)) {
    $CrashLog = & $Adb logcat -d -s AndroidRuntime:E ReactNativeJS:E
    throw "App encerrou logo após abrir!`n$($CrashLog -join "`n")"
}
Write-Host "==> Boot OK (PID=$AppPid)"

Write-Host "==> Enviando link via ACTION_SEND para validar extração + renderização Hermes..."
& $Adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "$TestUrl" -n "$PackageId/.MainActivity" | Out-Null
Start-Sleep -Seconds $WaitSeconds

$AppPidAfter = (& $Adb shell pidof $PackageId).Trim()
if ([string]::IsNullOrWhiteSpace($AppPidAfter)) {
    $CrashLog = & $Adb logcat -d -s AndroidRuntime:E ReactNativeJS:E
    throw "App encerrou após receber link!`n$($CrashLog -join "`n")"
}

$ErrorLogs = & $Adb logcat -d -s AndroidRuntime:E ReactNativeJS:E
$ErrorText = ($ErrorLogs | Out-String)
if ($ErrorText -match "FATAL EXCEPTION|TypeError:|ReferenceError:|ExceptionInInitializerError|Erro inesperado capturado na interface") {
    throw "Erros críticos detectados no logcat durante o E2E:`n$ErrorText"
}

Write-Host "==> E2E Release Smoke Test PASSOU (PID=$AppPidAfter, 0 erros críticos no logcat)."
