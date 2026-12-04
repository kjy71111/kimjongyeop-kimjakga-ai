#!/usr/bin/env python3
"""가독성 점검: 글자 크기·줄간격·색 대비·keep-all·가로 넘침.

    npm run build && python3 tools/audit-typo.py
결과: shots-audit/typo.json + 콘솔 요약
"""
import json, os, subprocess, time, urllib.request

PORT = 8097
BASE = f"http://127.0.0.1:{PORT}"
OUT = "shots-audit"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = "KJY-AUDIT"
PW = "TestAdminPassword1234"
JS = open(os.path.join(ROOT, "tools/js/typo.js"), encoding="utf-8").read()


def post(url, body, cookie=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **(cookie and {"Cookie": cookie} or {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}"), r.headers.get("Set-Cookie")


env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-typo-db.json", GATE="on", GATE_CACHE_MS="0",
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
admin_cookie = (sc or "").split(";")[0]
post(BASE + "/api/admin", {"action": "create", "count": 1, "code": CODE, "name": "김종엽", "memo": "검수", "days": 0}, admin_cookie)
_, cs = post(BASE + "/api/session", {"action": "redeem", "code": CODE})
cookie = (cs or "").split(";")[0]

proj = json.load(open(os.path.join(OUT, "project.json"), encoding="utf-8"))

TARGETS = [
    ("welcome", "/welcome.html", None, None),
    ("guide", "/guide.html", None, None),
    ("gate", "/gate.html", None, None),
    ("admin", "/admin.html", admin_cookie, None),
    ("app-step1", "/", cookie, 1),
    ("app-step8", "/", cookie, 8),
]

from playwright.sync_api import sync_playwright
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    for width, tag in ((1440, "pc"), (390, "m")):
        for name, path, ck, step in TARGETS:
            ctx = b.new_context(viewport={"width": width, "height": 900},
                                user_agent=None if width == 1440 else
                                "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36")
            if ck:
                k, v = ck.split("=", 1)
                ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
            if step:
                data = [dict(x) for x in proj]
                data[0]["step"] = step
                data[0]["subStep"] = 1
                ctx.add_init_script(";(() => { localStorage.setItem('kimjakga.projects.v2', %s); localStorage.setItem('kimjakga.current.v2', %s); })()"
                                    % (json.dumps(json.dumps(data, ensure_ascii=False)), json.dumps(data[0]["id"])))
            pg = ctx.new_page()
            pg.goto(BASE + path, wait_until="load", timeout=30000)
            pg.wait_for_timeout(1600)
            # 화면 전체를 훑어 지연 로딩 콘텐츠까지 반영
            h = pg.evaluate("() => document.documentElement.scrollHeight")
            y = 0
            while y < min(h, 12000):
                pg.evaluate(f"() => window.scrollTo(0,{y})")
                pg.wait_for_timeout(120)
                y += 700
            pg.evaluate("() => window.scrollTo(0,0)")
            pg.wait_for_timeout(300)
            try:
                r = pg.evaluate(JS)
            except Exception as e:
                r = {"error": str(e)}
            r["target"] = f"{name}-{tag}"
            res[f"{name}-{tag}"] = r
            print(f"[{name}-{tag}] 글자{ r.get('count')} 작음{len(r.get('small') or [])} 대비낮음{len(r.get('lowContrast') or [])} "
                  f"keep-all아님{len(r.get('notKeepAll') or [])} 가로넘침{r.get('docOverflowX')} body{r.get('bodyFont')}/{r.get('bodyLineHeight')}")
            ctx.close()
    b.close()
srv.terminate()
json.dump(res, open(os.path.join(OUT, "typo.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
