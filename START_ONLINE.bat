
@echo off
title AI Lyric Video Creator - Online Launcher
cd /d "%~dp0"

echo ==========================================
echo       AI LYRIC VIDEO CREATOR
echo          ONLINE LAUNCHER
echo ==========================================

if not exist "venv\Scripts\python.exe" goto failed
if not exist "Caddyfile" goto failed
if not exist "frontend\dist\index.html" goto failed

where caddy >nul 2>&1
if errorlevel 1 goto failed

where ngrok >nul 2>&1
if errorlevel 1 goto failed

caddy validate --config Caddyfile --adapter caddyfile
if errorlevel 1 goto failed

echo Starting FastAPI Backend...
start "AI Lyric - Backend" cmd /k "venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8765"

timeout /t 8 /nobreak >nul

curl.exe -fsS --max-time 10 http://127.0.0.1:8765/api/projects -o NUL
if errorlevel 1 goto failed

echo Starting Caddy Server...
start "AI Lyric - Caddy" cmd /k "caddy run --config Caddyfile --adapter caddyfile"

timeout /t 4 /nobreak >nul

echo Checking password protection...

for %%P in (/ /api/projects) do (
    curl.exe -sS --max-time 10 -o NUL -w "%%{http_code}" -H "Host: test.ngrok-free.dev" http://127.0.0.1:8080%%P > "%TEMP%\lyric-auth-check.txt"
    findstr /x "401" "%TEMP%\lyric-auth-check.txt" >nul
    if errorlevel 1 goto failed
)

echo Starting Ngrok Tunnel...
start "AI Lyric - Online Tunnel" cmd /k "ngrok http 127.0.0.1:8080 --region in --inspect=false"

echo ==========================================
echo Open the Forwarding URL in Ngrok window.
echo Keep all three server windows running.
echo ==========================================
pause
exit /b 0

:failed
echo Startup or security check failed.
echo Check the server windows before retrying.
pause
exit /b 1
