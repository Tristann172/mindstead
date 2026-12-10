@echo off
rem Nhap dup de tat may chu Mindstead (dang chay o cong 8080 hoac PORT).
rem Khong dung nhan (goto/call :nhan) de chay dung ca khi file luu kieu xuong dong LF.
setlocal
set "ROOT=%~dp0"
if not exist "%ROOT%package.json" set "ROOT=F:\Mindstead\mindstead\"
cd /d "%ROOT%"
title Mindstead - Tat may chu
if "%PORT%"=="" set "PORT=8080"

set "FOUND="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do (
  set "FOUND=1"
  echo Dang tat may chu ^(tien trinh %%p^) tren cong %PORT% ...
  taskkill /PID %%p /T /F
)

if not defined FOUND (
  echo.
  echo  Khong co may chu nao dang chay tren cong %PORT%.
)

if defined FOUND (
  timeout /t 2 /nobreak >nul
  netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul 2>&1
  if errorlevel 1 (
    echo.
    echo  DA TAT MAY CHU.
  ) else (
    echo.
    echo  CHUA TAT DUOC. May chu co the dang chay bang quyen Admin.
    echo  Bam chuot phai vao Tat-May-Chu, chon "Run as administrator".
  )
)

echo.
echo Muon bat lai: nhap dup Mo-Dau-Lang
echo.
pause
exit /b 0
