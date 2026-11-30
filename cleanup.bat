@echo off
title Project Cleanup - Remove Downloaded Components

echo ========================================================
echo  Cleaning up downloaded models, binaries, and packages
echo ========================================================

if exist "models" (
    echo [1/6] Removing models directory...
    rmdir /s /q "models"
)
if exist "app\models" (
    echo [1/6] Removing app\models directory...
    rmdir /s /q "app\models"
)

if exist "bin" (
    echo [2/6] Removing bin directory...
    rmdir /s /q "bin"
)
if exist "app\bin" (
    echo [2/6] Removing app\bin directory...
    rmdir /s /q "app\bin"
)

if exist "node_modules" (
    echo [3/6] Removing root node_modules...
    rmdir /s /q "node_modules"
)
if exist "app\node_modules" (
    echo [3/6] Removing app\node_modules...
    rmdir /s /q "app\node_modules"
)

if exist "venv" (
    echo [4/6] Removing Python venv...
    rmdir /s /q "venv"
)

echo [5/6] Removing lockfiles and temporary artifacts...
if exist "package-lock.json" del /f /q "package-lock.json"
if exist "app\package-lock.json" del /f /q "app\package-lock.json"
if exist "test.wav" del /f /q "test.wav"
if exist "NULL" del /f /q "NULL"
if exist "hugging_face_toked_exp_readonly.txt" del /f /q "hugging_face_toked_exp_readonly.txt"

echo.
echo [DONE] All third-party packages, binaries, and models removed.
pause
