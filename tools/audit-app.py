#!/usr/bin/env python3
"""앱 내부 전 화면 순회(PC) — 1단계부터 8단계, 메뉴·모달까지 실제로 눌러 가며 찍는다.

    npm run build && python3 tools/audit-app.py
결과: shots-audit/app-*.png, shots-audit/app-walk.json, shots-audit/project.json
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


env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-app-db.json", GATE="on", GATE_CACHE_MS="0",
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

rows, log = [], []

MEASURE = """() => {
  const de = document.documentElement, iw = window.innerWidth, over = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.right > iw + 1 || r.left < -1) {
      over.push({tag: el.tagName.toLowerCase(), cls: String(el.className||'').slice(0,70),
                 text: (el.textContent||'').trim().replace(/\\s+/g,' ').slice(0,40),
                 left: Math.round(r.left), right: Math.round(r.right)});
      if (over.length > 20) break;
    }
  }
  const broken = [...document.images].filter(i => !i.complete || i.naturalWidth === 0).map(i => i.currentSrc || i.src);
  return {overflowX: de.scrollWidth - de.clientWidth, over, broken};
}"""

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    k, v = cookie.split("=", 1)
    ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
    pg = ctx.new_page()
    errs, perrs = [], []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: perrs.append(str(e)))

    def snap(name, full=True):
        pg.wait_for_timeout(450)
        m = pg.evaluate(MEASURE)
        h1 = pg.locator("h1").first.inner_text() if pg.locator("h1").count() else ""
        m.update({"screen": name, "h1": h1.replace("\n", " ")[:70], "console": errs[-6:], "pageerror": perrs[-6:]})
        f = os.path.join(OUT, name + ".png")
        pg.screenshot(path=f, full_page=full)
        m["shot"] = f
        rows.append(m)
        print(f"[{name}] {m['h1'][:34]} | over={len(m['over'])} x={m['overflowX']} err={len(perrs)} broken={len(m['broken'])}")
        return m

    def click(name, exact=False, timeout=6000, wait=800):
        try:
            pg.get_by_role("button", name=name, exact=exact).first.click(timeout=timeout)
        except Exception as e:
            log.append(f"FAIL click {name}")
            print("  !! click 실패:", name)
            return False
        pg.wait_for_timeout(wait)
        return True

    def click_text(txt, timeout=6000, wait=800, scope="main"):
        try:
            pg.locator(f"{scope} button").filter(has_text=txt).first.click(timeout=timeout)
        except Exception as e:
            log.append(f"FAIL click_text {txt}")
            print("  !! click_text 실패:", txt)
            return False
        pg.wait_for_timeout(wait)
        return True

    pg.goto(BASE + "/", wait_until="load", timeout=30000)
    pg.wait_for_timeout(2200)
    snap("app-01-step1-1")

    click_text("형사 사례집")
    snap("app-01-step1-2")
    pg.locator("main button").filter(has_text="“").first.click()
    pg.wait_for_timeout(400)
    click("다음")
    snap("app-01-step1-3")
    click_text("직접 맡아")
    click("다음")
    pg.fill("#exp", "형사 사건 15년, 첫 상담에서 늘 같은 질문을 받았습니다. 변호사 대상 AI 실무 강의를 3년째 하고 있습니다.")
    snap("app-01-step1-4")
    click_text("후보 18개 받기", wait=3200)
    snap("app-01-step1-5")
    click_text("나머지 10개 더 보기")
    snap("app-01-step1-5-all")
    click_text("찾는 독자 많음")
    snap("app-01-step1-5-picked")
    click_text("다음", wait=900)
    snap("app-01-step1-6")
    click("이 후보로 확정", wait=1200)

    snap("app-02-step2-1")
    click_text("자료 조사 시작", wait=5000)
    snap("app-02-step2-2")
    click_text("목차 짜러 가기", wait=1200)

    snap("app-03-step3-1")
    click("인터뷰 시작", wait=900)
    snap("app-03-step3-2")
    for _ in range(9):
        if pg.get_by_role("button", name="건너뛰기").count():
            pg.get_by_role("button", name="건너뛰기").first.click()
            pg.wait_for_timeout(300)
        else:
            break
    pg.wait_for_timeout(5000)
    snap("app-03-step3-3")
    pg.wait_for_timeout(3500)
    snap("app-03-step3-4")
    click_text("이 목차로 확정", wait=900)
    snap("app-03-step3-4-confirmed")
    click_text("원고 쓰러 가기", wait=1200)

    snap("app-04-step4-1")
    click_text("장별 개요 만들기", wait=8000)
    snap("app-04-step4-7")
    click_text("모두 확정", wait=800)
    snap("app-04-step4-7-confirmed")
    click_text("확정한 개요로 본문 쓰기", wait=2500)
    snap("app-04-step4-2-writing")
    for _ in range(60):
        pg.wait_for_timeout(1500)
        if pg.get_by_role("button", name="쓴 원고 보기").count():
            break
    snap("app-04-step4-2-done")
    click("쓴 원고 보기", wait=900)
    snap("app-04-step4-4")
    click_text("장별로 고치기", wait=900)
    snap("app-04-step4-5")
    click_text("편집 마치기", wait=900)
    snap("app-04-step4-6")
    click_text("원고 다듬으러 가기", wait=1200)

    # 5단계
    snap("app-05-step5-1")
    click_text("다듬기 적용", wait=4500)
    snap("app-05-step5-1-done")
    click_text("표지 만들러 가기", wait=1200)
    snap("app-06-step6-1")
    click_text("본문 디자인으로", wait=1200)
    snap("app-07-step7-1")
    click_text("완성 파일 만들기", wait=1200)
    snap("app-08-step8-1")
    click_text("이 책 저장하기", wait=900)
    snap("app-08-step8-saved")

    proj = pg.evaluate("() => localStorage.getItem('kimjakga.projects.v2')")
    open(os.path.join(OUT, "project.json"), "w", encoding="utf-8").write(proj or "[]")

    # 메뉴·모달
    def nav(label, wait=1200):
        try:
            pg.locator("aside button").filter(has_text=label).first.click(timeout=5000)
        except Exception:
            log.append(f"FAIL nav {label}")
            print("  !! nav 실패:", label)
            return False
        pg.wait_for_timeout(wait)
        return True

    nav("판매 페이지"); snap("app-page-detail")
    nav("실습 자료"); snap("app-page-addons")
    nav("내 저자 프로필"); snap("app-page-author")
    nav("만든 이"); snap("app-page-about")
    nav("집필실"); snap("app-page-write")

    # AI 설정 창 5개 탭
    pg.locator("aside button").filter(has_text="AI 연결").first.click()
    pg.wait_for_timeout(1000)
    for tab, name in (("기본 엔진", "demo"), ("구독 웹 연동", "web"), ("Gemini", "gemini"), ("Claude", "anthropic"), ("OpenAI", "openai")):
        ok = False
        for how in ("tab", "button"):
            try:
                pg.get_by_role(how, name=tab).first.click(timeout=2500)
                ok = True
                break
            except Exception:
                pass
        if not ok:
            try:
                pg.locator("[role=dialog] button").filter(has_text=tab).first.click(timeout=2500)
                ok = True
            except Exception:
                pass
        if not ok:
            log.append(f"FAIL ai tab {tab}")
        pg.wait_for_timeout(700)
        snap(f"app-ai-{name}", full=False)
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(700)

    # 원고 서가
    pg.locator("aside button").filter(has_text="원고 서가 열기").first.click()
    pg.wait_for_timeout(1000)
    snap("app-library", full=False)
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(400)

    # 사용설명서 링크(사이드바) 존재 확인
    info = pg.evaluate("() => { const a=[...document.querySelectorAll('aside a')].find(x=>x.textContent.includes('사용설명서')); return a ? {href:a.getAttribute('href'), target:a.getAttribute('target')} : null }")
    log.append(f"sidebar guide link: {info}")
    print("sidebar guide link:", info)

    b.close()

srv.terminate()
json.dump(rows, open(os.path.join(OUT, "app-walk.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("FAILS:", *log, sep="\n  ")
