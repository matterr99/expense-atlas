#!/usr/bin/env python3
"""
Expense Atlas — Local Wi-Fi Server (Linux/macOS)
Serves the built dist/ app on your LAN and enables 100% offline phone-to-desktop
QR transfer for Pago Móvil screenshots and receipt photos.
Usage: python3 serve-linux.py [port]
"""
import http.server
import json
import os
import socket
import sys
import time
import webbrowser
from pathlib import Path

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
DIST_DIR = Path(__file__).resolve().parent / "dist"
INBOX = []


def get_lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()


class AtlasHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST_DIR), **kwargs)

    def _send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/api/server-info":
            ip = get_lan_ip()
            self._send_json({"ip": ip, "port": PORT, "mobileUrl": f"http://{ip}:{PORT}/?mobileLocal=1"})
            return
        if path == "/api/inbox":
            self._send_json({"items": INBOX[-20:]})
            return
        super().do_GET()

    def do_POST(self):
        path = self.path.split("?")[0]
        if path == "/api/upload":
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 15 * 1024 * 1024:
                self._send_json({"ok": False, "error": "Invalid or oversized payload"}, status=413)
                return
            raw = self.rfile.read(length)
            try:
                data = json.loads(raw.decode("utf-8"))
                item = {
                    "id": f"wifi-{int(time.time() * 1000)}-{len(INBOX)}",
                    "name": data.get("name", "Phone Screenshot"),
                    "dataUrl": data.get("dataUrl", ""),
                }
                if item["dataUrl"]:
                    INBOX.append(item)
                    if len(INBOX) > 30:
                        del INBOX[:-30]
                self._send_json({"ok": True, "id": item["id"]})
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=400)
            return
        self.send_error(404)


if __name__ == "__main__":
    if not DIST_DIR.exists():
        print("dist/ folder not found. Run 'npm run build' first.")
        sys.exit(1)
    lan_ip = get_lan_ip()
    print(f"\n  Expense Atlas Local Wi-Fi Server")
    print(f"  Desktop: http://localhost:{PORT}")
    print(f"  Phone:   http://{lan_ip}:{PORT}/?mobileLocal=1\n")
    server = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), AtlasHandler)
    try:
        webbrowser.open(f"http://localhost:{PORT}")
    except Exception:
        pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
