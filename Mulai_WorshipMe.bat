@echo off
TITLE GENDEV WORSHIPME - Server Ibadah Gereja
color 0B
echo ========================================================
echo   GENDEV WORSHIPME - Menyalakan Server & Aplikasi...
echo ========================================================
echo.
echo Memulai server lokal di port 3000 dan membuka browser...
echo.
start "" http://127.0.0.1:3000
npm run dev
pause
