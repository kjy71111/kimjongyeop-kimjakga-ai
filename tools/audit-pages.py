#!/usr/bin/env python3
"""판매 페이지·실습 자료·저자 프로필을 실제로 만들어 채운 뒤 PC·모바일로 찍는다."""
import json, os, subprocess, time, urllib.request

PORT = 8097
BASE = f"http://127.0.0.1:{PORT}"
OUT = "shots-audit"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE, PW = "KJY-AUDIT", "TestAdminPassword1234"
os.makedirs(OUT, exist_ok=True)


def post(url, body, cookie=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **(cookie and {"Cookie": cookie} or {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}"), r.headers.get("Set-Cookie")


env = dict(os.environ, LOCAL_DB="1", LOCAL_DB_PATH="/tmp/kg-pages-db.json", GATE="on", GATE_CACHE_MS="0",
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
post(BASE + "/api/admin", {"action": "create", "count": 1, "code": CODE, "name": "김종엽", "memo": "검수", "days": 0}, (sc or "").split(";")[0])
_, cs = post(BASE + "/api/session", {"action": "redeem", "code": CODE})
cookie = (cs or "").split(";")[0]
proj = json.load(open(os.path.join(OUT, "project.json"), encoding="utf-8"))

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    for tag, vp in (("pc", {"width": 1440, "height": 900}), ("m", {"width": 390, "height": 844})):
        ctx = b.new_context(viewport=vp, user_agent=None if tag == "pc" else
                            "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Mobile Safari/537.36")
        k, v = cookie.split("=", 1)
        ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
        ctx.add_init_script(";(() => { localStorage.setItem('kimjakga.projects.v2', %s); localStorage.setItem('kimjakga.current.v2', %s); })()"
                            % (json.dumps(json.dumps(proj, ensure_ascii=False)), json.dumps(proj[0]["id"])))
        pg = ctx.new_page()
        pg.goto(BASE + "/", wait_until="load", timeout=30000)
        pg.wait_for_timeout(1800)
        if tag == "m":
            pg.get_by_role("button", name="메뉴").first.click()
            pg.wait_for_timeout(600)
            scope = "aside"
        else:
            scope = "aside"

        def nav(label):
            pg.locator("button:visible").filter(has_text=label).first.click(timeout=6000)
            pg.wait_for_timeout(1000)
            if tag == "m":
                # 서랍이 닫혔는지 확인, 닫히지 않았으면 오버레이 클릭
                if pg.locator("aside").count() and pg.locator("aside").first.is_visible():
                    try:
                        pg.mouse.click(370, 400)
                    except Exception:
                        pass
                pg.wait_for_timeout(500)

        # 판매 페이지 → 문안 만들기
        nav("판매 페이지")
        try:
            pg.get_by_role("button", name="상세페이지 만들기").first.click(timeout=6000)
            pg.wait_for_timeout(4500)
        except Exception as e:
            print("detail generate 실패", str(e)[:80])
        pg.screenshot(path=os.path.join(OUT, f"page-detail-{tag}.png"), full_page=True)
        print(f"page-detail-{tag}")

        if tag == "m":
            pg.get_by_role("button", name="메뉴").first.click(); pg.wait_for_timeout(600)
        nav("실습 자료")
        try:
            for nm in ("추가 상품 기획하기", "실습 자료 만들기", "워크시트 만들기"):
                if pg.get_by_role("button", name=nm).count():
                    pg.get_by_role("button", name=nm).first.click(timeout=6000)
                    break
            pg.wait_for_timeout(4500)
        except Exception as e:
            print("addons generate 실패", str(e)[:80])
        pg.screenshot(path=os.path.join(OUT, f"page-addons-{tag}.png"), full_page=True)
        print(f"page-addons-{tag}")

        if tag == "m":
            pg.get_by_role("button", name="메뉴").first.click(); pg.wait_for_timeout(600)
        nav("내 저자 프로필")
        pg.screenshot(path=os.path.join(OUT, f"page-author-{tag}.png"), full_page=True)
        print(f"page-author-{tag}")

        # 원고 서가 모달
        if tag == "m":
            pg.get_by_role("button", name="메뉴").first.click(); pg.wait_for_timeout(600)
        try:
            pg.locator("button:visible").filter(has_text="원고 서가 열기").first.click(timeout=6000)
            pg.wait_for_timeout(900)
            pg.screenshot(path=os.path.join(OUT, f"library-{tag}.png"), full_page=False)
            print(f"library-{tag}")
            pg.keyboard.press("Escape")
        except Exception as e:
            print("library 실패", str(e)[:60])

        # AI 설정 모달
        if tag == "m":
            try:
                pg.get_by_role("button", name="메뉴").first.click(); pg.wait_for_timeout(600)
            except Exception:
                pass
        try:
            pg.locator("button:visible").filter(has_text="AI 연결").first.click(timeout=6000)
            pg.wait_for_timeout(900)
            for tab, nm in (("기본 엔진", "demo"), ("구독 웹 연동", "web"), ("Gemini", "gemini"), ("Claude", "anthropic"), ("OpenAI", "openai")):
                try:
                    pg.get_by_role("tab", name=tab).first.click(timeout=3000)
                except Exception:
                    pg.locator("button").filter(has_text=tab).first.click(timeout=3000)
                pg.wait_for_timeout(600)
                pg.screenshot(path=os.path.join(OUT, f"ai-{nm}-{tag}.png"), full_page=False)
            print("ai modal ok")
        except Exception as e:
            print("ai modal 실패", str(e)[:80])
        ctx.close()
    b.close()
srv.terminate()
