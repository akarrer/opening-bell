@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo. & echo Node.js isn't installed yet. Install version 24 from https://nodejs.org, then double-click this again. & echo. & pause & exit /b 1)
if not exist scripts\start-local.cjs (echo. & echo Unzip the whole folder first: right-click the ZIP and choose Extract All. & echo. & pause & exit /b 1)
node scripts\start-local.cjs
pause
