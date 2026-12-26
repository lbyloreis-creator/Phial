@echo off
title Phial Floating Orb Launcher
cd /d "%~dp0"
echo Setting up Phial floating orb (free, local)...

if not exist node_modules\.bin\vite.cmd (
  echo Installing app packages...
  call npm install --legacy-peer-deps
  if errorlevel 1 (
    echo.
    echo Package install failed. Scroll up to see the error above.
    pause
    exit /b 1
  )
)

echo Building Phial...
call npx --no-install vite build --base=./
if errorlevel 1 (
  echo.
  echo Build failed. Scroll up to see the error above.
  pause
  exit /b 1
)

if not exist electron\node_modules\.bin\electron.cmd (
  echo Installing free Electron desktop runtime...
  call npm --prefix electron install --legacy-peer-deps
  if errorlevel 1 (
    echo.
    echo Electron install failed. Scroll up to see the error above.
    pause
    exit /b 1
  )
)

if not exist electron\node_modules\electron\dist\electron.exe (
  echo Downloading Electron desktop binary...
  call node electron\node_modules\electron\install.js
  if errorlevel 1 (
    echo.
    echo Electron binary download failed. Scroll up to see the error above.
    pause
    exit /b 1
  )
)

echo Launching floating glass orb...
start "" cmd /c "npm --prefix electron start"
