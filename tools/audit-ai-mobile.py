#!/usr/bin/env python3
"""모바일에서 AI 연결 설정 창 5개 탭을 찍는다(헤더의 AI 버튼 사용)."""
import json, os, subprocess, time, urllib.request

PORT = 8097
BASE = f"http://127.0.0.1:{PORT}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE, PW = "KJY-AUDIT", "TestAdminPassword1234"


def post(url, body, cookie=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **(cookie and {"Cookie": cookie} or {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}"), r.headers.get("Set-Cookie")


env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-aim-db.json", GATE="on", GATE_CACHE_MS="0", PORT=str(PORT),
           SESSION_SECRET="0123456789abcdef0123456789abcdef0123456789abcdef", ADMIN_PASSWORD=PW,
           PATH="/workspace/.tools/node-v22.23.5-linux-x64/bin:" + os.environ.get("PATH", ""))
srv = subprocess.Popen(["node", "tools/dev-gate-server.mjs"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
for _ in range(40):
    time.sleep(0.25)
    try:
        urllib.request.urlopen(BASE + "/welcome.html", timeout=2)
        break
    except Exception:
        pass
_, scr = post(BASE + "/api/admin", {"action": "login", "password": PW})
post(BASE + "/api/admin", {"action": "create", "count": 1, "code": CODE, "name": "김종엽", "days": 0}, (scr or "").split(";")[0])
_, cs = post(BASE + "/api/session", {"action": "redeem", "code": CODE})
ck = (cs or "").split(";")[0]
proj = json.load(open("shots-audit/project.json", encoding="utf-8"))

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844},
                        user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36")
    k, v = ck.split("=", 1)
    ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
    ctx.add_init_script(";(() => { localStorage.setItem('kimjakga.projects.v2', %s); localStorage.setItem('kimjakga.current.v2', %s); })()"
                        % (json.dumps(json.dumps(proj, ensure_ascii=False)), json.dumps(proj[0]["id"])))
    pg = ctx.new_page()
    pg.goto(BASE + "/")
    pg.wait_for_timeout(1800)
    pg.get_by_role("button", name="AI", exact=True).first.click()
    pg.wait_for_timeout(900)
    grid = pg.locator("div.grid.grid-cols-3").first
    n = grid.locator("button").count()
    print("provider tabs:", n)
    names = ["demo", "web", "gemini", "anthropic", "openai"]
    for i in range(n):
        grid.locator("button").nth(i).click()
        pg.wait_for_timeout(700)
        pg.screenshot(path=f"shots-audit/m-ai-{names[i]}.png")
        print("shot", names[i], grid.locator("button").nth(i).inner_text())
    b.close()
srv.terminate()
