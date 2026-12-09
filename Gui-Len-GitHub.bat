@echo off
rem Nhap dup de luu moi thay doi va gui len GitHub (nhanh collab).
rem Tin nhan co "[sim]" nen GitHub se tu chay thu 200 ngay (so voi ban cu).
rem Khong dung nhan (goto/call :nhan) de chay dung ca khi file luu kieu xuong dong LF.
setlocal
set "ROOT=%~dp0"
if not exist "%ROOT%package.json" set "ROOT=F:\Mindstead\mindstead\"
cd /d "%ROOT%"
title Mindstead - Gui len GitHub

echo Dang chuyen sang nhanh collab ...
git checkout collab
echo.
echo Dang luu cac thay doi ...
git add -A
git commit -m "Thung Lung can bang, lua xom Dong/Tay, Dau Lang 1v1, nut mo/tat may chu, Dau Truong Co Vat [sim] [nao]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
echo.
echo Dang gui len GitHub ...
git push origin collab
if errorlevel 1 (
  echo.
  echo Gui lan 1 khong duoc, thu lay ban moi tu GitHub roi gui lai ...
  git pull --no-rebase --no-edit origin collab
  git push origin collab
)
if errorlevel 1 (
  echo.
  echo  CHUA GUI DUOC. Chup man hinh cua so nay gui cho claude.
) else (
  echo.
  echo  DA GUI XONG. GitHub dang bat dau chay thu 200 ngay ^(khoang 5-6 tieng^)
  echo  va luyen nao Dau Truong ^(khoang 1-2 tieng, ket qua o muc "nao-dau-truong"^).
  echo  Xem o: https://github.com/Tristann172/mindstead/actions
)
echo.
pause
exit /b 0
