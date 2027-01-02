"""Uses nexusfera.py as a person would, on Windows, macOS or Linux:  python tests/launcher.py
Installs, creates the icon, runs as a website, restarts, and opens the app window. Standard library only."""
import secrets
import json, os, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUN = [sys.executable, str(ROOT / "nexusfera.py")]
STATE = ROOT / ".data" / "servidor.json"
web = urllib.request.build_opener(urllib.request.ProxyHandler({}))
person = {"email": f"launcher{int(time.time())}@example.test", "password": secrets.token_urlsafe(18), "name": "Prueba", "handle": f"l{int(time.time())}", "birthdate": "1990-05-05", "country": "SV", "locale": "es", "interests": [], "terms": True}

def ok(name): print("ok  ", name, flush=True)
def wait(condition, what, seconds=90):
    end = time.time() + seconds
    while time.time() < end:
        r = condition()
        if r: return r
        time.sleep(.3)
    raise SystemExit(f"FAILED: {what}\n" + (ROOT / ".data/servidor.log").read_text("utf-8", "replace")[-2000:])
def call(port, path, body=None, cookie="", host="localhost"):
    url = f"http://{host}:{port}"
    r = urllib.request.Request(url + path, None if body is None else json.dumps(body).encode(), {"origin": url, "cookie": cookie})
    try: return web.open(r, timeout=30)
    except urllib.error.HTTPError as e: return e
def server():
    try: s = json.loads(STATE.read_text())
    except (OSError, ValueError): return None
    try: return s if call(s["port"], "/healthz").status == 200 else None
    except OSError: return None
def stop(p):
    s = server(); p.terminate(); p.wait(20)
    if os.name == "nt" and s: subprocess.run(["taskkill", "/F", "/T", "/PID", str(s["pid"])], capture_output=True)
    wait(lambda: not server(), "the server stops")

out = subprocess.run([*RUN, "instalar"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT).stdout.decode("utf-8", "replace")
assert "Icono creado" in out, out
ok("install and desktop icon: " + out.split("Icono creado: ")[1].splitlines()[0])
assert subprocess.run([*RUN, "admin", "nobody@example.test"], capture_output=True).returncode == 1
ok("administration commands reach the database, and unknown accounts are refused")

p = subprocess.Popen([*RUN, "web", "--sin-navegador"])
port = wait(server, "website starts")["port"]
assert call(port, "/").status == 200 and b"NEXUSFERA" in call(port, "/").read()
assert json.loads(call(port, "/manifest.webmanifest").read())["display"] == "standalone" and call(port, "/sw.js").status == 200
r = call(port, "/api/auth/signup", person); assert r.status == 200, r.read()
cookie = r.headers["set-cookie"].split(";")[0]
r = call(port, "/api/posts", {"body": "Publicado desde la web"}, cookie); assert r.status == 200, r.read()
assert call(port, "/api/me", None, cookie, "127.0.0.1").status == 200
ok(f"runs as a website on port {port}: page, sign-up and a post")
again = subprocess.Popen([*RUN, "web", "--sin-navegador"], stdout=subprocess.PIPE); assert f":{port}".encode() in again.communicate(timeout=60)[0] and server()
ok("a second start reuses the open one")
stop(p); ok("closes cleanly")

p = subprocess.Popen(RUN)
port = wait(server, "app starts")["port"]
time.sleep(8); assert server() and p.poll() is None, "the app window closed on its own"
r = call(port, "/api/auth/login", person); assert r.status == 200, r.read()
feed = json.loads(call(port, "/api/feed?mode=latest", None, r.headers["set-cookie"].split(";")[0]).read())
assert any("desde la web" in x["body"] for x in feed["posts"])
assert (ROOT / ".data/ventana").exists(), "no app window was opened"
ok("runs as an app in its own window, with the data from before")
stop(p); print("\nLauncher works on", sys.platform)
