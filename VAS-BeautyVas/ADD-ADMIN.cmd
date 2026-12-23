@echo off
call "%~dp0START.cmd" --add-admin
if not errorlevel 1 pause
