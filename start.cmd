@echo off
rem neural-atom 全息探索 启动脚本：本地服务器（摄像头需要 localhost） + 打开浏览器
cd /d %~dp0
where python >nul 2>nul
if errorlevel 1 (
  echo [警告] 未找到 python，无法起本地服务器。摄像头手势用不了。
  echo 可以改用文件方式打开 index.html（纯星云动画，无手势）。
  start "" "%~dp0index.html"
  exit /b 1
)
echo 启动本地服务器 http://localhost:8000 ...（Ctrl+C 停止）
start "" "http://localhost:8000"
python server.py
