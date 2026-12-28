@echo off
setlocal
chcp 65001 >nul
title HULLFALL - test gry
cd /d "%~dp0" || goto blad
node scripts\testuj-gre.mjs
if errorlevel 1 goto blad
exit /b 0

:blad
echo.
pause
exit /b 1
