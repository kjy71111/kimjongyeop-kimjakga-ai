#!/usr/bin/env python3
"""책 규모(3단계)·장별 분량(4단계) 화면 점검 — PC 1440px·휴대폰 390px로 찍는다.

    npm run build && python3 tools/shot-scale.py
"""
import json, os, subprocess, time, urllib.request

PORT = 8097
BASE = f"http://127.0.0.1:{PORT}"
OUT = os.environ.get("SHOT_DIR", "shots-scale")
os.makedirs(OUT, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

env = dict(os.environ)
env.update({
    "LOCAL_DB": "1",
    "LOCAL_DB_PATH": "/tmp/kg-scale-db.json",
    "GATE": "on",
    "GATE_CACHE_MS": "0",
    "PORT": str(PORT),
    "SESSION_SECRET": "0123456789abcdef0123456789abcdef0123456789abcdef",
    "ADMIN_PASSWORD": "TestAdminPassword1234",
})
try:
    os.remove("/tmp/kg-scale-db.json")
except OSError:
    pass
srv = subprocess.Popen(["node", "tools/dev-gate-server.mjs"], cwd=ROOT, env=env,
                       stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
time.sleep(1.6)


def post(path, body, cookie=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **({"Cookie": cookie} if cookie else {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}"), r.headers.get("Set-Cookie")


PROJ = {
    "id": "bk-shot",
    "createdAt": 1,
    "updatedAt": 1,
    "title": "",
    "step": 3,
    "subStep": 1,
    "fieldId": "law-criminal",
    "niche": "갑자기 경찰 조사 출석 요구를 받았어요",
    "relation": "done",
    "experience": "경찰 조사 출석 요구를 받고 준비 없이 갔다가 크게 당황했던 일이 있습니다.",
    "mixGlobal": True,
    "topics": [{"id": "topic-1", "title": "경찰 조사 전에 준비해야 할 것", "subtitle": "처음 받는 사람을 위한 순서",
                "demand": "very-high", "badges": ["찾는 독자 많음"], "target": "처음 조사 출석을 앞둔 사람",
                "hook": "준비만 해도 조사의 절반은 끝난다", "outline": [], "rank": 1}],
    "selectedTopicId": "topic-1",
    "research": {"youtube": True, "papers": True, "depth": "normal", "ownMaterial": "", "attachments": [], "done": False, "report": None},
    "interview": [],
    "outlineConfirmed": False,
    "chapters": [],
    "writeMode": "all",
    "tone": "expert",
    "cover": {"title": "", "subtitle": "", "author": "김종엽", "style": "deep-navy", "tagline": ""},
    "topicCount": 18,
    "bookScale": "practical",
    "targetChars": 5000,
}


def login():
    post("/api/apply", {"name": "시험 사용자", "email": "test@example.com", "phone": "010-0000-0000",
                        "job": "강사", "purpose": "책 규모 화면 점검"})
    _, sc = post("/api/admin", {"action": "login", "password": "TestAdminPassword1234"})
    cookie = (sc or "").split(";")[0]
    apps, _ = post("/api/admin", {"action": "apps"}, cookie)
    res, _ = post("/api/admin", {"action": "approve", "id": apps["rows"][0]["id"], "days": 30}, cookie)
    code = res.get("code", "")
    _, sc2 = post("/api/session", {"action": "redeem", "code": code})
    return (sc2 or "").split(";")[0], cookie


try:
    sess, admin = login()
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = pw.chromium.launch()

        def page(w, h):
            ctx = b.new_context(viewport={"width": w, "height": h})
            k, v = sess.split("=", 1)
            ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
            ctx.add_init_script(
                "localStorage.setItem('kimjakga.current.v2','bk-shot');"
                "localStorage.setItem('kimjakga.projects.v2', JSON.stringify([%s]));" % json.dumps(PROJ)
            )
            return ctx, ctx.new_page()

        def shot(pg, name, full=True):
            f = os.path.join(OUT, name + ".png")
            pg.screenshot(path=f, full_page=full)
            print(f)

        # 1) 3단계 책 규모 (PC·모바일)
        for name, w, h in (("s3-pc", 1440, 980), ("s3-mobile", 390, 844)):
            ctx, pg = page(w, h)
            pg.goto(BASE + "/", wait_until="load", timeout=20000)
            pg.wait_for_timeout(900)
            shot(pg, name)
            ctx.close()

        # 1-2) 기본(실용 전자책) 목차가 예전처럼 7장으로 나오는지
        ctx, pg = page(1440, 980)
        pg.goto(BASE + "/", wait_until="load", timeout=20000)
        pg.wait_for_timeout(700)
        pg.get_by_role("button", name="인터뷰 없이 목차 짜기").click()
        pg.wait_for_timeout(3200)
        print("practical:", pg.locator("text=총 ").first.inner_text().replace("\n", " "))
        shot(pg, "s3-outline7-pc")
        ctx.close()

        # 2) 전문서 규모로 목차 만들기 → 확정 → 4단계 준비 화면
        for tag, w, h in (("pc", 1440, 980), ("mobile", 390, 844)):
            ctx, pg = page(w, h)
            pg.goto(BASE + "/", wait_until="load", timeout=20000)
            pg.wait_for_timeout(800)
            pg.get_by_role("button", name="전문서·완전판").click()
            pg.wait_for_timeout(200)
            shot(pg, f"s3-scale-{tag}")
            pg.get_by_role("button", name="인터뷰 없이 목차 짜기").click()
            pg.wait_for_timeout(3500)
            shot(pg, f"s3-outline22-{tag}")
            print(tag, "chapters:", pg.locator("text=총 ").first.inner_text().replace("\n", " "))
            pg.get_by_role("button", name="이 목차로 확정").click()
            pg.wait_for_timeout(400)
            pg.get_by_role("button", name="원고 쓰러 가기").click()
            pg.wait_for_timeout(900)
            shot(pg, f"s4-prep-{tag}")
            print(tag, "volume:", pg.locator("text=예상 전체 분량").first.locator("xpath=..").inner_text().replace("\n", " "))
            pg.get_by_role("button", name="10,000자").click()
            pg.wait_for_timeout(300)
            shot(pg, f"s4-prep-10000-{tag}")
            print(tag, "volume(10k):", pg.locator("text=예상 전체 분량").first.locator("xpath=..").inner_text().replace("\n", " "))
            if tag == "pc":
                # 3) 기본 엔진으로 22장 초고를 끝까지 쓰는지
                pg.get_by_role("button", name="장별 개요 만들기").click()
                pg.wait_for_timeout(2500)
                shot(pg, "s4-briefs22-pc")
                pg.get_by_role("button", name="모두 확정").click()
                pg.wait_for_timeout(400)
                pg.get_by_role("button", name="확정한 개요로 본문 쓰기").click()
                for _ in range(60):
                    pg.wait_for_timeout(1000)
                    if pg.locator("text=초고가 나왔어요").count():
                        break
                pg.wait_for_timeout(600)
                shot(pg, "s4-done22-pc")
                print("written:", pg.locator("text=초고가 나왔어요").count(),
                      pg.locator("h1", has_text="초고가 나왔어요").count())
                print("summary:", pg.locator("text=장 ·").first.inner_text().replace("\n", " ") if pg.locator("text=장 ·").count() else "-")
            ctx.close()

        b.close()
finally:
    srv.terminate()
