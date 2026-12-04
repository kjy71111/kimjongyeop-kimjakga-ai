#!/usr/bin/env python3
"""앱(작성 화면)이 전용 코드 세션과 함께 뜨는지 로컬에서 확인한다.

    npm run build && python3 tools/app-session-test.py
"""
import json, os, subprocess, time, urllib.request

PORT = 8097
BASE = f"http://127.0.0.1:{PORT}"
OUT = os.environ.get("SHOT_DIR", "shots")
os.makedirs(OUT, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

env = dict(os.environ)
env.update({
    "LOCAL_DB": "1", "LOCAL_DB_PATH": "/tmp/kg-app-db.json", "GATE": "on", "GATE_CACHE_MS": "0",
    "PORT": str(PORT), "SESSION_SECRET": "0123456789abcdef0123456789abcdef0123456789abcdef",
    "ADMIN_PASSWORD": "TestAdminPassword1234",
})
srv = subprocess.Popen(["node", "tools/dev-gate-server.mjs"], cwd=ROOT, env=env,
                       stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
time.sleep(1.6)


def post(path, body, cookie=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **({"Cookie": cookie} if cookie else {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}"), r.headers.get("Set-Cookie")


try:
    _, sc = post("/api/admin", {"action": "login", "password": "TestAdminPassword1234"})
    cookie = (sc or "").split(";")[0]
    made, _ = post("/api/admin", {"action": "create", "count": 1, "name": "시험", "email": "t@e.st", "days": 60}, cookie)
    code = made["made"][0]
    print("code", code)

    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        # 다른 사이트로 튕기는 next 값이 막히는지 (gate.html?next=//example.com)
        ctx = b.new_context(viewport={"width": 1200, "height": 800})
        pg = ctx.new_page()
        pg.goto(BASE + "/gate.html?next=//example.com", wait_until="load", timeout=30000)
        pg.fill("#code", code)
        pg.click("#btn")
        pg.wait_for_timeout(3000)
        ok = pg.url.startswith(BASE + "/")
        print("open-redirect guard:", "OK" if ok else "FAIL", pg.url)
        ctx.close()
        for name, w, h in [("app-1440", 1440, 1000), ("app-390", 390, 844)]:
            ctx = b.new_context(viewport={"width": w, "height": h})
            pg = ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE + "/gate.html", wait_until="load", timeout=30000)
            pg.fill("#code", code)
            pg.click("#btn")
            pg.wait_for_timeout(5000)
            print(name, "url=", pg.url, "title=", pg.title(), "errors=", errs[:3])
            # 사이드바에 전용 코드가 보이는지(PC) / 앱 본문이 그려졌는지
            txt = pg.inner_text("body")[:400].replace("\n", " ")
            print("  body:", txt[:200])
            pg.screenshot(path=os.path.join(OUT, name + ".png"), full_page=False)
            ctx.close()
        b.close()
finally:
    srv.terminate()
