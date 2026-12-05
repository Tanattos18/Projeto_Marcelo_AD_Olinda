@echo off
rem Encerra API, site e banco do Sistema de Refrigeracao.
cd /d "%~dp0"
taskkill /fi "WINDOWTITLE eq Servidor - Refrigeracao*" /t /f >nul 2>nul
for %%p in (3000 3333) do (
  for /f "tokens=5" %%i in ('netstat -ano ^| findstr /r /c:":%%p .*LISTENING"') do taskkill /pid %%i /t /f >nul 2>nul
)
call pnpm db:stop
echo Sistema encerrado.
timeout /t 3 >nul
