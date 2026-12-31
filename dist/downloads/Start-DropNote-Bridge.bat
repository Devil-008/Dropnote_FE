@echo off
title DropNote Remote Desktop Local Bridge
echo Starting DropNote Remote Desktop Local Bridge...
where python >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Python 3 was not found in PATH. Install Python 3 from python.org and re-run.
  pause
  exit /b 1
)
python "%~dp0dropnote_remote_bridge.py"
pause
