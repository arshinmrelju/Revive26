@echo off
title Revive 26 Media Desk
echo.
echo  Phone uploads need this special Chrome window.
echo  It restarts Chrome once so the laptop can share its Wi-Fi address.
echo  Close every Chrome window now - pending guest photos stay saved.
echo.
pause
taskkill /IM chrome.exe /F /T >nul 2>&1
timeout /t 3 /nobreak >nul
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" (
  echo  Chrome was not found. Open your usual browser and tell the media team.
  pause
  exit /b 1
)
start "" "%CHROME%" --disable-features=WebRtcHideLocalIpsWithMdns --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --no-first-run --no-default-browser-check "https://jesusyouthplpy.web.app/media"
exit
