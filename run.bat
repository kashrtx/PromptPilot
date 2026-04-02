@echo off
setlocal

cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo Python was not found.
  echo Please install Python and then try again.
  pause
  exit /b 1
)

echo Launching PromptPilot at http://localhost:5500
start "" http://localhost:5500
python -m http.server 5500
