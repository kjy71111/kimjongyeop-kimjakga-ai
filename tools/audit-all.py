#!/usr/bin/env python3
"""전 화면 검수: 빌드된 dist를 실제 게이트 서버(GATE=on)로 띄워 PC(1440)·모바일(390)로 훑는다.

    npm run build && python3 tools/audit-all.py --phase static
    npm run build && python3 tools/audit-all.py --phase app-pc
    python3 tools/audit-all.py --phase app-mobile
    python3 tools/audit-all.py --phase live

결과: shots-audit/*.png, shots-audit/report.json
각 화면마다 콘솔 오류·페이지 오류·실패한 요청·깨진 이미지·가로 넘침을 기록한다.
"""
import argparse, json, os, subprocess, sys, time, urllib.request

PORT = 8097
BASE = f"http://127.0.0.1:{PORT}"
LIVE = "https://kimjongyeop-kimjakga-ai.vercel.app"
OUT = os.environ.get("OUT", "shots-audit")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = "KJY-AUDIT"
ADMIN_PW = "TestAdminPassword1234"
os.makedirs(OUT, exist_ok=True)

PC = {"width": 1440, "height": 900}
MOB = {"width": 390, "height": 844}

MEASURE = """() => {
  const de = document.documentElement;
  const iw = window.innerWidth;
  const over = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.right > iw + 1 || r.left < -1) {
      const st = getComputedStyle(el);
      if (st.position === 'fixed' && r.left < 0 && r.right <= iw + 1) continue;
      over.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 90),
                  text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 50),
                  left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
      if (over.length > 25) break;
    }
  }
  const clipped = [];
  for (const el of document.querySelectorAll('h1,h2,h3,p,span,a,button,dd,dt,li')) {
    if (el.children.length) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') {
      clipped.push({ text: (el.textContent || '').trim().slice(0, 40), sw: el.scrollWidth, cw: el.clientWidth });
    }
    if (clipped.length > 15) break;
  }
  const broken = [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.currentSrc || i.src);
  return { overflowX: de.scrollWidth - de.clientWidth, scrollW: de.scrollWidth, innerW: iw,
           over, clipped, broken, title: document.title };
}"""


