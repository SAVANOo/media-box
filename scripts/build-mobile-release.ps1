[CmdletBinding()]
param(
    [string[]]$Changelog = @(),
    [string]$Abi = "arm64-v8a",
    [string]$RepoSlug = "SAVANOo/media-box",
    [string]$Tagline = "Baixe vídeo e áudio de TikTok, Twitter/X e YouTube direto no aparelho, sem anúncios.",
    [switch]$SkipGradle
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Rule 1.3: Garantir encoding UTF-8 no Gradle/Java no Windows
$env:JAVA_TOOL_OPTIONS = "-Dfile.encoding=UTF-8"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$AppJsonPath = Join-Path $RepoRoot "app.json"
if (-not (Test-Path -LiteralPath $AppJsonPath)) {
    throw "Arquivo app.json não encontrado em '$AppJsonPath'."
}

$AppJson = Get-Content -LiteralPath $AppJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
$ExpoConfig = $AppJson.expo
if ($null -eq $ExpoConfig) {
    throw "Objeto 'expo' ausente em app.json."
}

$AppName = [string]$ExpoConfig.name
$VersionName = [string]$ExpoConfig.version
$PackageId = [string]$ExpoConfig.android.package
$VersionCode = [int]$ExpoConfig.android.versionCode

if ([string]::IsNullOrWhiteSpace($VersionName) -or $VersionCode -le 0 -or [string]::IsNullOrWhiteSpace($PackageId)) {
    throw "Versão, versionCode ou android.package inválidos em app.json."
}

Write-Host "==> Media Box Release Build: v$VersionName (versionCode=$VersionCode, package=$PackageId)"

# Rule 1.2: Validar keystore e keystore.properties externos (UTF-8 sem BOM)
$ParentDir = Split-Path -Parent $RepoRoot
$KeysDir = Join-Path $ParentDir "media-box-keys"
$KeystorePropsPath = Join-Path $KeysDir "keystore.properties"
$KeystoreFilePath = Join-Path $KeysDir "release.keystore"

if (-not (Test-Path -LiteralPath $KeystorePropsPath)) {
    throw "Arquivo '$KeystorePropsPath' não encontrado. Mantenha a keystore fora do repositório (Rule 1.2)."
}
if (-not (Test-Path -LiteralPath $KeystoreFilePath)) {
    throw "Arquivo '$KeystoreFilePath' não encontrado. Mantenha a keystore fora do repositório (Rule 1.2)."
}

$PropsBytes = [System.IO.File]::ReadAllBytes($KeystorePropsPath)
if ($PropsBytes.Length -ge 3 -and $PropsBytes[0] -eq 0xEF -and $PropsBytes[1] -eq 0xBB -and $PropsBytes[2] -eq 0xBF) {
    throw "Arquivo '$KeystorePropsPath' contém UTF-8 BOM. Regrave em UTF-8 sem BOM para evitar falha no Gradle (Rule 1.2)."
}

# Prebuild nativo se android/ não existir
$AndroidDir = Join-Path $RepoRoot "android"
if (-not (Test-Path -LiteralPath $AndroidDir)) {
    Write-Host "==> Pasta android/ ausente. Executando expo prebuild..."
    Push-Location $RepoRoot
    try {
        & npx.cmd expo prebuild --platform android --no-install
        if ($LASTEXITCODE -ne 0) {
            throw "Falha ao executar 'npx.cmd expo prebuild --platform android --no-install' (código $LASTEXITCODE)."
        }
    }
    finally {
        Pop-Location
    }
}

# Rule 1.3: Garantir android.overridePathCheck=true em android/gradle.properties (caminhos com acento no Windows)
$GradlePropsPath = Join-Path $AndroidDir "gradle.properties"
if (Test-Path -LiteralPath $GradlePropsPath) {
    $GradlePropsContent = Get-Content -LiteralPath $GradlePropsPath -Raw -Encoding UTF8
    if ($GradlePropsContent -notmatch "(?m)^android\.overridePathCheck\s*=") {
        $UpdatedProps = $GradlePropsContent.TrimEnd() + "`nandroid.overridePathCheck=true`n"
        [System.IO.File]::WriteAllText($GradlePropsPath, $UpdatedProps, [System.Text.UTF8Encoding]::new($false))
    }
}

$GradleWrapper = Join-Path $AndroidDir "gradlew.bat"
if (-not (Test-Path -LiteralPath $GradleWrapper)) {
    throw "Gradle wrapper não encontrado em '$GradleWrapper'."
}

# Windows: evitar falha de CMake/Ninja com caminhos longos ou com acento usando junction C:\Temp\mb-build
$BuildRepoRoot = $RepoRoot
$JunctionCreated = $false
$JunctionPath = "C:\Temp\mb-build"
if ($RepoRoot -match "[^\x00-\x7F]" -or $RepoRoot.Length -gt 70) {
    if (-not (Test-Path -LiteralPath "C:\Temp")) {
        New-Item -ItemType Directory -Path "C:\Temp" -Force | Out-Null
    }
    if (-not (Test-Path -LiteralPath $JunctionPath)) {
        cmd /c mklink /J "$JunctionPath" "$RepoRoot" | Out-Null
        if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $JunctionPath)) {
            $JunctionCreated = $true
        }
    }
    if (Test-Path -LiteralPath $JunctionPath) {
        $BuildRepoRoot = $JunctionPath
        Write-Host "==> Usando junction '$JunctionPath' para build nativo no Windows"
    }
}

