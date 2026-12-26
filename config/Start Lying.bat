@echo off
if not exist "%~dp0data" mkdir "%~dp0data"
start "" "%~dp0firefox\firefox.exe" -profile "%~dp0data"
