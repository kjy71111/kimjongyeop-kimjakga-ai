#!/usr/bin/env python3
"""guide.html을 A4 PDF로 인쇄한다(Chromium print).

    npm run build && python3 tools/make-guide-pdf.py
결과: public/downloads/김작가_AI_전자책_생성기_사용설명서.pdf
"""
import os, subprocess, time, urllib.request, shutil, sys

PORT = 8097
BASE = f"http://127.0.0.1:{PORT}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTPDF = os.path.join(ROOT, "public/downloads/김작가_AI_전자책_생성기_사용설명서.pdf")

env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-pdf-db.json", GATE="on", GATE_CACHE_MS="0",
           PORT=str(PORT), SESSION_SECRET="0123456789abcdef0123456789abcdef0123456789abcdef",
           ADMIN_PASSWORD="TestAdminPassword1234",
           PATH="/workspace/.tools/node-v22.23.5-linux-x64/bin:" + os.environ.get("PATH", ""))
srv = subprocess.Popen(["node", "tools/dev-gate-server.mjs"], cwd=ROOT, env=env,
                       stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
for _ in range(40):
    time.sleep(0.25)
    try:
        urllib.request.urlopen(BASE + "/welcome.html", timeout=2)
        break
    except Exception:
        pass

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 1400, "height": 1000})
    pg.goto(BASE + "/guide.html", wait_until="load", timeout=60000)
    pg.wait_for_timeout(1500)
    # 지연 로딩 이미지를 모두 불러온다
    h = pg.evaluate("() => document.documentElement.scrollHeight")
    y = 0
    while y < h:
        pg.evaluate(f"() => window.scrollTo(0,{y})")
        pg.wait_for_timeout(200)
        y += 800
        h = pg.evaluate("() => document.documentElement.scrollHeight")
    pg.evaluate("() => window.scrollTo(0,0)")
    pg.wait_for_timeout(600)
    left = pg.evaluate("() => [...document.images].filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src)")
    if left:
        print("이미지 미로딩:", left)
    pg.emulate_media(media="print")
    pg.wait_for_timeout(400)
    pg.pdf(path=OUTPDF, format="A4", print_background=True, prefer_css_page_size=True,
           margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
    b.close()
srv.terminate()

data = open(OUTPDF, "rb").read()
pages = data.count(b"/Type /Page") + data.count(b"/Type/Page")
print("PDF:", OUTPDF, len(data), "bytes, pages≈", pages)
dest = sys.argv[1] if len(sys.argv) > 1 else None
if dest:
    shutil.copy(OUTPDF, dest)
    print("복사:", dest)
