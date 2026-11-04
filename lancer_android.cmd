@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0lancer_android.ps1"
set "launch_exit=%errorlevel%"
if not "%launch_exit%"=="0" (
  echo.
  echo Le lancement a echoue. Le message ci-dessus indique la cause.
  pause
)
exit /b %launch_exit%
