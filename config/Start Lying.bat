@echo off
title Lying
if not exist "%~dp0firefox\firefox.exe" goto missing
if not exist "%~dp0data" mkdir "%~dp0data"
start "" "%~dp0firefox\firefox.exe" -profile "%~dp0data"
exit /b
:missing
echo.
echo  This folder does not have the whole browser in it.
echo.
echo  If you opened this from inside a zip: right-click the zip, choose Extract All,
echo  then open Start Lying from the extracted folder.
echo.
pause
