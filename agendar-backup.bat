@echo off
rem Agenda o backup diario (02:00) no Agendador de Tarefas do Windows.
cd /d "%~dp0"
schtasks /create /tn "Refrigeracao - Backup diario" /tr "node \"%~dp0scriptsackup.mjs\"" /sc daily /st 02:00 /f
if errorlevel 1 (echo Falha ao agendar. & pause & exit /b 1)
echo Backup agendado para todo dia as 02:00. Arquivos em %~dp0backups
pause
