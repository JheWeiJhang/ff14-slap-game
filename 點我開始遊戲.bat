@echo off
chcp 65001 >nul
title FF14 惡搞賞巴掌大賽

echo.
echo =====================================
echo       FF14 惡搞賞巴掌大賽
echo =====================================
echo.
echo 正在啟動遊戲，請稍候...
echo.

if not exist "%~dp0index.html" (
    echo 找不到遊戲檔案 index.html！
    echo 請確認所有遊戲檔案都在同一個資料夾。
    pause
    exit /b
)

start "" "%~dp0index.html"
exit