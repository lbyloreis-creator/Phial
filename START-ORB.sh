#!/usr/bin/env bash
set -e

if [ ! -d "node_modules" ]; then
  npm install
fi

npx vite build --base=./

if [ ! -d "electron/node_modules" ]; then
  npm --prefix electron install
fi

npm --prefix electron start
