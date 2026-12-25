# Balance sim farm server: serves the game with a test runner injected, and saves what the runner posts.
# usage: python3 tests/farm/serve.py <port> <out dir>   (run from the repo root)
import http.server, os, sys, functools
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.dirname(os.path.abspath(__file__))
PORT, OUT = int(sys.argv[1]), os.path.abspath(sys.argv[2])
os.makedirs(OUT, exist_ok=True)

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/__run.html":
            html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
            html = html.replace("</body>", '<script src="/__runner.js"></script></body>')
            return self._send(html.encode(), "text/html")
        if path == "/__runner.js":
            return self._send(open(os.path.join(HERE, "runner.js"), "rb").read(), "application/javascript")
        return super().do_GET()
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(n)
        name = os.path.basename(self.path.split("?")[0]) or "result"
        with open(os.path.join(OUT, name + ".json"), "wb") as f: f.write(body)
        self._send(b"ok", "text/plain")
    def _send(self, data, kind):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