$BuildAndroidDir = Join-Path $BuildRepoRoot "android"
$BuildGradleWrapper = Join-Path $BuildAndroidDir "gradlew.bat"

if (-not $SkipGradle) {
    Write-Host "==> Executando assembleRelease (ABI=$Abi)..."
    Push-Location $BuildAndroidDir
    try {
        & $BuildGradleWrapper assembleRelease "-PreactNativeArchitectures=$Abi" "-PMEDIA_BOX_KEYSTORE_PROPS=$KeystorePropsPath"
        if ($LASTEXITCODE -ne 0) {
            throw "Gradle assembleRelease falhou com código $LASTEXITCODE."
        }
    }
    finally {
        Pop-Location
    }
}
else {
    Write-Host "==> Pulando assembleRelease (-SkipGradle)"
}

# Localizar APK gerado e copiar para dist/media-box-v<version>-<abi>.apk
$ApkOutputDir = Join-Path $AndroidDir "app\build\outputs\apk\release"
$CandidateApks = @(
    (Join-Path $ApkOutputDir "app-$Abi-release.apk"),
    (Join-Path $ApkOutputDir "app-release.apk")
)

$SourceApk = $CandidateApks | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if ($null -eq $SourceApk) {
    throw "APK de release não encontrado em '$ApkOutputDir'."
}

$DistDir = Join-Path $RepoRoot "dist"
if (-not (Test-Path -LiteralPath $DistDir)) {
    New-Item -ItemType Directory -Path $DistDir | Out-Null
}

$ApkFileName = "media-box-v$VersionName-$Abi.apk"
$OutputApkPath = Join-Path $DistDir $ApkFileName
Copy-Item -LiteralPath $SourceApk -Destination $OutputApkPath -Force
Write-Host "==> APK copiado para '$OutputApkPath'"

# Rule 1.6: Verificar assinatura v2/v3 via apksigner e extrair signerSha256
$ApkSignerPath = $null
if (-not [string]::IsNullOrWhiteSpace($env:ANDROID_HOME)) {
    $BuildToolsDir = Join-Path $env:ANDROID_HOME "build-tools"
    if (Test-Path -LiteralPath $BuildToolsDir) {
        $LatestBuildTools = Get-ChildItem -LiteralPath $BuildToolsDir -Directory |
            Sort-Object Name -Descending |
            Select-Object -First 1
        if ($null -ne $LatestBuildTools) {
            $CandidateSigner = Join-Path $LatestBuildTools.FullName "apksigner.bat"
            if (Test-Path -LiteralPath $CandidateSigner) {
                $ApkSignerPath = $CandidateSigner
            }
        }
    }
}

