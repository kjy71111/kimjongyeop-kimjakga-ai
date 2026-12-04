#!/usr/bin/env python3
"""모바일 AI 연결 모달: 탭을 눌러 내용이 바뀌는지 확인(검증용)."""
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


env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-aim2-db.json", GATE="on", GATE_CACHE_MS="0", PORT=str(PORT),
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
    pg.wait_for_timeout(2000)
    pg.get_by_role("button", name="AI", exact=True).first.click()
    pg.wait_for_timeout(1200)
    for label, nm in (("기본 엔진", "demo"), ("구독 웹 연동", "web"), ("Gemini", "gemini"), ("Claude", "anthropic"), ("OpenAI", "openai")):
        clicked = pg.evaluate("""(label) => {
          const bs = [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === label);
          const vis = bs.filter(b => b.offsetParent !== null);
          if (!vis.length) return false;
          vis[0].click();
          return true;
        }""", label)
        pg.wait_for_timeout(700)
        head = pg.evaluate("() => { const t = document.body.innerText; const i = t.indexOf('AI 연결 설정'); return t.slice(i, i + 160).replace(/\\n/g, ' | '); }")
        pg.screenshot(path=f"shots-audit/m-ai-{nm}.png")
        print(f"{label} clicked={clicked} :: {head[:120]}")
    b.close()
srv.terminate()
