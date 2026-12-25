#!/usr/bin/env python3
"""NEXUSFERA: instala y abre la plataforma. Solo necesita Python 3.8 o superior.

  python nexusfera.py              instala lo que falte y abre la aplicación
  python nexusfera.py instalar     instala y crea el icono en el escritorio
  python nexusfera.py app          la abre en su propia ventana
  python nexusfera.py web          la abre como página web en el navegador
  python nexusfera.py web --red    además, visible para otros aparatos de tu wifi
  python nexusfera.py clave        guarda tu clave de inteligencia artificial
  python nexusfera.py navegador    permite a Nexus leer los enlaces que le pegues
  python nexusfera.py demo         añade contenido de demostración
  python nexusfera.py admin CORREO convierte una cuenta en administradora
"""
import argparse
import getpass
import hashlib
import json
import os
import platform
import re
import shutil
import signal
import socket
import subprocess
import sys
import tarfile
import time
import urllib.request
import webbrowser
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA, RUNTIME = ROOT / ".data", ROOT / ".runtime"
STATE, SERVER, LOG = DATA / "instalacion.json", DATA / "servidor.json", DATA / "servidor.log"
NEXT = ROOT / "node_modules" / "next" / "dist" / "bin" / "next"
WINDOWS, MAC = os.name == "nt", sys.platform == "darwin"
NODE_MAJOR = 22
BROWSER_USE = "1.0.12"  # exact: its releases can break things
HIDDEN = {"creationflags": 0x08000000} if WINDOWS else {}  # no black console window behind the app


class Problem(Exception):
    """Something the person can understand and act on."""


def say(text):
    print(text, flush=True)


def read_json(path):
    try:
        return json.loads(path.read_text("utf-8"))
    except (OSError, ValueError):
        return {}


# --- Node.js ---------------------------------------------------------------
def node_version(node):
    try:
        out = subprocess.run([str(node), "--version"], capture_output=True, text=True, timeout=20, **HIDDEN).stdout
        return tuple(int(n) for n in out.strip().lstrip("v").split("."))
    except (OSError, ValueError, subprocess.SubprocessError):
        return (0,)


def portable_node():
    found = list(RUNTIME.glob("node-*/node.exe" if WINDOWS else "node-*/bin/node"))
    return found[0] if found else None


def find_node():
    for node in (shutil.which("node"), portable_node()):
        if node and node_version(node)[0] >= NODE_MAJOR:
            return Path(node)
    return None


def download(url, target=None):
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            if target is None:
                return r.read()
            with open(target, "wb") as f:
                shutil.copyfileobj(r, f)
    except OSError as e:
        raise Problem(f"No se pudo descargar {url}\n({e})\nComprueba tu conexión o instala Node.js {NODE_MAJOR} desde https://nodejs.org")


def install_node():
    """Official Node.js, only inside this folder, checked against its published SHA-256."""
    system = "win" if WINDOWS else "darwin" if MAC else "linux"
    arch = {"amd64": "x64", "x86_64": "x64", "arm64": "arm64", "aarch64": "arm64"}.get(platform.machine().lower())
    if not arch:
        raise Problem(f"Este procesador ({platform.machine()}) no está previsto. Instala Node.js {NODE_MAJOR} desde https://nodejs.org")
    base = f"https://nodejs.org/dist/latest-v{NODE_MAJOR}.x/"
    sums = download(base + "SHASUMS256.txt").decode()
    m = re.search(rf"^([0-9a-f]{{64}})\s+(node-v[\d.]+-{system}-{arch}\.{'zip' if WINDOWS else 'tar.gz'})$", sums, re.M)
    if not m:
        raise Problem(f"No hay Node.js {NODE_MAJOR} para este sistema.")
    digest, name = m.groups()
    say(f"Descargando Node.js ({name})...")
    RUNTIME.mkdir(exist_ok=True)
    file = RUNTIME / name
    download(base + name, file)
    if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
        file.unlink()
        raise Problem("La descarga de Node.js llegó dañada. Vuelve a intentarlo.")
    if WINDOWS:
        with zipfile.ZipFile(file) as z:
            z.extractall(RUNTIME)
    else:
        with tarfile.open(file) as t:
            t.extractall(RUNTIME, **({"filter": "tar"} if hasattr(tarfile, "tar_filter") else {}))
    file.unlink()
    return portable_node()


