
@echo off
title AI Lyric Video Creator
cd /d "%~dp0"

:menu
cls
echo ==========================================
echo       AI LYRIC VIDEO CREATOR
echo ==========================================
echo.
echo [1] Start Website
echo [2] Start AI Engine - ComfyUI
echo [3] Start Everything
echo [4] Exit
echo.

set /p choice=Select an option:

if "%choice%"=="1" goto website
if "%choice%"=="2" goto comfy
if "%choice%"=="3" goto everything
if "%choice%"=="4" exit
goto menu

:website
call :startwebsite
pause
goto menu

:comfy
call :startcomfy
pause
goto menu

:everything
call :startwebsite
call :startcomfy
pause
goto menu

:startwebsite
echo Starting FastAPI Backend...

start "Lyric Video Backend" /D "%~dp0" "%~dp0venv\Scripts\python.exe" -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8765

timeout /t 3 /nobreak >nul

echo Starting React Frontend...

start "Lyric Video Frontend" /D "%~dp0frontend" cmd /k "set NODE_OPTIONS=--max-old-space-size=1536&& npm run dev"

timeout /t 5 /nobreak >nul

start "" "http://127.0.0.1:5173/"

echo Website startup requested.
exit /b

:startcomfy
echo Starting ComfyUI AI Engine...

set "COMFY=%LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Installs\ComfyUI\ComfyUI"
set "SHARED=%LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Shared"
set "CONFIG=%APPDATA%\Comfy Desktop\instance-model-paths\inst-1797790817816.yaml"

if not exist "%COMFY%\.venv\Scripts\python.exe" (
    echo ERROR: ComfyUI Python not found.
    exit /b 1
)

if not exist "%CONFIG%" (
    echo ERROR: ComfyUI configuration not found.
    exit /b 1
)

start "ComfyUI AI Engine" /D "%COMFY%" "%COMFY%\.venv\Scripts\python.exe" -s main.py --listen 127.0.0.1 --port 8188 --lowvram --extra-model-paths-config "%CONFIG%" --input-directory "%SHARED%\input" --output-directory "%SHARED%\output"

echo AI Engine startup requested.
exit /b
