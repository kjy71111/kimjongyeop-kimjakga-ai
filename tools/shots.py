#!/usr/bin/env python3
"""로컬 화면 점검: 첫 화면·코드 입력·관리자를 1440px·390px로 찍는다.

    npm run build && python3 tools/shots.py
"""
import json, os, subprocess, sys, time, urllib.request

PORT = 8098
BASE = f"http://127.0.0.1:{PORT}"
OUT = os.environ.get("SHOT_DIR", "shots")
os.makedirs(OUT, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

env = dict(os.environ)
env.update({
    "LOCAL_DB": "1",
    "LOCAL_DB_PATH": "/tmp/kg-shot-db.json",
    "GATE": "on",
    "GATE_CACHE_MS": "0",
    "PORT": str(PORT),
    "SESSION_SECRET": "0123456789abcdef0123456789abcdef0123456789abcdef",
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
    post("/api/apply", {"name": "김민수", "email": "minsu@example.com", "phone": "010-2345-6789", "job": "노무사",
                        "purpose": "임대차 분쟁 실무서를 쓰고 싶습니다. 상담 사례가 100건 넘게 쌓여 있습니다."})
    post("/api/apply", {"name": "이서연", "email": "seoyeon@example.com", "phone": "010-9876-5432", "job": "강사",
                        "purpose": "초등 학부모를 위한 독서 지도 자료를 책으로 만들고 싶습니다."})
    _, sc = post("/api/admin", {"action": "login", "password": "TestAdminPassword1234"})
    cookie = (sc or "").split(";")[0]
    apps, _ = post("/api/admin", {"action": "apps"}, cookie)
    post("/api/admin", {"action": "approve", "id": apps["rows"][0]["id"], "days": 60}, cookie)
    post("/api/admin", {"action": "create", "count": 1, "name": "김종엽", "phone": "010-4732-0436",
                        "email": "kjy7111@gmail.com", "memo": "대표(본인)", "days": 0}, cookie)

    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        def shot(name, path, w=1440, h=980, cookie=None, full=True):
            ctx = b.new_context(viewport={"width": w, "height": h})
            if cookie:
                k, v = cookie.split("=", 1)
                ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
            pg = ctx.new_page()
            try:
                pg.goto(BASE + path, wait_until="load", timeout=20000)
            except Exception:
                pg.goto(BASE + path, wait_until="domcontentloaded", timeout=20000)
            pg.wait_for_timeout(1200)
            f = os.path.join(OUT, name + ".png")
            pg.screenshot(path=f, full_page=full)
            print(f)
            ctx.close()
        shot("welcome-pc", "/welcome.html")
        shot("welcome-mobile", "/welcome.html", 390, 844)
        shot("gate-pc", "/gate.html", full=False)
        shot("gate-mobile", "/gate.html", 390, 844, full=False)
        shot("admin-pc", "/admin.html", cookie=cookie)
        shot("admin-mobile", "/admin.html", 390, 844, cookie=cookie)
        b.close()
finally:
    srv.terminate()
