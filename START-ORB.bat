@echo off
title Phial Floating Orb Launcher
echo Setting up Phial floating orb (free, local)...

if not exist node_modules (
  echo Installing app packages...
  call npm install
)

echo Building Phial...
call npx vite build --base=./

if not exist electron\node_modules (
  echo Installing free Electron desktop runtime...
  call npm --prefix electron install
)

echo Launching floating glass orb...
start "" npm --prefix electron start