def environment(node):
    env = {k: v for k, v in os.environ.items() if k not in ("NODE_ENV", "NODE_OPTIONS")}
    env["PATH"] = str(node.parent) + os.pathsep + env.get("PATH", "")
    env["NEXT_TELEMETRY_DISABLED"] = "1"
    return env


def npm(node, *args):
    cli = next((c for c in (node.parent / "node_modules/npm/bin/npm-cli.js", node.parent.parent / "lib/node_modules/npm/bin/npm-cli.js") if c.exists()), None)
    program = [str(node), str(cli)] if cli else [shutil.which("npm") or "npm"]
    run = subprocess.run([*program, *args], cwd=ROOT, env=environment(node), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, **HIDDEN)
    out = run.stdout.decode("utf-8", "replace")
    if run.returncode:
        raise Problem(f"Falló «npm {' '.join(args)}»:\n{out[-3000:]}")
    return out


# --- Installing ------------------------------------------------------------
def fingerprint():
    """Changes when the program changes, so an update is rebuilt and nothing else is."""
    h = hashlib.sha256()
    for top in ("apps", "core", "agents", "integrations", "database", "modules", "security", "package-lock.json"):
        base = ROOT / top
        files = [base] if base.is_file() else sorted(Path(d) / f for d, dirs, fs in os.walk(base) if not dirs.__setitem__(slice(None), [x for x in dirs if x not in ("node_modules", ".next")]) for f in fs)
        for f in files:
            if f.name not in ("next-env.d.ts", "tsconfig.tsbuildinfo"):
                h.update(f.relative_to(ROOT).as_posix().encode() + b"\0" + f.read_bytes())
    return h.hexdigest()


def prepare():
    """Leaves everything ready to run and returns the Node.js to use. Quick when there is nothing to do."""
    node = find_node() or install_node()
    if not node or node_version(node)[0] < NODE_MAJOR:
        raise Problem("Node.js no arranca en este sistema.")
    DATA.mkdir(exist_ok=True)
    if not (ROOT / ".env").exists():
        shutil.copyfile(ROOT / ".env.example", ROOT / ".env")
    state = read_json(STATE)
    lock = hashlib.sha256((ROOT / "package-lock.json").read_bytes()).hexdigest() + platform.system() + platform.machine()
    if state.get("lock") != lock or not NEXT.exists():
        say("Instalando componentes (la primera vez tarda unos minutos)...")
        npm(node, "ci", "--no-audit", "--no-fund")
        state = {"lock": lock}
        STATE.write_text(json.dumps(state), "utf-8")
    now = fingerprint()
    if state.get("build") != now or not (ROOT / "apps/web/.next/BUILD_ID").exists():
        if running():
            raise Problem("Hay una versión nueva, pero NEXUSFERA está abierta. Ciérrala y vuelve a abrirla.")
        say("Preparando la aplicación...")
        npm(node, "run", "build")
        STATE.write_text(json.dumps({"lock": lock, "build": now}), "utf-8")
    return node


# --- Server ----------------------------------------------------------------
def healthy(port):
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(f"http://127.0.0.1:{port}/healthz", timeout=5) as r:
            return json.loads(r.read()).get("ok") is True
    except (OSError, ValueError):
        return False


def running():
    port = read_json(SERVER).get("port")
    return port if port and healthy(port) else None


def free_port(first):
    for port in range(first, first + 30):
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    raise Problem("No hay ningún puerto libre.")


def lan_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))  # sends nothing: it only asks the system which address it would use
            return s.getsockname()[0]
        except OSError:
            return "127.0.0.1"


def env_value(name):
    text = (ROOT / ".env").read_text("utf-8") if (ROOT / ".env").exists() else ""
    m = re.search(rf"^{name}=([^\s#]*)", text, re.M)
    return os.environ.get(name) or (m.group(1) if m else "")


