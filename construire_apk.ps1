$ErrorActionPreference = 'Stop'
$runtimeDirectory = Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/node'
$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$nodeExecutable = if ($nodeCommand) { $nodeCommand.Source } else { Join-Path $runtimeDirectory 'bin/node.exe' }
if (-not (Test-Path -LiteralPath $nodeExecutable)) { throw 'Installez Node.js et npm.' }
$env:PATH = "$(Split-Path $nodeExecutable);$env:PATH"
$jdkDirectory = Join-Path $PSScriptRoot '../tools/jdk17'
if (Test-Path -LiteralPath $jdkDirectory) {
  $jdk = Get-ChildItem -LiteralPath $jdkDirectory -Directory | Select-Object -First 1
  if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
}
if (-not $env:JAVA_HOME) { throw 'Configurez JAVA_HOME vers un JDK 17.' }
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
if (-not (Test-Path -LiteralPath $env:ANDROID_HOME)) { throw 'Installez le SDK Android.' }
$env:NODE_ENV = 'production'
$env:EXPO_NO_TELEMETRY = '1'
$env:EXPO_PUBLIC_SCREENSHOTS = '0'

function Invoke-ProjectNpm {
  param([string[]] $NpmArguments)
  $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if ($npmCommand) {
    & $npmCommand.Source @NpmArguments
  } else {
    $pnpmCli = Join-Path $runtimeDirectory 'node_modules/pnpm/bin/pnpm.cjs'
    if (-not (Test-Path -LiteralPath $pnpmCli)) { throw 'Installez npm.' }
    & $nodeExecutable $pnpmCli dlx npm@11 @NpmArguments
  }
  if ($LASTEXITCODE -ne 0) { throw "La commande npm a echoue (code $LASTEXITCODE)." }
}

Push-Location $PSScriptRoot
try {
  if (-not (Test-Path -LiteralPath 'node_modules/expo/bin/cli')) {
    Invoke-ProjectNpm -NpmArguments @('ci', '--include=dev')
  }
  if (-not (Test-Path -LiteralPath 'android/gradlew.bat')) {
    Invoke-ProjectNpm -NpmArguments @('exec', '--', 'expo', 'prebuild', '--platform', 'android', '--no-install')
  }

  $signingDirectory = Join-Path $PSScriptRoot 'local-signing'
  New-Item -ItemType Directory -Force -Path $signingDirectory | Out-Null
  $signingBackup = Join-Path $signingDirectory 'mes-recus.keystore'
  $nativeKeystore = Join-Path $PSScriptRoot 'android/app/debug.keystore'
  if (Test-Path -LiteralPath $signingBackup) {
    Copy-Item -LiteralPath $signingBackup -Destination $nativeKeystore -Force
  } else {
    Copy-Item -LiteralPath $nativeKeystore -Destination $signingBackup
  }

  $licenseDirectory = Join-Path $PSScriptRoot 'android/app/src/main/assets/licenses'
  New-Item -ItemType Directory -Force -Path $licenseDirectory | Out-Null
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'LICENSE') -Destination (Join-Path $licenseDirectory 'CestApp-MIT.txt') -Force

  $config = Get-Content -LiteralPath 'app.json' -Raw | ConvertFrom-Json
  $version = $config.expo.version
  $versionCode = [int]$config.expo.android.versionCode
  $gradleFile = Join-Path $PSScriptRoot 'android/app/build.gradle'
  $gradle = [System.IO.File]::ReadAllText($gradleFile)
  $gradle = [regex]::Replace($gradle, '(?m)^(\s*)versionCode\s+\d+', { param($match) $match.Groups[1].Value + 'versionCode ' + $versionCode })
  $gradle = [regex]::Replace($gradle, '(?m)^(\s*)versionName\s+"[^"]+"', { param($match) $match.Groups[1].Value + 'versionName "' + $version + '"' })
  [System.IO.File]::WriteAllText($gradleFile, $gradle, (New-Object System.Text.UTF8Encoding($false)))

  Push-Location 'android'
  try {
    & .\gradlew.bat app:assembleRelease --no-daemon --max-workers=2 -PreactNativeArchitectures=arm64-v8a
    if ($LASTEXITCODE -ne 0) { throw "La compilation Android a echoue (code $LASTEXITCODE)." }
  } finally { Pop-Location }

  $outputDirectory = Join-Path $PSScriptRoot '../APK'
  New-Item -ItemType Directory -Force -Path $outputDirectory | Out-Null
  $outputApk = Join-Path $outputDirectory "Mes-recus-$version-arm64.apk"
  Copy-Item -LiteralPath 'android/app/build/outputs/apk/release/app-release.apk' -Destination $outputApk -Force
  & (Join-Path $PSScriptRoot 'verifier_apk.ps1') -ApkPath $outputApk
  Write-Output "APK autonome : $([System.IO.Path]::GetFullPath($outputApk))"
} finally { Pop-Location }