def post(url, body, cookie=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **(cookie and {"Cookie": cookie} or {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}"), r.headers.get("Set-Cookie")


def start_server():
    env = dict(os.environ)
    env.update({
        "LOCAL_DB": "1",
        "LOCAL_DB_PATH": f"/tmp/kg-audit-db.json",
        "GATE": "on",
        "GATE_CACHE_MS": "0",
        "PORT": str(PORT),
        "SESSION_SECRET": "0123456789abcdef0123456789abcdef0123456789abcdef",
        "ADMIN_PASSWORD": ADMIN_PW,
        "PATH": "/workspace/.tools/node-v22.23.5-linux-x64/bin:" + os.environ.get("PATH", ""),
    })
    try:
        os.remove("/tmp/kg-audit-db.json")
    except OSError:
        pass
    srv = subprocess.Popen(["node", "tools/dev-gate-server.mjs"], cwd=ROOT, env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(40):
        time.sleep(0.25)
        try:
            urllib.request.urlopen(BASE + "/welcome.html", timeout=2)
            return srv
        except Exception:
            pass
    raise SystemExit("서버가 뜨지 않았습니다")


class Audit:
    def __init__(self, browser):
        self.b = browser
        self.rows = []

    def ctx(self, vp, storage=None):
        c = self.b.new_context(viewport=vp, device_scale_factor=1,
                               user_agent=None if vp == PC else
                               "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36")
        if storage:
            c.add_init_script(storage)
        return c

    def visit(self, ctx, name, url, wait="load", settle=1100, full=True, prep=None):
        """페이지 하나를 열고 계측·스크린샷."""
        pg = ctx.new_page()
        errs, pageerrs, failed = [], [], []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: pageerrs.append(str(e)))
        pg.on("response", lambda r: failed.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        try:
            pg.goto(url, wait_until=wait, timeout=30000)
        except Exception as e:
            pageerrs.append(f"goto: {e}")
        pg.wait_for_timeout(settle)
        if prep:
            prep(pg)
            pg.wait_for_timeout(600)
        try:
            m = pg.evaluate(MEASURE)
        except Exception as e:
            m = {"error": str(e)}
        m.update({"screen": name, "url": url, "console": errs, "pageerror": pageerrs,
                  "http4xx": [f for f in failed if f.split()[0] not in ("304",)]})
        f = os.path.join(OUT, name + ".png")
        try:
            pg.screenshot(path=f, full_page=full)
            m["shot"] = f
        except Exception as e:
            m["shot_error"] = str(e)
        self.rows.append(m)
        print(f"[{name}] {m.get('innerW')}px overflowX={m.get('overflowX')} over={len(m.get('over') or [])} "
              f"clip={len(m.get('clipped') or [])} broken={len(m.get('broken') or [])} "
              f"console={len(m.get('console') or [])} pageerr={len(m.get('pageerr') or m.get('pageerror') or [])} "
              f"4xx={len(m.get('http4xx') or [])}")
        pg.close()
        return m


def static_pages(a, ctx, tag):
    a.visit(ctx, f"welcome-{tag}", BASE + "/welcome.html")
    a.visit(ctx, f"guide-{tag}", BASE + "/guide.html", settle=1600)
    a.visit(ctx, f"gate-{tag}", BASE + "/gate.html", full=False)
    # 관리자: 로그인 화면
    a.visit(ctx, f"admin-login-{tag}", BASE + "/admin.html", full=False)

    def login(pg):
        pg.fill('input[type="password"]', ADMIN_PW)
        pg.click('button:has-text("로그인")')
        pg.wait_for_timeout(1200)

    a.visit(ctx, f"admin-{tag}", BASE + "/admin.html", prep=login, settle=900)


def live_pages(a, ctx, tag):
    a.visit(ctx, f"live-welcome-{tag}", LIVE + "/welcome.html")
    a.visit(ctx, f"live-guide-{tag}", LIVE + "/guide.html", settle=2000)
    a.visit(ctx, f"live-gate-{tag}", LIVE + "/gate.html", full=False)
    a.visit(ctx, f"live-admin-{tag}", LIVE + "/admin.html", full=False)


def redeem_cookie():
    _, sc = post(BASE + "/api/session", {"action": "redeem", "code": CODE})
    return (sc or "").split(";")[0].strip()


def make_code():
    _, sc = post(BASE + "/api/admin", {"action": "login", "password": ADMIN_PW})
    cookie = (sc or "").split(";")[0]
    post(BASE + "/api/admin", {"action": "create", "count": 1, "code": CODE, "name": "김종엽",
                               "phone": "010-4732-0436", "email": "kjy7111@gmail.com", "memo": "검수용", "days": 0}, cookie)
    post(BASE + "/api/apply", {"name": "메일 시험(김비서)", "email": "test@example.com", "phone": "010-0000-0000",
                               "job": "변호사", "purpose": "검수용 시험 신청입니다. 관리자 화면 확인용."})


def current_projects(pg):
    return pg.evaluate("() => localStorage.getItem('kimjakga.projects.v2')")


def seed_script(proj_json, cur_id_js="null"):
    return f"""() => {{
  localStorage.setItem('kimjakga.projects.v2', {json.dumps(json.dumps(proj_json) if isinstance(proj_json, (dict, list)) else proj_json)});
}}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--phase", required=True)
    ap.add_argument("--vp", default="pc")
    args = ap.parse_args()

    srv = None
    need_local = not args.phase.startswith("live")
    if need_local:
        srv = start_server()
        make_code()
    cookie = redeem_cookie() if need_local else None

    from playwright.sync_api import sync_playwright
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--no-sandbox"])
            a = Audit(b)
            vps = [("pc", PC), ("mobile", MOB)] if args.vp == "both" else [("pc", PC) if args.vp == "pc" else ("mobile", MOB)]
            for tag, vp in vps:
                ctx = a.ctx(vp)
                if cookie:
                    k, v = cookie.split("=", 1)
                    ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
                if args.phase == "static":
                    static_pages(a, ctx, tag)
                elif args.phase == "live":
                    live_pages(a, ctx, tag)
                elif args.phase == "app-pc":
                    app_walk(a, ctx, b)
                elif args.phase == "app-mobile":
                    app_mobile(a, ctx, b)
                ctx.close()
            b.close()
    finally:
        if srv:
            srv.terminate()
    path = os.path.join(OUT, f"report-{args.phase}-{args.vp}.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(a.rows, fh, ensure_ascii=False, indent=1)
    print("saved", path)


# ----------------------------------------------------------------- 앱 순회
def app_walk(a, ctx, b):
    """PC에서 1→8단계를 실제로 눌러 가며 화면을 찍는다."""
    pg = ctx.new_page()
    errs, pageerrs = [], []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: pageerrs.append(str(e)))

    def snap(name, full=True):
        pg.wait_for_timeout(500)
        try:
            m = pg.evaluate(MEASURE)
        except Exception as e:
            m = {"error": str(e)}
        m.update({"screen": name, "url": pg.url, "console": errs[-8:], "pageerror": pageerrs[-8:]})
        f = os.path.join(OUT, name + ".png")
        pg.screenshot(path=f, full_page=full)
        m["shot"] = f
        a.rows.append(m)
        print(f"[{name}] overflowX={m.get('overflowX')} over={len(m.get('over') or [])} "
              f"clip={len(m.get('clipped') or [])} broken={len(m.get('broken') or [])} "
              f"err={len(pageerrs)} console={len(errs)}")
        return m

    def click(text, exact=False, timeout=8000):
        pg.get_by_role("button", name=text, exact=exact).first.click(timeout=timeout)
        pg.wait_for_timeout(700)

    pg.goto(BASE + "/", wait_until="load", timeout=30000)
    pg.wait_for_timeout(1800)
    snap("app-01-step1-1")

    # 1단계
    pg.get_by_role("button", name="형사").first.click()  # 분야 묶음 탭
    pg.wait_for_timeout(400)
    snap("app-01-step1-1-law")
    pg.get_by_role("button", name="형사 사건").first.click()
    pg.wait_for_timeout(600)
    snap("app-01-step1-2")
    pg.get_by_role("button", name="다음").first.click()
    pg.wait_for_timeout(400)
    pg.get_by_role("button").filter(has_text="첫 상담").first.click()
    pg.wait_for_timeout(400)
    snap("app-01-step1-2-picked")
    click("다음")
    snap("app-01-step1-3")
    pg.get_by_role("button", name="직접 맡아").first.click()
    pg.wait_for_timeout(300)
    click("다음")
    pg.fill("#exp", "형사 사건 15년, 첫 상담에서 늘 같은 질문을 받았습니다. 변호사 대상 AI 실무 강의를 3년째 하고 있습니다.")
    pg.wait_for_timeout(300)
    snap("app-01-step1-4")
    pg.get_by_role("button", name="후보 100").first.click()
    pg.wait_for_timeout(300)
    pg.get_by_role("button", name="후보 18개 받기").first.click()
    pg.wait_for_timeout(2600)
    snap("app-01-step1-5")
    pg.get_by_role("button", name="나머지").first.click()
    pg.wait_for_timeout(500)
    snap("app-01-step1-5-all")
    pg.locator("main button").filter(has_text="책").first.click()
    pg.wait_for_timeout(500)
    click("다음")
    snap("app-01-step1-6")
    click("확정")   # 6단계 확정 버튼
    pg.wait_for_timeout(600)
    snap("app-02-step2-1")

    # 2단계
    pg.get_by_role("button", name="보고서 만들기").first.click()
    pg.wait_for_timeout(3000)
    snap("app-02-step2-2")

    # 3단계
    pg.get_by_role("button", name="건너뛰").first.click() if pg.get_by_role("button", name="건너뛰").count() else None
    pg.wait_for_timeout(800)
    snap("app-03-step3-1")

    pg.evaluate("() => window.scrollTo(0,0)")
    print("  -> 저장 상태:", pg.evaluate("() => localStorage.getItem('kimjakga.projects.v2')")[:200])
    return a.rows


if __name__ == "__main__":
    main()
