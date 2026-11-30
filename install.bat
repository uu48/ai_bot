@echo off
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo [ОШИБКА] Node.js не найден в системе! Установите Node.js и повторите запуск.
    pause
    exit /b 1
)

chcp 65001 > nul
node install.js
set "ERR=%errorlevel%"
chcp 1251 > nul

if not "%ERR%"=="0" (
    echo.
    echo Установка прервана из-за ошибки.
    pause
    exit /b 1
)

echo.
echo [УСПЕХ] Все компоненты готовы. Для запуска выполните run.bat
pause
