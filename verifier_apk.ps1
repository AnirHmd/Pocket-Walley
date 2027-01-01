param([string] $ApkPath)
$ErrorActionPreference = 'Stop'
$config = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'app.json') -Raw | ConvertFrom-Json
if (-not $ApkPath) { $ApkPath = Join-Path $PSScriptRoot "../APK/Pocket-Walley-$($config.expo.version)-arm64.apk" }
$ApkPath = [System.IO.Path]::GetFullPath($ApkPath)
if (-not (Test-Path -LiteralPath $ApkPath)) { throw 'APK introuvable.' }

$jdkDirectory = Join-Path $PSScriptRoot '../tools/jdk17'
if (Test-Path -LiteralPath $jdkDirectory) {
  $jdk = Get-ChildItem -LiteralPath $jdkDirectory -Directory | Select-Object -First 1
  if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
}
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
$buildTools = Get-ChildItem -LiteralPath (Join-Path $env:ANDROID_HOME 'build-tools') -Directory |
  Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not $buildTools) { throw 'Outils Android de verification introuvables.' }
$apksigner = Join-Path $buildTools.FullName 'apksigner.bat'
$signing = & $apksigner verify --print-certs $ApkPath
if ($LASTEXITCODE -ne 0) { throw 'La signature APK est invalide.' }
$certificate = [regex]::Match(($signing -join "`n"), 'certificate SHA-256 digest:\s*([a-fA-F0-9]+)').Groups[1].Value
if (-not $certificate) { throw 'Certificat de signature introuvable.' }
$savedKeystore = Join-Path $PSScriptRoot 'local-signing/mes-recus.keystore'
$savedCertificateVerified = $false
if (Test-Path -LiteralPath $savedKeystore) {
  $keytool = Join-Path $env:JAVA_HOME 'bin/keytool.exe'
  $pem = & $keytool -exportcert -rfc -keystore $savedKeystore -storepass android -alias androiddebugkey
  if ($LASTEXITCODE -ne 0) { throw 'Impossible de verifier la cle de mise a jour sauvegardee.' }
  $base64 = (($pem -join "`n") -replace '-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s', '')
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $savedDigest = [BitConverter]::ToString($sha.ComputeHash([Convert]::FromBase64String($base64))).Replace('-', '').ToLowerInvariant()
  } finally { $sha.Dispose() }
  $savedCertificateVerified = $certificate.ToLowerInvariant() -eq $savedDigest
  if (-not $savedCertificateVerified) { throw 'La signature differe de la cle sauvegardee.' }
}
$sameCertificate = $null
$debugApk = Join-Path $PSScriptRoot 'android/app/build/outputs/apk/debug/app-debug.apk'
if (Test-Path -LiteralPath $debugApk) {
  $debugSigning = & $apksigner verify --print-certs $debugApk
  if ($LASTEXITCODE -ne 0) { throw 'Impossible de verifier le certificat du build precedent.' }
  $debugCertificate = [regex]::Match(($debugSigning -join "`n"), 'certificate SHA-256 digest:\s*([a-fA-F0-9]+)').Groups[1].Value
  $sameCertificate = $certificate -eq $debugCertificate
  if (-not $sameCertificate) { throw 'La signature differe de la version de developpement. Ne pas desinstaller pour mettre a jour.' }
}

$aapt = Join-Path $buildTools.FullName 'aapt.exe'
$badging = & $aapt dump badging $ApkPath
if ($LASTEXITCODE -ne 0) { throw 'Impossible de lire les informations Android.' }
$packageLine = $badging | Where-Object { $_ -like 'package:*' } | Select-Object -First 1
if ($packageLine -notmatch "name='$([regex]::Escape($config.expo.android.package))'" -or
  $packageLine -notmatch "versionCode='$($config.expo.android.versionCode)'" -or
  $packageLine -notmatch "versionName='$([regex]::Escape($config.expo.version))'") {
  throw 'Le package ou la version ne correspond pas a app.json.'
}
if ($badging | Where-Object { $_ -match '^application-debuggable' }) { throw 'Cet APK est encore une version de debogage.' }
if (-not ($badging | Where-Object { $_ -match "^native-code:.*'arm64-v8a'" })) { throw 'Architecture Android 64 bits absente.' }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($ApkPath)
try {
  $bundle = $archive.GetEntry('assets/index.android.bundle')
  if (-not $bundle -or $bundle.Length -eq 0) { throw 'Le code de l application manque dans l APK.' }
  if (-not $archive.GetEntry('assets/licenses/CestApp-MIT.txt')) { throw 'La licence CestApp manque dans l APK.' }
  $bundleSize = $bundle.Length
} finally { $archive.Dispose() }

$hash = (Get-FileHash -LiteralPath $ApkPath -Algorithm SHA256).Hash.ToLowerInvariant()
$report = [ordered]@{
  file = [System.IO.Path]::GetFileName($ApkPath)
  packageName = $config.expo.android.package
  versionName = $config.expo.version
  versionCode = $config.expo.android.versionCode
  abi = 'arm64-v8a'
  debuggable = $false
  embeddedBundleBytes = $bundleSize
  signatureVerified = $true
  savedKeystoreCertificateVerified = $savedCertificateVerified
  sameCertificateAsLocalDebug = $sameCertificate
  sha256 = $hash
}
[System.IO.File]::WriteAllText("$ApkPath.verification.json", ($report | ConvertTo-Json))
[System.IO.File]::WriteAllText("$ApkPath.sha256", "$hash  $([System.IO.Path]::GetFileName($ApkPath))`n")
Write-Output ($report | ConvertTo-Json)
