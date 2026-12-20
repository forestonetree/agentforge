@echo off
setlocal
title AgentForge
cd /d "%~dp0"

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "BACKEND=%ROOT%\backend"
set "VENV=%ROOT%\.venv"
if not defined PORT set "PORT=8000"

echo ============================================
echo   AgentForge - local server
echo   Project: %ROOT%
echo ============================================
echo.

if not exist "%BACKEND%\app\main.py" (
    echo [ERROR] backend\app\main.py not found.
    echo Please put start.bat in the project root folder
    echo ^(the one that contains backend, frontend, README.md^).
    goto end
)

set "PY="
py -3 -c "import sys" >nul 2>&1
if not errorlevel 1 set "PY=py -3"
if not defined PY (
    python -c "import sys" >nul 2>&1
    if not errorlevel 1 set "PY=python"
)
if not defined PY (
    echo [ERROR] Python not found.
    echo.
    echo   1. Download Python 3.10+ : https://www.python.org/downloads/
    echo   2. During setup, CHECK "Add python.exe to PATH"
    echo   3. Close this window, open start.bat again
    goto end
)
for /f "delims=" %%v in ('%PY% -V 2^>^&1') do echo [OK] Found %%v

if not exist "%VENV%\Scripts\python.exe" (
    echo [1/3] Creating virtual environment ...
    %PY% -m venv "%VENV%"
    if not exist "%VENV%\Scripts\python.exe" (
        echo [ERROR] Failed to create virtual environment.
        goto end
    )
) else (
    echo [1/3] Virtual environment ready
)

echo [2/3] Installing backend dependencies ^(first run takes 1-2 min^) ...
"%VENV%\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r "%BACKEND%\requirements.txt"
if errorlevel 1 (
    echo [ERROR] Dependency install failed. Check your network, then run start.bat again.
    goto end
)

if not exist "%ROOT%\frontend\dist\index.html" (
    echo [3/3] Frontend build missing, building now ...
    where npm >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] frontend\dist is missing and npm was not found.
        echo Install Node.js 18+ from https://nodejs.org then run start.bat again.
        goto end
    )
    pushd "%ROOT%\frontend"
    call npm install
    call npm run build
    popd
    if not exist "%ROOT%\frontend\dist\index.html" (
        echo [ERROR] Frontend build failed.
        goto end
    )
) else (
    echo [3/3] Frontend assets ready
)

echo.
echo ============================================
echo   Open in browser:  http://127.0.0.1:%PORT%
echo   API docs:         http://127.0.0.1:%PORT%/docs
echo   Press Ctrl+C to stop the server.
echo ============================================
echo.

"%VENV%\Scripts\python.exe" -m uvicorn app.main:app --app-dir "%BACKEND%" --host 127.0.0.1 --port %PORT%

:end
echo.
echo Press any key to close this window.
pause >nul
endlocal
