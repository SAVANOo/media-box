[CmdletBinding()]
param(
    [int]$Port = 4789
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$ReceiverScript = Join-Path $PSScriptRoot "telemetry-receiver.mjs"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js não encontrado no PATH."
}

$Cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $Cloudflared) {
    Write-Host "cloudflared não encontrado. Instale com:" -ForegroundColor Yellow
    Write-Host "  winget install --id Cloudflare.cloudflared -e" -ForegroundColor Cyan
    exit 1
}

Write-Host "==> Iniciando receptor local na porta $Port..."
$KeyBytes = New-Object byte[] 18
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($KeyBytes)
$SessionKey = ([Convert]::ToBase64String($KeyBytes) -replace '[^a-zA-Z0-9]', '').Substring(0, 20)
$env:PORT = "$Port"
$env:TELEMETRY_KEY = $SessionKey
$ReceiverProc = Start-Process -FilePath "node" -ArgumentList "`"$ReceiverScript`"" -WorkingDirectory $RepoRoot -PassThru -NoNewWindow

try {
    Write-Host "==> Abrindo túnel HTTPS (cloudflared)..."
    $ShownQr = $false
    & $Cloudflared.Source tunnel --url "http://127.0.0.1:$Port" 2>&1 | ForEach-Object {
        $Line = [string]$_
        if (-not $ShownQr -and $Line -match "(https://[a-zA-Z0-9-]+\.trycloudflare\.com)") {
            $BaseUrl = $Matches[1]
            $EndpointUrl = "$BaseUrl/telemetry"
            $Encoded = [System.Uri]::EscapeDataString($EndpointUrl)
            $DeepLink = "mediabox://telemetry?endpoint=$Encoded&key=$SessionKey"
            $ShownQr = $true

            Write-Host ""
            Write-Host "============================================================" -ForegroundColor Green
            Write-Host "  URL HTTPS : $EndpointUrl" -ForegroundColor Green
            Write-Host "  Deep Link : $DeepLink" -ForegroundColor Cyan
            Write-Host "  Aponte a câmera do celular para o QR Code abaixo:" -ForegroundColor White
            Write-Host "============================================================" -ForegroundColor Green
            if (Get-Command npx.cmd -ErrorAction SilentlyContinue) {
                & npx.cmd --yes qrcode-terminal "$DeepLink"
            }
            Write-Host ""
        }
        Write-Host $Line
    }
}
finally {
    if ($ReceiverProc -and -not $ReceiverProc.HasExited) {
        Stop-Process -Id $ReceiverProc.Id -Force -ErrorAction SilentlyContinue
    }
}
