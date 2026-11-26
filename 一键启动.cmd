@echo off
cd /d "%~dp0"
set "VITE=node_modules\vite\bin\vite.js"
if not exist "%VITE%" (
  echo Please run npm install in this folder first.
  pause
  exit /b 1
)
node "%VITE%" --host 127.0.0.1 --port 3400 --strictPort
if errorlevel 1 (
  echo Startup failed on port 3400. Trying http://127.0.0.1:5174/
  node "%VITE%" --host 127.0.0.1 --port 5174 --strictPort
)
pause
