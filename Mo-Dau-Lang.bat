@echo off
rem Nhap dup de mo may chu Mindstead va vao thang Dau Lang 1v1.
rem Ghi chu: file nay co the bi luu kieu xuong dong LF, nen KHONG dung nhan
rem (goto/call :nhan), vi cmd tim nhan sai voi file LF va dong cua so ngay.
rem Chay lai trong "cmd /k" de cua so KHONG tu dong khi co loi.
if not defined MINDSTEAD_KEEP (
  set "MINDSTEAD_KEEP=1"
  cmd /k "%~f0"
  exit /b
)
setlocal
rem Tim thu muc tro choi: canh file nay, hoac thu muc goc neu file duoc chep ra Desktop.
set "ROOT=%~dp0"
if not exist "%ROOT%package.json" set "ROOT=F:\Mindstead\mindstead\"
if not exist "%ROOT%package.json" (
  echo.
  echo  KHONG TIM THAY thu muc tro choi Mindstead.
  echo  Hay nhap dup file Mo-Dau-Lang nam trong thu muc tro choi.
  echo.
  pause
  exit
)
cd /d "%ROOT%"
title Mindstead - Dau Lang 1v1
if "%PORT%"=="" set "PORT=8080"
set "URL=http://localhost:%PORT%/duel.html"
set "ACTION=START"

rem 1. May chu da chay san: hoi nguoi choi muon lam gi.
netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul 2>&1
if not errorlevel 1 (
  echo.
  echo  May chu DA CHAY SAN tren cong %PORT% ^(chay o cua so khac hoac chay ngam^).
  echo.
  echo    [M] Mo game trong trinh duyet
  echo    [R] Khoi dong lai may chu ^(tat roi bat lai o cua so nay^)
  echo    [T] Tat may chu
  echo.
  choice /c MRT /n /m "Chon M, R hoac T: "
  if errorlevel 3 (
    set "ACTION=T"
  ) else if errorlevel 2 (
    set "ACTION=R"
  ) else (
    set "ACTION=M"
  )
)

if "%ACTION%"=="T" (
  call "%ROOT%Tat-May-Chu.bat"
  exit
)

if "%ACTION%"=="M" (
  echo Dang mo %URL% ...
  start "" "%URL%"
  timeout /t 2 >nul
  exit
)

if "%ACTION%"=="R" (
  for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do taskkill /PID %%p /T /F
  timeout /t 2 /nobreak >nul
)
if "%ACTION%"=="R" (
  netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul 2>&1
  if not errorlevel 1 (
    echo.
    echo  KHONG TAT DUOC may chu cu. Bam chuot phai vao file nay, chon "Run as administrator".
    echo.
    pause
    exit
  )
)

rem 2. Can Node.js.
where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo  KHONG TIM THAY Node.js tren may nay.
  echo  Hay cai Node.js ban 20 tro len tai https://nodejs.org roi nhap dup lai file nay.
  echo.
  pause
  exit
)

rem 3. Cai thu vien lan dau neu thieu.
if not exist "node_modules\ws" (
  echo Dang cai thu vien lan dau, npm install ...
  call npm install
)
if not exist "node_modules\ws" (
  echo.
  echo  Cai thu vien that bai. Kiem tra ket noi mang roi thu lai.
  echo.
  pause
  exit
)

echo.
echo  ==============================================
echo    Mindstead dang khoi dong tren cong %PORT%
echo    Trinh duyet se tu mo: %URL%
echo    GIU CUA SO NAY MO khi dang choi.
echo    Dong cua so nay, hoac Ctrl+C, de tat may chu.
echo  ==============================================
echo.

rem 4. Cho may chu san sang roi tu mo trinh duyet, chay ngam.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 90;$i++){try{Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%URL%' | Out-Null; Start-Process '%URL%'; break}catch{Start-Sleep -Milliseconds 500}}"

rem 5. Chay may chu o cua so nay.
node server/index.mjs
echo.
echo  May chu da dung. Neu co loi, xem dong bao loi o tren.
echo  Nhap dup Mo-Dau-Lang lan nua de bat lai, hoac dong cua so nay.
