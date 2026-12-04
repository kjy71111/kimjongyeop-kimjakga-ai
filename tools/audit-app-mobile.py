#!/usr/bin/env python3
"""앱 내부 화면을 모바일(390px)로 순회한다 — 저장해 둔 프로젝트로 단계·하위단계를 바꿔 가며 찍는다.

    python3 tools/audit-app-mobile.py
결과: shots-audit/m-app-*.png, shots-audit/m-app.json
"""
import json, os, subprocess, time, urllib.request

PORT = 8097
BASE = f"http://127.0.0.1:{PORT}"
OUT = "shots-audit"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = "KJY-AUDIT"
PW = "TestAdminPassword1234"
os.makedirs(OUT, exist_ok=True)


def post(url, body, cookie=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **(cookie and {"Cookie": cookie} or {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}"), r.headers.get("Set-Cookie")


env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-appm-db.json", GATE="on", GATE_CACHE_MS="0",
           PORT=str(PORT), SESSION_SECRET="0123456789abcdef0123456789abcdef0123456789abcdef",
           ADMIN_PASSWORD=PW, PATH="/workspace/.tools/node-v22.23.5-linux-x64/bin:" + os.environ.get("PATH", ""))
srv = subprocess.Popen(["node", "tools/dev-gate-server.mjs"], cwd=ROOT, env=env,
                       stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
for _ in range(40):
    time.sleep(0.25)
    try:
        urllib.request.urlopen(BASE + "/welcome.html", timeout=2)
        break
    except Exception:
        pass

_, sc = post(BASE + "/api/admin", {"action": "login", "password": PW})
post(BASE + "/api/admin", {"action": "create", "count": 1, "code": CODE, "name": "김종엽", "memo": "검수", "days": 0},
     (sc or "").split(";")[0])
_, cs = post(BASE + "/api/session", {"action": "redeem", "code": CODE})
cookie = (cs or "").split(";")[0]

proj = json.load(open(os.path.join(OUT, "project.json"), encoding="utf-8"))
rows = []

SCREENS = [
    ("step1-1", 1, 1), ("step1-2", 1, 2), ("step1-3", 1, 3), ("step1-4", 1, 4), ("step1-5", 1, 5), ("step1-6", 1, 6),
    ("step2-1", 2, 1), ("step2-2", 2, 2),
    ("step3-1", 3, 1), ("step3-2", 3, 2), ("step3-4", 3, 4),
    ("step4-1", 4, 1), ("step4-7", 4, 7), ("step4-4", 4, 4), ("step4-5", 4, 5), ("step4-6", 4, 6),
    ("step5", 5, 1), ("step6", 6, 1), ("step7", 7, 1), ("step8", 8, 1),
]

MEASURE = """() => {
  const de = document.documentElement, iw = window.innerWidth, over = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.right > iw + 1 || r.left < -1) {
      over.push({tag: el.tagName.toLowerCase(), cls: String(el.className||'').slice(0,60),
                 text: (el.textContent||'').trim().replace(/\\s+/g,' ').slice(0,40),
                 l: Math.round(r.left), r: Math.round(r.right)});
      if (over.length > 15) break;
    }
  }
  // 너무 작은 글자(11px 미만) 세어 본다
  const tiny = [];
  for (const el of document.querySelectorAll('p,span,a,button,li,dd,dt,h1,h2,h3,label,div')) {
    if (el.children.length) continue;
    const t = (el.textContent||'').trim();
    if (!t) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 10.5) tiny.push({fs, t: t.slice(0,30)});
    if (tiny.length > 25) break;
  }
  return {overflowX: de.scrollWidth - de.clientWidth, over, tiny};
}"""

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    k, v = cookie.split("=", 1)
    for name, step, sub in SCREENS:
        data = [dict(x) for x in proj]
        data[0]["step"] = step
        data[0]["subStep"] = sub
        ctx = b.new_context(viewport={"width": 390, "height": 844},
                            user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36")
        ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
        ctx.add_init_script(
            ";(() => { localStorage.setItem('kimjakga.projects.v2', %s); localStorage.setItem('kimjakga.current.v2', %s); })()"
            % (json.dumps(json.dumps(data, ensure_ascii=False)), json.dumps(data[0]["id"])))
        pg = ctx.new_page()
        errs, perrs = [], []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: perrs.append(str(e)))
        pg.goto(BASE + "/", wait_until="load", timeout=30000)
        pg.wait_for_timeout(1600)
        m = pg.evaluate(MEASURE)
        h1 = pg.locator("h1").first.inner_text() if pg.locator("h1").count() else ""
        m.update({"screen": f"m-app-{name}", "h1": h1.replace("\n", " ")[:50], "err": perrs[-3:], "console": errs[-3:]})
        f = os.path.join(OUT, f"m-app-{name}.png")
        pg.screenshot(path=f, full_page=True)
        m["shot"] = f
        rows.append(m)
        print(f"[m-app-{name}] {m['h1'][:26]} x={m['overflowX']} over={len(m['over'])} tiny={len(m['tiny'])} err={len(perrs)}")
        # 메뉴 서랍
        if name == "step1-1":
            try:
                pg.get_by_role("button", name="메뉴").first.click(timeout=4000)
                pg.wait_for_timeout(700)
                pg.screenshot(path=os.path.join(OUT, "m-app-drawer.png"))
                print("  drawer ok")
            except Exception as e:
                print("  drawer 실패", str(e)[:80])
        ctx.close()
    b.close()

srv.terminate()
json.dump(rows, open(os.path.join(OUT, "m-app.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
