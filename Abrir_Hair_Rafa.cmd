@echo off
cd /d "%~dp0"
set "HAIR_RAFA_OPEN_BROWSER=1"
node build.mjs
if errorlevel 1 (
  pause
  exit /b 1
)
node app.js
if errorlevel 1 pause
