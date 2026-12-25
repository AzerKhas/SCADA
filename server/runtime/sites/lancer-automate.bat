@echo off
title Simulateur automate (Modbus TCP 5020, RTU 5021)
rem Lance le simulateur de l'automate Sidi Jdidi. Fermer cette fenetre arrete le simulateur.
cd /d "%~dp0..\.."
node runtime\sites\simulateur-automate.js 5020 5021
echo.
echo Le simulateur s'est arrete (code %errorlevel%).
pause
