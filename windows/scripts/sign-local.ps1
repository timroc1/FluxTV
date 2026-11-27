<#
.SYNOPSIS
  Local Authenticode code-signing script for FluxTV Windows builds.
.DESCRIPTION
  Creates (or reuses) a local Code Signing certificate in CurrentUser\My,
  exports the public .cer file to windows/certs/FluxTV-LocalDev.cer,
  and signs any built FluxTV executables with SHA-256 + RFC 3161 timestamp.
.NOTES
  Self-signed certificates are for local testing on your own PC only.
  To pass Windows SmartScreen on other PCs, use Azure Trusted Signing
  or a commercial CA code-signing certificate via CSC_LINK / CSC_KEY_PASSWORD.
#>
[CmdletBinding()]
param(
    [string]$Subject = "CN=FluxTV Local Developer",
    [string]$TimestampServer = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$winRoot   = Split-Path -Parent $scriptDir
$certsDir  = Join-Path $winRoot "certs"
$cerPath   = Join-Path $certsDir "FluxTV-LocalDev.cer"

New-Item -ItemType Directory -Path $certsDir -Force | Out-Null

# 1. Reuse existing valid local code-signing cert or create a new one
$cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert |
    Where-Object { $_.Subject -eq $Subject -and $_.NotAfter -gt (Get-Date).AddDays(7) } |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1

if (-not $cert) {
    Write-Host "Creating new local Code Signing certificate ($Subject)..." -ForegroundColor Cyan
    $cert = New-SelfSignedCertificate `
        -Type CodeSigningCert `
        -Subject $Subject `
        -FriendlyName "FluxTV Local Code Signing" `
        -CertStoreLocation "Cert:\CurrentUser\My" `
        -KeyAlgorithm RSA `
        -KeyLength 2048 `
        -HashAlgorithm SHA256 `
        -NotAfter (Get-Date).AddYears(3)
} else {
    Write-Host "Using existing certificate: $($cert.Thumbprint)" -ForegroundColor Cyan
}

# Export public certificate (.cer) for optional local trust import
Export-Certificate -Cert $cert -FilePath $cerPath -Force | Out-Null
Write-Host "Public certificate exported to: $cerPath" -ForegroundColor Gray

# 2. Collect built FluxTV binaries to sign
$releaseDir = Join-Path $winRoot "release"
$targets = @(
    (Join-Path $releaseDir "win-unpacked\FluxTV.exe"),
    (Join-Path $releaseDir "win-unpacked\resources\app.asar.unpacked\node_modules\ffmpeg-static\ffmpeg.exe"),
    (Join-Path $releaseDir "FluxTV Setup 1.0.0.exe"),
    (Join-Path $releaseDir "FluxTV 1.0.0.exe")
) | Where-Object { Test-Path $_ }

if ($targets.Count -eq 0) {
    Write-Error "No built FluxTV executables found in $releaseDir. Run 'npm run dist:win' first."
    exit 1
}

# 3. Sign each executable
foreach ($file in $targets) {
    Write-Host "Signing: $file" -ForegroundColor Yellow
    $sig = Set-AuthenticodeSignature -FilePath $file -Certificate $cert -HashAlgorithm SHA256 -TimestampServer $TimestampServer
    if ($sig.Status -eq "UnknownError") {
        Write-Warning "Timestamp server unreachable; signing without timestamp..."
        $sig = Set-AuthenticodeSignature -FilePath $file -Certificate $cert -HashAlgorithm SHA256
    }
}

# 4. Print signature verification summary
Write-Host "`nSignature Verification:" -ForegroundColor Green
$targets | ForEach-Object {
    Get-AuthenticodeSignature -FilePath $_ | Select-Object @{N="File";E={Split-Path -Leaf $_.Path}}, Status, @{N="Thumbprint";E={$_.SignerCertificate.Thumbprint}}
} | Format-Table -AutoSize

Write-Host "To trust this local certificate on THIS PC only:" -ForegroundColor Cyan
Write-Host "  1. Double-click: $cerPath"
Write-Host "  2. Click 'Install Certificate...' -> 'Current User' -> 'Place all certificates in the following store'"
Write-Host "  3. Browse -> 'Trusted Root Certification Authorities' -> Finish."
