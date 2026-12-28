"""Opens one public web page with browser-use and prints its text as JSON:  python reader.py https://example.com

The steps are fixed: no model runs here, clicks, types or writes code. Every connection the page makes goes through the
filter below, which only lets public addresses pass. So a link, a redirect or a script inside the page cannot reach this
computer, the home router or a cloud provider's internal services.
"""
import asyncio
import contextlib
import ipaddress
import json
import os
import socket
import sys
import time
from urllib.parse import urlsplit

PORTS = {80, 443}
MAX_BYTES = 40_000_000  # everything one page may download
MAX_TEXT = 12_000
NAT64 = ipaddress.ip_network("64:ff9b::/96")
TEXT = """(() => {
  const pick = [...document.querySelectorAll('article, main, [role=main]')].map((e) => e.innerText || '').sort((a, b) => b.length - a.length)[0] || '';
  const all = document.body ? document.body.innerText || '' : '';
  return { url: location.href, title: document.title, text: pick.length > 400 ? pick : all };
})()"""


def public(ip):
    """Whether an address belongs to the open Internet. Addresses that wrap an IPv4 one are judged by it."""
    a = ipaddress.ip_address(ip.split("%")[0])
    if a.version == 6:
        inner = a.ipv4_mapped or a.sixtofour or (ipaddress.ip_address(int(a) & 0xFFFFFFFF) if a in NAT64 else None)
        if inner:
            return public(str(inner))
    return a.is_global and not a.is_multicast


class Filter:
    """A small local proxy. It resolves each name itself and connects to the address it checked, so a name cannot change in between."""

    def __init__(self):
        self.left = MAX_BYTES
        self.tasks = set()

    async def start(self):
        self.server = await asyncio.start_server(self.client, "127.0.0.1", 0)
        return self.server.sockets[0].getsockname()[1]

    async def stop(self):
        self.server.close()
        for t in self.tasks:
            t.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)

    async def connect(self, host, port):
        if port not in PORTS:
            raise PermissionError(f"port {port}")
        found = await asyncio.get_running_loop().getaddrinfo(host, port, type=socket.SOCK_STREAM)
        addresses = list(dict.fromkeys(f[4][0] for f in found))
        if not addresses or not all(map(public, addresses)):
            raise PermissionError(host)
        for ip in addresses[:3]:
            with contextlib.suppress(OSError, asyncio.TimeoutError):
                return await asyncio.wait_for(asyncio.open_connection(ip, port), 6)
        raise ConnectionError(host)

    async def pipe(self, reader, writer):
        while data := await reader.read(65536):
            self.left -= len(data)
            if self.left < 0:
                raise PermissionError("too large")
            writer.write(data)
            await writer.drain()
        with contextlib.suppress(OSError):
            writer.write_eof()

    async def client(self, reader, writer):
        self.tasks.add(asyncio.current_task())
        remote = None
        try:
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 15)
            first, *headers = head[:-4].split(b"\r\n")
            method, target, version = first.decode("latin-1").split(" ")
            if method == "CONNECT":
                u = urlsplit("//" + target)
                origin, remote = await self.connect(u.hostname, u.port or 443)
                writer.write(b"HTTP/1.1 200 OK\r\n\r\n")
            else:
                u = urlsplit(target)
                if u.scheme != "http" or not u.hostname:
                    raise PermissionError(target)
                origin, remote = await self.connect(u.hostname, u.port or 80)
                path = (u.path or "/") + (f"?{u.query}" if u.query else "")
                keep = [h for h in headers if h.split(b":")[0].strip().lower() not in (b"connection", b"proxy-connection")]
                # One request per connection: the next one may be for another server and has to be checked again.
                remote.write(b"\r\n".join([f"{method} {path} {version}".encode("latin-1"), *keep, b"Connection: close"]) + b"\r\n\r\n")
            await asyncio.gather(self.pipe(reader, remote), self.pipe(origin, writer))
        except (OSError, ValueError, asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError):
            pass  # refused or broken: the browser sees a closed connection
        finally:
            for w in (writer, remote):
                if w:
                    w.close()
            self.tasks.discard(asyncio.current_task())


def visit(url, proxy_port, env):
    """Runs in a thread, with browser-use's helpers attached to a browser of our own."""
    from browser_harness import helpers as h

    h.NAME, h.OWNER = env["BU_NAME"], env["BH_OWNER"]  # it reads them when imported, before our browser exists
    context = h.cdp("Target.createBrowserContext", proxyServer=f"127.0.0.1:{proxy_port}", proxyBypassList="<-loopback>")["browserContextId"]
    h.cdp("Browser.setDownloadBehavior", behavior="deny", browserContextId=context)
    h.switch_tab(h.cdp("Target.createTarget", url="about:blank", browserContextId=context)["targetId"])
    h.cdp("Page.enable")
    # WebRTC is the one way for a page to open connections that skip the proxy.
    h.cdp("Page.addScriptToEvaluateOnNewDocument", source="for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection']) Object.defineProperty(window, k, { value: undefined });")
    result = h.cdp("Page.navigate", url=url, _response_timeout=15)
    if result.get("errorText"):
        return {"error": "unreachable"}
    h.wait_for_load(12)
    page, last, end = {}, -1, time.time() + 5
    while time.time() < end:  # pages drawn by scripts keep growing for a moment after they load
        page = h.js(TEXT)
        if len(page["text"]) == last and last > 200:
            break
        last = len(page["text"])
        time.sleep(0.5)
    if not page["url"].startswith(("http://", "https://")):
        return {"error": "unreachable"}
    text = "\n".join(filter(None, (" ".join(line.split()) for line in page["text"].splitlines())))
    return {"url": page["url"][:2000], "title": page["title"][:300], "text": text[:MAX_TEXT]} if text else {"error": "empty"}


async def read(url):
    u = urlsplit(url)
    if u.scheme not in ("http", "https") or not u.hostname or u.username or u.password:
        return {"error": "bad_url"}
    from browser_use import Browser

    guard, browser = Filter(), Browser("chromium", headless=True)
    port = await guard.start()
    try:
        env = await browser.start()
        return await asyncio.wait_for(asyncio.to_thread(visit, url, port, env), 28)
    except (asyncio.TimeoutError, TimeoutError):
        return {"error": "timeout"}
    finally:
        await browser.stop()
        await guard.stop()


if __name__ == "__main__":
    os.environ["ANONYMIZED_TELEMETRY"] = "false"
    out, sys.stdout = sys.stdout, sys.stderr  # only the answer goes to standard output
    try:
        answer = asyncio.run(read(sys.argv[1]))
    except Exception as e:
        print(f"{type(e).__name__}: {e}", file=sys.stderr)
        answer = {"error": "failed"}
    out.write(json.dumps(answer) + "\n")
    out.flush()
    os._exit(0)  # a visit that timed out may still hold its thread
