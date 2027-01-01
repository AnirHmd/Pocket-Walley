@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0construire_apk.ps1"
set "build_exit=%errorlevel%"
if not "%build_exit%"=="0" (
  echo.
  echo La compilation a echoue. Consultez le message ci-dessus.
) else (
  echo.
  echo Le fichier APK est disponible dans le dossier APK a cote de Pocket Walley.
)
pause
exit /b %build_exit%
