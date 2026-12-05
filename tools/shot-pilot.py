#!/usr/bin/env python3
"""시범 운영 안내 개편 뒤 첫 화면·이용 안내·코드 입력 화면을 찍고 주석 좌표를 낸다.

    npm run build && python3 tools/shot-pilot.py
결과: shots-pilot/ 아래 png
"""
import os, subprocess, time, urllib.request, json

PORT = 8099
BASE = f"http://127.0.0.1:{PORT}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "shots-pilot")
os.makedirs(OUT, exist_ok=True)

env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-shot-db.json", GATE="off",
           PORT=str(PORT), SESSION_SECRET="0123456789abcdef0123456789abcdef0123456789abcdef",
           ADMIN_PASSWORD="TestAdminPassword1234",
           PATH="/workspace/.tools/node-v22.23.5-linux-x64/bin:" + os.environ.get("PATH", ""))
srv = subprocess.Popen(["node", "tools/dev-gate-server.mjs"], cwd=ROOT, env=env,
                       stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
for _ in range(60):
    time.sleep(0.25)
    try:
        urllib.request.urlopen(BASE + "/welcome.html", timeout=2)
        break
    except Exception:
        pass

PCT = """(a) => { const sel=a.sel, box=a.box;
  const e = document.querySelector(sel); if (!e) return null;
  const r = e.getBoundingClientRect();
  return [ (r.x-box.x)/box.w*100, (r.y-box.y)/box.h*100, r.width/box.w*100, r.height/box.h*100 ]
      .map(v => Math.round(v*100)/100);
}"""

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])

    # 1) 그림 1: 첫 화면 상단 (1500x950, 배율 1.2) — 설명서 기존 그림과 같은 조건
    pg = b.new_page(viewport={"width": 1500, "height": 950}, device_scale_factor=1.2)
    pg.goto(BASE + "/welcome.html", wait_until="load", timeout=60000)
    pg.wait_for_timeout(900)
    pg.screenshot(path=os.path.join(OUT, "f01.png"))
    box = {"x": 0, "y": 0, "w": 1500, "h": 950}
    for name, sel in [("navGuide", ".top nav a.gd"), ("navCta", ".top nav a.cta"),
                      ("heroGold", ".hero .btns .btn-gold"), ("heroLine", ".hero .btns .btn-line")]:
        print("f01", name, pg.evaluate(PCT, {"sel": sel, "box": box}))

    # 2) 그림 2: 이용 안내 구역 — 전체 페이지를 찍은 뒤 PIL로 잘라 낸다
    from PIL import Image
    el = pg.query_selector("#apply")
    el.scroll_into_view_if_needed()
    pg.wait_for_timeout(500)
    f02 = pg.evaluate("""() => {
      const b = document.querySelector('#apply').getBoundingClientRect();
      const pick = (sel) => { const t = document.querySelector(sel); if (!t) return null;
        const r = t.getBoundingClientRect();
        return [ (r.x-b.x)/b.width*100, (r.y-b.y)/b.height*100, r.width/b.width*100, r.height/b.height*100 ]
          .map(v => Math.round(v*100)/100); };
      return { rect: {x: b.x, y: b.y + window.scrollY, w: b.width, h: b.height},
        pilot: pick('#apply .pilot'), startBtn: pick('#apply .card a.btn'),
        gateCard: pick('#apply #gate'), gateInput: pick('#apply #gate .codebox input'),
        gateBtn: pick('#apply #gate .codebox button') };
    }""")
    print("f02", json.dumps(f02, ensure_ascii=False))
    full = os.path.join(OUT, "_full.png")
    pg.screenshot(path=full, full_page=True)
    im = Image.open(full)
    sc = im.width / 1500
    r = f02["rect"]; M = 16
    im.crop((int((r["x"]-M)*sc), int((r["y"]-M)*sc), int((r["x"]+r["w"]+M)*sc), int((r["y"]+r["h"]+M)*sc))).save(os.path.join(OUT, "f02.png"))
    print("f02 img", Image.open(os.path.join(OUT, "f02.png")).size, "scale", sc)
    pg.evaluate("() => window.scrollTo(0,0)")

    # 3) 그림 3: 코드 입력 화면 (폰 폭 430)
    m = b.new_page(viewport={"width": 430, "height": 900}, device_scale_factor=2)
    m.goto(BASE + "/gate.html", wait_until="load", timeout=60000)
    m.wait_for_timeout(700)
    el3 = m.query_selector(".box")
    f03 = m.evaluate("""() => {
      const b = document.querySelector('.box').getBoundingClientRect();
      const pick = (sel) => { const t = document.querySelector(sel); if (!t) return null;
        const r = t.getBoundingClientRect();
        return [ (r.x-b.x)/b.width*100, (r.y-b.y)/b.height*100, r.width/b.width*100, r.height/b.height*100 ]
          .map(v => Math.round(v*100)/100); };
      return { size: {w: b.width, h: b.height}, pilot: pick('.pilot'), input: pick('#code'), btn: pick('#btn'),
        fine: pick('.fine') };
    }""")
    print("f03", json.dumps(f03, ensure_ascii=False))
    el3.screenshot(path=os.path.join(OUT, "f03.png"))

    # 4) 폰 폭 390 확인용
    ph = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    ph.goto(BASE + "/welcome.html", wait_until="load", timeout=60000)
    ph.wait_for_timeout(700)
    ph.screenshot(path=os.path.join(OUT, "welcome-390-top.png"))
    ph.evaluate("() => document.querySelector('#apply').scrollIntoView()")
    ph.wait_for_timeout(500)
    ph.screenshot(path=os.path.join(OUT, "welcome-390-apply.png"))
    ph.evaluate("() => window.scrollBy(0, 700)")
    ph.wait_for_timeout(400)
    ph.screenshot(path=os.path.join(OUT, "welcome-390-apply2.png"))
    ph.goto(BASE + "/gate.html", wait_until="load", timeout=60000)
    ph.wait_for_timeout(400)
    ph.screenshot(path=os.path.join(OUT, "gate-390.png"))

    ph.goto(BASE + "/welcome.html", wait_until="load", timeout=60000)
    chk = ph.evaluate("""() => ({
        applyForm: !!document.querySelector('#applyForm'),
        applyInputs: document.querySelectorAll('#apply input, #apply textarea').length,
        gateLinks: [...document.querySelectorAll('a[href="/gate.html"]')].length,
        mail: ((document.querySelector('a[href^="mailto:"]')||{}).href)||null,
        hScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth })""")
    print("check", json.dumps(chk, ensure_ascii=False))
    b.close()
srv.terminate()
print("done", OUT)
