#!/usr/bin/env python3
"""모바일 화면을 읽을 수 있는 크기로 나눠 찍는다(스크롤 위치별 뷰포트 캡처).

    python3 tools/audit-chunks.py <url> <prefix> [--w 390] [--h 844] [--step 780] [--cookie ...]
"""
import argparse, os, sys, urllib.request, json

ap = argparse.ArgumentParser()
ap.add_argument("url")
ap.add_argument("prefix")
ap.add_argument("--w", type=int, default=390)
ap.add_argument("--h", type=int, default=844)
ap.add_argument("--step", type=int, default=780)
ap.add_argument("--out", default="shots-audit")
ap.add_argument("--serve", action="store_true", help="로컬 게이트 서버를 띄우고 찍는다")
a = ap.parse_args()

srv = None
if a.serve:
    import subprocess, time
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
os.makedirs(a.out, exist_ok=True)

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": a.w, "height": a.h})
    pg = ctx.new_page()
    pg.goto(a.url, wait_until="load", timeout=30000)
    pg.wait_for_timeout(1200)
    # 지연 로딩 이미지를 모두 불러오도록 끝까지 훑는다
    h = pg.evaluate("() => document.documentElement.scrollHeight")
    y = 0
    while y < h:
        pg.evaluate(f"() => window.scrollTo(0,{y})")
        pg.wait_for_timeout(220)
        y += a.h
        h = pg.evaluate("() => document.documentElement.scrollHeight")
    pg.evaluate("() => window.scrollTo(0,0)")
    pg.wait_for_timeout(700)
    total = pg.evaluate("() => document.documentElement.scrollHeight")
    print("height", total)
    i = 0
    y = 0
    while y < total:
        pg.evaluate(f"() => window.scrollTo(0,{y})")
        pg.wait_for_timeout(450)
        f = os.path.join(a.out, f"{a.prefix}-{i:02d}.png")
        pg.screenshot(path=f, full_page=False)
        print(f)
        i += 1
        y += a.step
        if i > 40:
            break
    b.close()
if srv:
    srv.terminate()
