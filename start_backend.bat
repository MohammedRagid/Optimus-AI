@echo off
echo ============================================
echo  ResolveAI Backend Startup
echo ============================================

cd /d "%~dp0"

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found. Install Python 3.11+ from https://python.org
    pause
    exit /b 1
)

REM Install dependencies if needed
echo Installing backend dependencies...
pip install -r backend\requirements.txt --quiet

if errorlevel 1 (
    echo ERROR: Failed to install dependencies.
    pause
    exit /b 1
)

echo.
echo Starting backend on http://localhost:8000
echo Press Ctrl+C to stop.
echo.

python -m uvicorn backend.main:app --reload --port 8000

pause
