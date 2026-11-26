@echo off
cd /d "%~dp0"
call npm run verify:data
if errorlevel 1 goto failed
call npm run pack:portable
if errorlevel 1 goto failed
pause
exit /b 0
:failed
pause
exit /b 1
