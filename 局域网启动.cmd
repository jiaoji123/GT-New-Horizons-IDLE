@echo off
cd /d "%~dp0"
echo Host: http://localhost:3400
if exist "node_modules\vite\bin\vite.js" (
  node "node_modules\vite\bin\vite.js" --host 0.0.0.0 --port 3400 --strictPort
) else (
  echo Please run npm install in this folder first.
)
pause
