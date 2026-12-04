#!/usr/bin/env python3
"""모바일 AI 설정 탭이 실제로 눌리는지 확인."""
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


env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-tabs-db.json", GATE="on", GATE_CACHE_MS="0", PORT=str(PORT),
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
    for w, tag in ((390, "m"), (1440, "pc")):
        ctx = b.new_context(viewport={"width": w, "height": 844},
                            user_agent=None if w == 1440 else "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36")
        k, v = ck.split("=", 1)
        ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
        ctx.add_init_script(";(() => { localStorage.setItem('kimjakga.projects.v2', %s); localStorage.setItem('kimjakga.current.v2', %s); })()"
                            % (json.dumps(json.dumps(proj, ensure_ascii=False)), json.dumps(proj[0]["id"])))
        pg = ctx.new_page()
        pg.goto(BASE + "/")
        pg.wait_for_timeout(1600)
        if w == 1440:
            pg.locator("aside button").filter(has_text="AI 연결").first.click()
        else:
            pg.get_by_role("button", name="AI", exact=True).first.click()
        pg.wait_for_timeout(900)
        info = pg.evaluate("""() => {
          const d = document.querySelector('[role=dialog]') || document.body;
          const grid = d.querySelector('div.grid.grid-cols-3');
          if (!grid) return [];
          return [...grid.querySelectorAll('button')].map(t => ({
            t: t.textContent.trim(), sel: t.className.includes('bg-paper-warm') ? 'true' : 'false',
            r: (() => { const b = t.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; })()
          }));
        }""")
        print(tag, "tabs:", info)
        print("  modal?", pg.evaluate("() => ({dialogs: document.querySelectorAll('[role=dialog]').length, grids: document.querySelectorAll('div.grid').length, txt: document.body.innerText.slice(0,120).replace(/\\n/g,' ')})"))
        # 좌표로 차례로 클릭해서 실제로 바뀌는지 본다
        for i in range(len(info)):
            box = info[i]["r"]
            pg.mouse.click(box[0] + box[2] / 2, box[1] + box[3] / 2)
            pg.wait_for_timeout(500)
            state = pg.evaluate("""() => {
              const d = document.querySelector('[role=dialog]') || document.body;
              const grid = d.querySelector('div.grid.grid-cols-3');
              const sel = grid ? [...grid.querySelectorAll('button')].filter(b => b.className.includes('bg-paper-warm')).map(b => b.textContent.trim()) : [];
              const h = d.querySelector('h3, .label, strong');
              return {sel, text: (d.innerText || '').slice(0, 90).replace(/\\n/g, ' ')};
            }""")
            print(f"  click {info[i]['t']} -> selected={state['sel']} | {state['text'][:70]}")
        ctx.close()
    b.close()
srv.terminate()
