$ErrorActionPreference = 'Stop'
$portableJdkDirectory = Join-Path $PSScriptRoot '../tools/jdk17'
if (Test-Path -LiteralPath $portableJdkDirectory) {
  $portableJdk = Get-ChildItem -LiteralPath $portableJdkDirectory -Directory | Select-Object -First 1
  if ($portableJdk) { $env:JAVA_HOME = $portableJdk.FullName }
}
if (-not $env:JAVA_HOME -or -not (Test-Path -LiteralPath (Join-Path $env:JAVA_HOME 'bin/java.exe'))) {
  throw 'Configurez JAVA_HOME vers un JDK 17. Voir docs/development.md.'
}
if (-not $env:ANDROID_HOME) {
  $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk'
}
if (-not (Test-Path -LiteralPath $env:ANDROID_HOME)) {
  throw 'Installez le SDK avec Android Studio ou configurez ANDROID_HOME.'
}
$env:NODE_ENV = 'development'
$env:EXPO_NO_TELEMETRY = '1'
$npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npmCommand) { throw 'Installez Node.js et npm avant de lancer le projet.' }

function Invoke-ProjectNpm {
  param([string[]] $NpmArguments)
  & $npmCommand.Source @NpmArguments
  if ($LASTEXITCODE -ne 0) { throw "La commande npm a échoué (code $LASTEXITCODE)." }
}

Push-Location $PSScriptRoot
try {
  if (-not (Test-Path -LiteralPath 'node_modules/expo/bin/cli')) {
    Invoke-ProjectNpm -NpmArguments @('ci', '--legacy-peer-deps')
  }
  Invoke-ProjectNpm -NpmArguments @('exec', '--', 'expo', 'run:android', '--no-install')
} finally {
  Pop-Location
}
