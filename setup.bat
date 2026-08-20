@echo off
title Duplicate Guard Setup

cd /d "%~dp0"

echo.
echo ==========================================
echo        Duplicate Guard Setup
echo ==========================================
echo.

echo Checking Python...

python --version

if errorlevel 1 (
    echo.
    echo ERROR: Python is not installed or not available in PATH.
    echo Please install Python and try again.
    pause
    exit /b 1
)

echo.
echo Creating virtual environment...

python -m venv .venv

if errorlevel 1 (
    echo.
    echo ERROR: Could not create virtual environment.
    pause
    exit /b 1
)

echo.
echo Installing dependencies...

.venv\Scripts\python.exe -m pip install --upgrade pip

.venv\Scripts\python.exe -m pip install -r server\requirements.txt

if errorlevel 1 (
    echo.
    echo ERROR: Dependency installation failed.
    pause
    exit /b 1
)

echo.
echo ==========================================
echo        Setup completed successfully
echo ==========================================
echo.
echo You can now start Duplicate Guard.
echo.

pause