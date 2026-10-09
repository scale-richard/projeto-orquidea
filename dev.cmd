@echo off
rem Sobe a API falsa e o Vite em janelas proprias, que sobrevivem a quem as abriu.
rem NODE_ENV e limpo de proposito: com ele em production o Vite roda o servidor
rem de desenvolvimento se declarando producao, e o dossie nao carrega sozinho.
set "NODE_ENV="
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0"
start "Orquidea API"  /min cmd /k node scripts/api-local.js
start "Orquidea Vite" /min cmd /k npx vite --port 8765
timeout /t 5 >nul
start http://localhost:8765/host
