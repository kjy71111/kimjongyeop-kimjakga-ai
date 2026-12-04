#!/usr/bin/env python3
"""특정 화면을 띄워 두고 JS를 실행하거나 원하는 영역/요소를 찍는다.

    python3 tools/probe.py --url http://127.0.0.1:8097/welcome.html --w 390 --h 844 \
        --js "document.title" --clip 0,560,390,300 --shot out.png [--serve]
"""
import argparse, os, subprocess, time, urllib.request, json

ap = argparse.ArgumentParser()
ap.add_argument("--url", required=True)
ap.add_argument("--w", type=int, default=390)
ap.add_argument("--h", type=int, default=844)
ap.add_argument("--js", default="")
ap.add_argument("--jsfile", default="")
ap.add_argument("--clip", default="")
ap.add_argument("--shot", default="")
ap.add_argument("--full", action="store_true")
ap.add_argument("--init", default="", help="add_init_script 본문")
ap.add_argument("--scroll", type=int, default=-1)
ap.add_argument("--serve", action="store_true")
ap.add_argument("--wait", type=int, default=1200)
ap.add_argument("--jsout", default="")
ap.add_argument("--cookie", default="", help="name=value 쿠키")
a = ap.parse_args()

srv = None
if a.serve:
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-chunk-db.json", GATE="on",
               GATE_CACHE_MS="0", PORT="8097",
               SESSION_SECRET="0123456789abcdef0123456789abcdef0123456789abcdef",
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

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": a.w, "height": a.h})
    if a.cookie:
        n, val = a.cookie.split("=", 1)
        ctx.add_cookies([{"name": n, "value": val, "url": a.url}])
    if a.init:
        ctx.add_init_script(a.init)
    pg = ctx.new_page()
    pg.on("console", lambda m: print("CONSOLE", m.type, m.text[:300]) if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: print("PAGEERROR", str(e)[:300]))
    pg.goto(a.url, wait_until="load", timeout=30000)
    pg.wait_for_timeout(a.wait)
    if a.scroll >= 0:
        pg.evaluate(f"() => window.scrollTo(0,{a.scroll})")
        pg.wait_for_timeout(400)
    if a.jsfile:
        js = open(a.jsfile).read()
    else:
        js = a.js
    if js:
        try:
            val = pg.evaluate(js)
            if a.jsout:
                with open(a.jsout, "w", encoding="utf-8") as fh:
                    json.dump(val, fh, ensure_ascii=False, indent=1)
                print("JSOUT", a.jsout)
            else:
                print(json.dumps(val, ensure_ascii=False, indent=1)[:20000])
        except Exception as e:
            print("JS ERROR", e)
    if a.shot:
        if a.clip:
            x, y, w, h = [int(v) for v in a.clip.split(",")]
            pg.screenshot(path=a.shot, clip={"x": x, "y": y, "width": w, "height": h})
        else:
            pg.screenshot(path=a.shot, full_page=a.full)
        print("SHOT", a.shot)
    b.close()
if srv:
    srv.terminate()
