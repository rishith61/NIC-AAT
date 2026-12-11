@echo off
rem Starts the React version of the NIC Lab at http://localhost:5173
cd /d "%~dp0"
if not exist node_modules call npm install
start "" http://localhost:5173
npm run dev