def start_server(node, first_port, lan=False):
    port = free_port(first_port)
    env = environment(node)
    if not env_value("DATABASE_URL"):
        env["ALLOW_EMBEDDED_DB"] = "1"
    if not env_value("APP_URL").startswith("https://"):
        env["APP_URL"] = ""  # local use: accept the address the person really typed
    if web_python().exists():
        env.setdefault("NEXUS_WEB_PYTHON", str(web_python()))
    log = open(LOG, "wb")
    process = subprocess.Popen([str(node), str(NEXT), "start", "-p", str(port), "-H", "0.0.0.0" if lan else "127.0.0.1"], cwd=ROOT / "apps/web", env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, **HIDDEN)
    for _ in range(240):
        if healthy(port):
            SERVER.write_text(json.dumps({"port": port, "pid": process.pid}), "utf-8")
            return process, port
        if process.poll() is not None:
            break
        time.sleep(0.25)
    stop_server(process)
    raise Problem(f"El servidor no arrancó. Últimas líneas de {LOG}:\n{LOG.read_text('utf-8', 'replace')[-1500:]}")


def stop_server(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(10)
        except subprocess.TimeoutExpired:
            process.kill()
    if read_json(SERVER).get("pid") == process.pid:
        SERVER.unlink()


def serve(node, port, lan, use):
    """Runs `use(port)` with a server: the one already open, or one that lives as long as `use` does."""
    already = running()
    if already:
        if lan:
            raise Problem("NEXUSFERA ya está abierta sin acceso por wifi. Ciérrala y repite la orden.")
        return use(already, None)
    process, port = start_server(node, port, lan)
    try:
        use(port, process)
    except KeyboardInterrupt:
        say("\nCerrando NEXUSFERA...")
    finally:
        stop_server(process)


# --- Ways of opening it ----------------------------------------------------
def app_browser():
    """Chrome, Edge, Brave or Chromium: they can show a site in its own window, without address bar."""
    if os.environ.get("NEXUSFERA_BROWSER"):
        return os.environ["NEXUSFERA_BROWSER"]
    if WINDOWS:
        bases = [os.environ.get(v) for v in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA")]
        places = [Path(b) / p for p in (r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe", r"BraveSoftware\Brave-Browser\Application\brave.exe") for b in bases if b]
    elif MAC:
        places = [Path(b) / f"{n}.app/Contents/MacOS/{n}" for n in ("Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium") for b in ("/Applications", Path.home() / "Applications")]
    else:
        places = [Path(p) for p in map(shutil.which, ("google-chrome", "google-chrome-stable", "microsoft-edge", "brave-browser", "chromium", "chromium-browser")) if p]
    return next((str(p) for p in places if p.exists()), None)


def profile_in_use(folder):
    if WINDOWS:
        return (folder / "lockfile").exists()
    try:
        os.kill(int(os.readlink(folder / "SingletonLock").rsplit("-", 1)[1]), 0)
        return True
    except (OSError, ValueError, IndexError):
        return False


def keep_open(process, note):
    if process is None:
        return
    say(note)
    process.wait()
    raise Problem(f"El servidor se ha detenido. Detalles en {LOG}")


def open_app(port, process):
    url, browser = f"http://localhost:{port}/home", app_browser()
    if browser:
        say("NEXUSFERA abierta en su ventana. Al cerrarla se apaga." if process else "NEXUSFERA abierta en su ventana.")
        window = subprocess.Popen([browser, f"--app={url}", f"--user-data-dir={DATA / 'ventana'}", "--window-size=1320,860", "--no-first-run", "--no-default-browser-check", "--class=nexusfera"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if window.wait() == 0:
            # The browser may hand the window to another process and leave: what counts is whether its profile is in use.
            while process and process.poll() is None and profile_in_use(DATA / "ventana"):
                time.sleep(1)
            return
    say("No se pudo abrir una ventana propia (hace falta Chrome, Edge o Brave). Se abre en tu navegador.")
    webbrowser.open(url)
    keep_open(process, "Para apagarla, pulsa Ctrl+C aquí.")


def open_web(lan, browser):
    def use(port, process):
        say(f"NEXUSFERA funciona en http://localhost:{port}")
        if lan:
            say(f"Desde el móvil u otro ordenador de tu wifi: http://{lan_address()}:{port}\nÚsalo solo en redes de confianza: esta conexión no va cifrada.")
        if browser:
            webbrowser.open(f"http://localhost:{port}")
        keep_open(process, "Para apagarla, pulsa Ctrl+C.")
    return use


# --- Desktop icon ----------------------------------------------------------
def quote_desktop(text):
    return '"' + re.sub(r'(["`$\\])', r"\\\1", str(text)).replace("%", "%%") + '"'


def create_shortcut():
    script, icons = Path(__file__).resolve(), ROOT / "infrastructure" / "icons"
    if WINDOWS:
        pythonw = Path(sys.executable).with_name("pythonw.exe")
        env = {**os.environ, "NX_PY": str(pythonw if pythonw.exists() else sys.executable), "NX_ARGS": f'"{script}" app', "NX_DIR": str(ROOT), "NX_ICON": str(icons / "nexusfera.ico")}
        command = "$ErrorActionPreference='Stop'; $w=New-Object -ComObject WScript.Shell; foreach($d in 'Desktop','Programs'){ $s=$w.CreateShortcut((Join-Path ([Environment]::GetFolderPath($d)) 'NEXUSFERA.lnk')); $s.TargetPath=$env:NX_PY; $s.Arguments=$env:NX_ARGS; $s.WorkingDirectory=$env:NX_DIR; $s.IconLocation=$env:NX_ICON; $s.Save(); $s.FullName }"
        run = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", command], env=env, capture_output=True, text=True, **HIDDEN)
        if run.returncode:
            raise Problem(f"No se pudo crear el acceso directo:\n{run.stderr[-600:]}")
        return run.stdout.split("\n")[0].strip()
    if MAC:
        import plistlib
        import shlex
        app = Path.home() / "Applications" / "NEXUSFERA.app"
        for d in ("MacOS", "Resources"):
            (app / "Contents" / d).mkdir(parents=True, exist_ok=True)
        with open(app / "Contents/Info.plist", "wb") as f:
            plistlib.dump({"CFBundleName": "NEXUSFERA", "CFBundleIdentifier": "app.nexusfera.launcher", "CFBundleExecutable": "nexusfera", "CFBundleIconFile": "nexusfera", "CFBundlePackageType": "APPL", "CFBundleShortVersionString": "0.1.0"}, f)
        start = app / "Contents/MacOS/nexusfera"
        start.write_text(f"#!/bin/sh\nexport PATH=\"$PATH:/usr/local/bin:/opt/homebrew/bin\"\nexec {shlex.quote(sys.executable)} {shlex.quote(str(script))} app\n", "utf-8")
        start.chmod(0o755)
        shutil.copyfile(icons / "nexusfera.icns", app / "Contents/Resources/nexusfera.icns")
        return app
    text = f"[Desktop Entry]\nType=Application\nName=NEXUSFERA\nComment=Conecta. Aprende. Crea. Descubre.\nExec={quote_desktop(sys.executable)} {quote_desktop(script)} app\nIcon={ROOT / 'apps/web/public/brand/icon-512.png'}\nTerminal=false\nCategories=Network;Education;\nStartupWMClass=nexusfera\n"
    menu = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "applications" / "nexusfera.desktop"
    menu.parent.mkdir(parents=True, exist_ok=True)
    menu.write_text(text, "utf-8")
    desktop = Path.home() / "Desktop"
    if desktop.is_dir():
        (desktop / "nexusfera.desktop").write_text(text, "utf-8")
        (desktop / "nexusfera.desktop").chmod(0o755)
    return menu


# --- Other commands --------------------------------------------------------
def save_key():
    key = getpass.getpass("Pega tu clave (no se verá al escribir) y pulsa Intro: ").strip()
    known = (("sk-or-", "OPENROUTER_API_KEY"), ("sk-ant-", "ANTHROPIC_API_KEY"), ("xai-", "XAI_API_KEY"), ("AIza", "GEMINI_API_KEY"), ("sk-", "OPENAI_API_KEY"))
    name = next((n for prefix, n in known if key.startswith(prefix)), None)
    if not name or not re.fullmatch(r"[\w.\-]{20,400}", key):
        raise Problem("No reconozco esa clave. Las claves empiezan por sk-or-, sk-ant-, sk-, AIza o xai-. También puedes escribirla en el archivo .env.")
    file = ROOT / ".env"
    text = (file if file.exists() else ROOT / ".env.example").read_text("utf-8")
    line = f"{name}={key}"
    text, n = re.subn(rf"^(# ?)?{name}=.*$", lambda _: line, text, count=1, flags=re.M)
    file.write_text(text if n else text + f"\n{line}\n", "utf-8")
    if not WINDOWS:
        file.chmod(0o600)
    say(f"Guardada como {name}. Cierra NEXUSFERA y vuelve a abrirla para usarla.")


def web_python():
    return RUNTIME / "browser-use" / ("Scripts/python.exe" if WINDOWS else "bin/python")


def install_web():
    """browser-use, only inside this folder: Nexus uses it to read the links people paste."""
    if sys.version_info < (3, 11):
        raise Problem("Para leer páginas web hace falta Python 3.11 o superior: https://www.python.org/downloads/")
    if not app_browser():
        raise Problem("Para leer páginas web hace falta Chrome, Edge, Brave o Chromium. Instala uno y repite la orden.")
    say("Instalando el lector de páginas web (tarda un momento)...")
    folder = RUNTIME / "browser-use"
    for command in ([sys.executable, "-m", "venv", "--clear", str(folder)], [str(web_python()), "-m", "pip", "install", "--quiet", "--disable-pip-version-check", f"browser-use=={BROWSER_USE}"]):
        run = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, **HIDDEN)
        if run.returncode:
            shutil.rmtree(folder, ignore_errors=True)
            raise Problem(f"No se pudo instalar browser-use:\n{run.stdout.decode('utf-8', 'replace')[-2000:]}")
    say("Listo. Cierra NEXUSFERA, vuelve a abrirla y pega un enlace en Nexus.")


def database_command(*args):
    node = prepare()
    if running() and not env_value("DATABASE_URL"):
        raise Problem("Cierra NEXUSFERA antes de hacer esto y repite la orden.")
    say("\n".join(line for line in npm(node, "run", "-s", *args).splitlines() if ".env not found" not in line).strip())


def main():
    parser = argparse.ArgumentParser(prog="nexusfera.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter, usage=argparse.SUPPRESS)
    parser.add_argument("orden", nargs="?", default="app", choices=["instalar", "app", "web", "clave", "navegador", "demo", "admin"], help=argparse.SUPPRESS)
    parser.add_argument("correo", nargs="?", help=argparse.SUPPRESS)
    parser.add_argument("--red", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--puerto", type=int, default=3000, help=argparse.SUPPRESS)
    parser.add_argument("--sin-navegador", action="store_true", help=argparse.SUPPRESS)
    a = parser.parse_args()
    signal.signal(signal.SIGTERM, signal.default_int_handler)  # closing from outside also stops the server
    if a.orden == "clave":
        save_key()
    elif a.orden == "navegador":
        install_web()
    elif a.orden == "demo":
        database_command("db:demo")
    elif a.orden == "admin":
        if not a.correo:
            raise Problem("Indica el correo: python nexusfera.py admin tu@correo.com")
        database_command("make-admin", "--", a.correo)
    elif a.orden == "instalar":
        prepare()
        say(f"Instalada. Icono creado: {create_shortcut()}\nÁbrela con el icono o con: python nexusfera.py")
    else:
        node = prepare()
        serve(node, a.puerto, a.red, open_app if a.orden == "app" else open_web(a.red, not a.sin_navegador))


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if stream and hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    except Problem as e:
        if sys.stderr is None and WINDOWS:  # opened from the icon: there is no console to read
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, str(e), "NEXUSFERA", 0x10)
        else:
            print(f"\n{e}", file=sys.stderr)
        sys.exit(1)
