#!/usr/bin/env python3
"""guide.html의 도해(figure)를 하나씩 화면에 올려 원본 크기로 찍는다."""
import os, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright

os.makedirs("shots-audit/figs", exist_ok=True)
here = os.getcwd()
env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-chunk-db.json", GATE="on", GATE_CACHE_MS="0",
           PORT="8097", SESSION_SECRET="0123456789abcdef0123456789abcdef0123456789abcdef",
           ADMIN_PASSWORD="TestAdminPassword1234",
           PATH="/workspace/.tools/node-v22.23.5-linux-x64/bin:" + os.environ.get("PATH", ""))
srv = subprocess.Popen(["node", "tools/dev-gate-server.mjs"], cwd=here, env=env,
                       stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
for _ in range(40):
    time.sleep(0.25)
    try:
        urllib.request.urlopen("http://127.0.0.1:8097/welcome.html", timeout=2)
        break
    except Exception:
        pass

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    for tag, vp in (("pc", {"width": 1440, "height": 900}), ("m", {"width": 390, "height": 844})):
        ctx = b.new_context(viewport=vp)
        pg = ctx.new_page()
        pg.goto("http://127.0.0.1:8097/guide.html", wait_until="load")
        pg.wait_for_timeout(1000)
        ids = pg.evaluate("() => [...document.querySelectorAll('figure.fig')].map(f => f.id)")
        for fid in ids:
            el = pg.locator(f"#{fid}")
            el.scroll_into_view_if_needed()
            pg.wait_for_timeout(450)
            f = f"shots-audit/figs/{fid}-{tag}.png"
            el.screenshot(path=f)
            print(f)
        ctx.close()
    b.close()
srv.terminate()