if ($null -eq $ApkSignerPath) {
    $CmdSigner = Get-Command apksigner -ErrorAction SilentlyContinue
    if ($null -ne $CmdSigner) {
        $ApkSignerPath = $CmdSigner.Source
    }
}

$SignerSha256 = ""
if ($null -ne $ApkSignerPath) {
    Write-Host "==> Validando APK com apksigner ($ApkSignerPath)..."
    $PrevEAP = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $VerifyOutput = & $ApkSignerPath verify --verbose --print-certs $OutputApkPath 2>&1
        $VerifyExit = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $PrevEAP
    }
    if ($VerifyExit -ne 0) {
        $VerifyText = ($VerifyOutput | Out-String)
        throw "Falha na verificação do APK via apksigner:`n$VerifyText"
    }

    $VerifyText = ($VerifyOutput | Out-String)
    if ($VerifyText -match "(?:Signer #1|V[23](?:\.\d+)? Signer:)\s+certificate SHA-256 digest:\s*([0-9a-fA-F]{64})") {
        $SignerSha256 = $Matches[1].ToLowerInvariant()
    }
    Write-Host "==> Assinatura verificada (signerSha256=$SignerSha256)"
}
else {
    Write-Warning "apksigner não encontrado em ANDROID_HOME\build-tools nem no PATH. Pulando verificação criptográfica local."
}

# Calcular SHA-256 e tamanho do APK
$ApkFileInfo = Get-Item -LiteralPath $OutputApkPath
$SizeBytes = [long]$ApkFileInfo.Length
$Sha256 = (Get-FileHash -LiteralPath $OutputApkPath -Algorithm SHA256).Hash.ToLowerInvariant()

# Detectar minSdk / targetSdk de android/build.gradle quando disponível
$MinSdk = 24
$TargetSdk = 35
$RootBuildGradle = Join-Path $AndroidDir "build.gradle"
if (Test-Path -LiteralPath $RootBuildGradle) {
    $GradleText = Get-Content -LiteralPath $RootBuildGradle -Raw -Encoding UTF8
    if ($GradleText -match "minSdkVersion\s*=\s*Integer\.parseInt\(.*?'(\d+)'\)|minSdkVersion\s*=?\s*(\d+)") {
        $MinSdk = [int]($Matches[1] + $Matches[2])
    }
    if ($GradleText -match "targetSdkVersion\s*=\s*Integer\.parseInt\(.*?'(\d+)'\)|targetSdkVersion\s*=?\s*(\d+)") {
        $TargetSdk = [int]($Matches[1] + $Matches[2])
    }
}

if ($Changelog.Count -eq 0) {
    $Changelog = @("Release v$VersionName (build $VersionCode)")
}

# Rule 1.5: Gerar release-manifest.json completo em UTF-8 sem BOM
$Manifest = [ordered]@{
    packageId    = $PackageId
    name         = $AppName
    versionName  = $VersionName
    versionCode  = $VersionCode
    abi          = $Abi
    apkFileName  = $ApkFileName
    apkUrl       = "https://github.com/$RepoSlug/releases/download/v$VersionName/$ApkFileName"
    sizeBytes    = $SizeBytes
    sha256       = $Sha256
    signerSha256 = $SignerSha256
    releasedAt   = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    changelog    = $Changelog
    iconUrl      = "https://raw.githubusercontent.com/$RepoSlug/main/assets/icon.png"
    tagline      = $Tagline
    description  = "Baixe vídeos e áudios de TikTok, Twitter/X e YouTube direto no aparelho com seleção de qualidade, histórico local e modo anônimo."
    category     = "Utilidades"
    minSdk       = $MinSdk
    targetSdk    = $TargetSdk
}

$ManifestPath = Join-Path $RepoRoot "release-manifest.json"
$ManifestJson = $Manifest | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($ManifestPath, $ManifestJson + "`n", [System.Text.UTF8Encoding]::new($false))

Write-Host "==> release-manifest.json gerado em '$ManifestPath'"
Write-Host "    APK: $ApkFileName ($SizeBytes bytes, sha256=$Sha256)"
