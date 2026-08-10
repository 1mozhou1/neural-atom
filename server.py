# 本地开发服务器：强制 no-cache（Chrome 对 python http.server 的启发式缓存会拿旧 JS，
# 让视觉改动的迭代"看起来没变化"——这里直接让所有响应带 Cache-Control: no-cache）
import os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def log_message(self, *args):
        pass  # 安静一点


if __name__ == '__main__':
    print('neural-atom server (no-cache, threading) @ http://localhost:8000  Ctrl+C 停止')
    # ThreadingHTTPServer：每个连接独立线程。单线程 TCPServer 会被一个挂起的浏览器连接
    # 卡死整台服务器（表现 = 占着 8000 端口但不响应，页面连状态条都加载不出来）
    with ThreadingHTTPServer(('', 8000), NoCacheHandler) as httpd:
        httpd.daemon_threads = True
        httpd.serve_forever()
