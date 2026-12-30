"""Stand-in for /sync: prints what the Shortcut sent. CI only."""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer


class H(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        print("REQUEST", self.path, "auth=" + self.headers.get("Authorization", ""), body[:3000], flush=True)
        out = json.dumps({"ok": True, "home_tz": "America/New_York"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)


HTTPServer(("127.0.0.1", 8000), H).serve_forever()
