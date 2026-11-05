$ErrorActionPreference = 'Stop'
$runtimeNodeDirectory = Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/node'
$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$nodeExecutable = if ($nodeCommand) { $nodeCommand.Source } else { Join-Path $runtimeNodeDirectory 'bin/node.exe' }
if (-not (Test-Path -LiteralPath $nodeExecutable)) {
  throw 'Installez Node.js et npm avant de lancer le projet.'
}
$env:PATH = "$(Split-Path $nodeExecutable);$env:PATH"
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
$pnpmCli = Join-Path $runtimeNodeDirectory 'node_modules/pnpm/bin/pnpm.cjs'

function Invoke-ProjectNpm {
  param([string[]] $NpmArguments)
  if ($npmCommand) {
    & $npmCommand.Source @NpmArguments
  } elseif (Test-Path -LiteralPath $pnpmCli) {
    & $nodeExecutable $pnpmCli dlx npm@11 @NpmArguments
  } else {
    throw 'Installez npm avant de lancer le projet.'
  }
  if ($LASTEXITCODE -ne 0) { throw "La commande npm a échoué (code $LASTEXITCODE)." }
}

Push-Location $PSScriptRoot
try {
  if (-not (Test-Path -LiteralPath 'node_modules/expo/bin/cli')) {
    Invoke-ProjectNpm -NpmArguments @('ci')
  }
  Invoke-ProjectNpm -NpmArguments @('exec', '--', 'expo', 'run:android', '--no-install')
} finally {
  Pop-Location
}
