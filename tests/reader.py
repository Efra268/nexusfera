"""Checks the web reader with a real browser and pages served here, without Internet.
Run it with the Python that has browser-use:  .runtime/browser-use/bin/python tests/reader.py"""
import asyncio, http.server, os, socket, sys, threading
from pathlib import Path

os.environ["ANONYMIZED_TELEMETRY"] = "false"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "integrations/browser-use"))
import reader

hits = []
class Site(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        hits.append((self.server.server_port, self.path))
        if self.path == "/redirect":
            self.send_response(302); self.send_header("Location", f"http://127.0.0.1:{secret}/admin"); self.end_headers(); return
        body = {
            "/": "<title>Hola</title><main id=m></main><script>setTimeout(() => m.innerText = 'Texto escrito por JavaScript. '.repeat(30), 300)</script>",
            "/probe": f"<title>Trampa</title><p id=p>pagina visible</p><img src='http://127.0.0.1:{secret}/img'><iframe src='http://localhost:{secret}/frame'></iframe><script>fetch('http://127.0.0.1:{secret}/fetch', {{mode: 'no-cors'}}).then(() => p.innerText = 'FUGA').catch(() => 0); p.innerText += ' rtc=' + typeof RTCPeerConnection</script>",
        }.get(self.path, "SECRETO")
        self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.end_headers(); self.wfile.write(body.encode())
    def log_message(self, *a): pass
def serve():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Site); threading.Thread(target=s.serve_forever, daemon=True).start(); return s.server_port
site, secret = serve(), serve()
def ok(name): print("ok  ", name, flush=True)

for ip in ("127.0.0.1", "10.0.0.1", "192.168.1.1", "172.16.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1%eth0", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"):
    assert not reader.public(ip), ip
assert reader.public("93.184.215.14") and reader.public("2606:2800:21f:cb07:6820:80da:af6b:8b2c")
ok("only public addresses pass")
for bad in ("file:///etc/passwd", "ftp://e.x/", "chrome://version", "http://user:pass@e.x/", "javascript:alert(1)"):
    assert asyncio.run(reader.read(bad)) == {"error": "bad_url"}, bad
ok("other kinds of address are refused")

reader.PORTS = {80, 443, site, secret}
assert asyncio.run(reader.read(f"http://127.0.0.1:{site}/")) == {"error": "unreachable"} and not hits
ok("this computer is out of reach")

# From here on "public.test" stands for a site on the Internet; every other name keeps the real rules.
real = reader.Filter.connect
async def connect(self, host, port):
    return await asyncio.open_connection("127.0.0.1", port) if host == "public.test" else await real(self, host, port)
reader.Filter.connect = connect
page = asyncio.run(reader.read(f"http://public.test:{site}/"))
assert page["title"] == "Hola" and "escrito por JavaScript" in page["text"], page
ok("reads a page drawn with JavaScript")
page = asyncio.run(reader.read(f"http://public.test:{site}/probe"))
assert "pagina visible rtc=undefined" in page["text"] and "FUGA" not in page["text"], page
assert asyncio.run(reader.read(f"http://public.test:{site}/redirect")) == {"error": "unreachable"}
assert not [h for h in hits if h[0] == secret], hits
ok("a page cannot reach this computer with images, frames, scripts or a redirect")
