# -*- coding: utf-8 -*-
"""项目的本地静态服务器（不缓存版）。

    python -I serve.py            # 默认 8778，只监听 127.0.0.1
    python -I serve.py 9000

为什么不直接用 `python -m http.server`：
它不发 Cache-Control，浏览器于是按启发式规则自己决定缓存多久。
对**正在改**的教程这是个坑——改完 `app/*.js` 或 `app/tutorial.css` 之后刷新页面，
HTML 是新的、脚本和样式却还是旧的，表现成「我明明改了，页面没变」。
给每个响应加上 no-store 就没有这个问题了。

读者只是阅读的话，用哪个都行；**动手改教程的话用这个。**
"""
import sys
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        # 只报非 2xx，否则刷一次页面刷屏几十行
        try:
            code = int(args[1])
        except (IndexError, ValueError):
            code = 0
        if code and code >= 300:
            super().log_message(fmt, *args)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8778
    root = os.path.dirname(os.path.abspath(__file__))
    handler = partial(NoCacheHandler, directory=root)
    srv = ThreadingHTTPServer(("127.0.0.1", port), handler)
    print("项目根目录：%s" % root)
    print("教程首页：  http://127.0.0.1:%d/tutorial/" % port)
    print("已关闭缓存（改了 app/ 下的文件，普通刷新就能看到）。Ctrl-C 停止。")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")


if __name__ == "__main__":
    main()
