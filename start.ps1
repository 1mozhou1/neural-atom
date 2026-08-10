# neural-atom 全息探索 启动脚本：本地服务器（摄像头需要 localhost） + 打开浏览器
Set-Location $PSScriptRoot

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  Write-Host "[警告] 未找到 python，无法起本地服务器。摄像头手势用不了。" -ForegroundColor Yellow
  Write-Host "可以改用文件方式打开 index.html（纯星云动画，无手势）。"
  Start-Process "$PSScriptRoot\index.html"
  exit 1
}

Write-Host "启动本地服务器 http://localhost:8000 ...（Ctrl+C 停止）"
Start-Process "http://localhost:8000"
python server.py
