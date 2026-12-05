@echo off
rem Inicia o Sistema de Refrigeracao: banco + API + web, e abre o navegador.
chcp 65001 >nul
cd /d "%~dp0"
title Sistema de Refrigeracao - iniciando

where node >nul 2>nul || (echo [ERRO] Node.js nao encontrado. Instale em https://nodejs.org & pause & exit /b 1)
where pnpm >nul 2>nul || (echo Instalando pnpm... & call npm i -g pnpm || (pause & exit /b 1))

if not exist node_modules (
  echo [1/5] Instalando dependencias - so na primeira vez...
  call pnpm install || (pause & exit /b 1)
) else echo [1/5] Dependencias ok.

echo [2/5] Configuracao...
node scripts\preparar-env.mjs || (pause & exit /b 1)

echo [3/5] Subindo o banco de dados...
call pnpm db:local || (echo [ERRO] Falha ao subir o banco. & pause & exit /b 1)

echo [4/5] Atualizando o banco...
call pnpm --filter @refrigeracao/api prisma:deploy || (pause & exit /b 1)
call pnpm db:seed || (pause & exit /b 1)

echo [5/5] Iniciando API e site (janela "Servidor - Refrigeracao")...
start "Servidor - Refrigeracao" cmd /k pnpm dev

echo Aguardando o site ficar pronto...
:espera
timeout /t 3 /nobreak >nul
curl -s -o nul http://localhost:3000/login || goto espera
curl -s -o nul http://localhost:3333/docs || goto espera

start "" http://localhost:3000
echo.
echo Pronto! Site: http://localhost:3000   API: http://localhost:3333/docs
echo Para encerrar, rode parar.bat (ou feche a janela do servidor).
timeout /t 10 >nul
