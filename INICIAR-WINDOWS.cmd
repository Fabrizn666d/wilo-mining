@echo off
setlocal
title Wilo Mining 1.0 - Vista previa
pushd "%~dp0" || exit /b 1
where node >nul 2>&1
if errorlevel 1 goto falta_node
node -e "if (Number(process.versions.node.split('.')[0]) < 24) process.exit(1)"
if errorlevel 1 goto falta_node
if exist "dist\server\index.js" goto iniciar
echo Preparando la primera compilacion. Se necesita acceso a internet.
call npm.cmd ci
if errorlevel 1 goto fallo
call npm.cmd run build
if errorlevel 1 goto fallo
:iniciar
echo.
echo Wilo Mining 1.0 - Cerro Ambar
echo Cuando veas "Vista previa en 4173", abre http://127.0.0.1:4173/
echo Manten esta ventana abierta. Para terminar, pulsa Ctrl+C.
echo La base de prueba del servidor se reinicia al cerrar.
echo.
node server\preview.js --port 4173
if errorlevel 1 goto fallo
popd
exit /b 0
:falta_node
echo Instala Node.js 24 desde https://nodejs.org/ y vuelve a abrir este archivo.
goto terminar
:fallo
echo No se pudo iniciar la demo. Revisa los mensajes anteriores y README.md.
:terminar
pause
popd
exit /b 1
