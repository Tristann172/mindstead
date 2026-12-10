@echo off
rem Nhap dup de luyen bo nao danh nhau cho 4 loi danh cua Dau Truong Co Vat (Dam boc, Vat, Kiem, Cung).
rem Moi loi danh luyen 200 tran roi cham diem; mat khoang 15-40 phut tuy may.
rem Khong dung nhan (goto/call :nhan) vi file co the bi luu kieu xuong dong LF.
if not defined MINDSTEAD_KEEP (
  set "MINDSTEAD_KEEP=1"
  cmd /k "%~f0"
  exit /b
)
setlocal
set "ROOT=%~dp0"
if not exist "%ROOT%package.json" set "ROOT=F:\Mindstead\mindstead\"
cd /d "%ROOT%"
title Mindstead - Luyen nao Dau Truong
where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo  KHONG TIM THAY Node.js. Cai Node.js ban 20 tro len tai https://nodejs.org roi thu lai.
  echo.
  pause
  exit
)
echo.
echo  Dang luyen nao danh nhau. GIU CUA SO NAY MO cho toi khi xong.
echo  Luyen xong, khoi dong lai may chu de dung nao moi.
echo.
node tools/arena-train.mjs --style all --matches 200
echo.
echo  Xong. Nhap dup lan nua de luyen them (nao hoc tiep tu lan truoc).
