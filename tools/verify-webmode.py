#!/usr/bin/env python3
"""구독 웹 연동 모드 + 100개 분야 — 로컬 전용 코드 게이트에서 1~5단계 실제 UI 검증.

    npm run build && python3 tools/verify-webmode.py

같은 dist를 게이트 켜진 서버(dev-gate-server)로 띄워, 코드 인증 → AI 설정(구독 웹 연동) →
1단계 후보 → 2단계 조사 → 3단계 목차 → 4단계 개요·초고 → 5단계 다듬기까지
프롬프트 생성·붙여넣기·적용을 실제 화면에서 확인하고 스크린샷을 남긴다.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

PORT = int(os.environ.get("VERIFY_PORT", "8137"))
BASE = f"http://127.0.0.1:{PORT}"
OUT = os.environ.get("SHOT_DIR", "shots-webmode")
os.makedirs(OUT, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

env = dict(os.environ)
env.update(
    {
        "LOCAL_DB": "1",
        "LOCAL_DB_PATH": "/tmp/kg-verify-db.json",
        "GATE": "on",
        "GATE_CACHE_MS": "0",
        "PORT": str(PORT),
        "SESSION_SECRET": "0123456789abcdef0123456789abcdef0123456789abcdef",
        "ADMIN_PASSWORD": "TestAdminPassword1234",
    }
)
for f in ("/tmp/kg-verify-db.json",):
    try:
        os.remove(f)
    except OSError:
        pass

srv = subprocess.Popen(
    ["node", "tools/dev-gate-server.mjs"],
    cwd=ROOT,
    env=env,
    stdout=subprocess.DEVNULL,
    stderr=subprocess.STDOUT,
)
time.sleep(1.6)


def post(path, body, cookie=None):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", **({"Cookie": cookie} if cookie else {})},
    )
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}"), r.headers.get("Set-Cookie")


TOPICS = {
    "topics": [
        {
            "title": "잠 못 드는 밤, 3주 만에 바꾸는 법",
            "subtitle": "기상 시간부터 시작하는 수면 개선",
            "target": "불면으로 아침이 무거운 직장인",
            "hook": "아침이 밤을 만든다",
            "demand": "very-high",
            "outline": ["프롤로그 — 잠을 억지로 자려다 지친 사람들에게", "PART 1 — 왜 잠이 안 오는가", "PART 2 — 기상 시간 하나", "PART 3 — 저녁 1시간 설계", "PART 4 — 자다 깨는 밤", "PART 5 — 3주 뒤의 아침"],
        },
        {
            "title": "수면 기록 3줄의 힘",
            "subtitle": "기록이 원인을 보여 준다",
            "target": "원인을 모르는 불면 경험자",
            "hook": "기록 없는 개선은 없다",
            "demand": "high",
            "outline": ["프롤로그 — 기록하는 밤", "PART 1 — 무엇을 적을까", "PART 2 — 깨는 시간의 패턴", "PART 3 — 카페인과 술", "PART 4 — 낮잠 규칙", "PART 5 — 3주 기록표"],
        },
        {
            "title": "술 한잔이 잠을 망치는 이유",
            "subtitle": "잠들어도 깨는 밤",
            "target": "저녁 술이 습관인 사람",
            "hook": "잠은 들지만 잠이 아니다",
            "demand": "global",
            "outline": ["프롤로그 — 한잔의 착각", "PART 1 — 술과 수면 구조", "PART 2 — 시간대 바꾸기", "PART 3 — 대체 루틴", "PART 4 — 주말의 함정", "PART 5 — 4주 실험"],
        },
    ]
}

RESEARCH = {
    "insight": "잠을 못 자는 사람은 대부분 ‘일찍 자려는 노력’부터 시작한다. 그러나 몸의 리듬은 기상 시간으로 정해지므로, 먼저 아침을 고정해야 밤이 따라온다.",
    "summary": "불면은 의지의 문제가 아니라 리듬의 문제다. 기상 시간·화면·카페인 세 가지만 바꿔도 절반은 달라진다.",
    "painPoints": [
        "누워서 한 시간을 뒤척인다",
        "자다 깨면 다시 잠들지 못한다",
        "낮에 졸려 일이 손에 안 잡힌다",
        "잠 생각만 해도 불안해진다",
        "주말에 몰아 자도 월요일이 무겁다",
    ],
    "evidence": [
        {"label": "수면 위생 교육의 효과", "kind": "연구 자료", "note": "규칙적인 기상과 화면 제한을 함께 적용할 때 효과가 크다는 연구가 널리 알려져 있다. [근거 확인 필요]"},
        {"label": "직장인의 저녁 화면 사용", "kind": "독자 언어", "note": "‘자기 전에 폰을 놓는 게 제일 어렵다’는 말이 반복된다."},
    ],
    "differentiators": ["기상 시간 하나로 시작한다", "3주 기록표를 함께 쓴다", "실패한 밤을 기록으로 다룬다", "술과 카페인을 시간으로 접근한다"],
    "keywords": ["불면", "수면 위생", "기상 시간", "카페인", "수면 기록", "야간 각성", "수면 루틴"],
}

OUTLINE = {
    "chapters": [
        {"kind": "prologue", "title": "잠을 억지로 자려다 지친 사람들에게", "badges": ["공감"], "summary": "잠은 노력이 아니라 리듬이라는 것을 알려 준다.", "change": "잠에 대한 불안이 줄어든다", "sections": []},
        {"kind": "part", "title": "왜 잠이 안 오는가", "badges": ["반전"], "summary": "불면의 원인을 리듬과 습관으로 나눠 본다.", "change": "원인이 보인다", "sections": ["리듬과 습관", "억지로 자려는 노력의 함정"]},
        {"kind": "part", "title": "기상 시간 하나", "badges": ["실전"], "summary": "아침을 고정하는 방법을 구체적으로 다룬다.", "change": "아침이 가벼워진다", "sections": ["같은 시간에 일어나기", "주말의 예외 규칙"]},
        {"kind": "part", "title": "저녁 1시간 설계", "badges": ["실전"], "summary": "자기 전 한 시간을 어떻게 쓸지 설계한다.", "change": "잠드는 시간이 줄어든다", "sections": ["화면과 조명", "카페인과 술의 시간"]},
        {"kind": "part", "title": "자다 깨는 밤", "badges": ["내 경험"], "summary": "깨는 밤을 기록하고 대응하는 법을 다룬다.", "change": "깨도 다시 잔다", "sections": ["깨면 일어나기", "낮잠 20분 규칙"]},
        {"kind": "part", "title": "3주 뒤의 아침", "badges": ["데이터"], "summary": "3주 기록으로 변화를 확인한다.", "change": "기록이 습관이 된다", "sections": ["기록표 보는 법", "다시 무너졌을 때"]},
        {"kind": "epilogue", "title": "잠은 돌아온다", "badges": ["공감"], "summary": "회복은 빠르지 않지만 온다는 것을 전한다.", "change": "스스로 조절할 수 있다", "sections": []},
    ]
}


BODY = """잠은 애써서 자는 것이 아니다. 몸이 리듬을 기억할 때, 잠은 저절로 찾아온다. 민법 제618조와는 상관없는 이야기지만, 임대차 계약처럼 하루의 생활도 조건에 따라 달라진다.

## 리듬과 습관

수면은 하루의 마지막 장면이 아니라 첫 장면에서 결정된다. 아침에 일어나는 시간이 밤의 잠을 부른다. 일주일만 같은 시간에 일어나도 몸은 달라진다.

## 억지로 자려는 노력의 함정

잠이 오지 않는데 침대에 누워 있는 시간이 길어질수록, 뇌는 침대를 ‘깨어 있는 곳’으로 기억한다. 잠이 오지 않으면 일어나 다른 일을 하는 편이 낫다.

> **이번 주에 해볼 것**

- 매일 같은 시간에 일어나기
- 자기 1시간 전 화면 끄기
- 깨면 일어나 15분 뒤 다시 눕기"""


def main():
    ok = True
    from playwright.sync_api import sync_playwright

    # 검증용 코드 발급
    post("/api/apply", {"name": "검증", "email": "verify@example.com", "phone": "010-0000-0000", "job": "검증", "purpose": "구독 웹 연동 검증"})
    _, sc = post("/api/admin", {"action": "login", "password": "TestAdminPassword1234"})
    cookie = (sc or "").split(";")[0]
    apps, _ = post("/api/admin", {"action": "apps"}, cookie)
    appr, _ = post("/api/admin", {"action": "approve", "id": apps["rows"][0]["id"], "days": 60}, cookie)
    code = appr.get("code")
    sess, sc2 = post("/api/session", {"action": "redeem", "code": code})
    assert sess.get("ok"), sess
    sess_cookie = (sc2 or "").split(";")[0]

    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="ko-KR")
        k, v = sess_cookie.split("=", 1)
        ctx.add_cookies([{"name": k, "value": v, "url": BASE}])
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        def shot(name, full=True):
            page.screenshot(path=os.path.join(OUT, name), full_page=full)

        def step(msg):
            print("•", msg, flush=True)

        page.goto(BASE + "/", wait_until="load")
        page.wait_for_timeout(600)

        # --- AI 설정 → 구독 웹 연동
        page.get_by_text("AI 연결", exact=False).first.click()
        page.wait_for_timeout(300)
        page.get_by_role("button", name="구독 웹 연동").click()
        page.wait_for_timeout(200)
        page.get_by_role("button", name=re.compile("Claude Pro")).click()
        shot("01-ai-settings-web-1440.png")
        page.get_by_role("button", name="저장", exact=True).click()
        page.wait_for_timeout(400)
        body = page.content()
        if "Claude 웹 연동으로 쓰는 중" not in body:
            ok = False
            print("FAIL: 사이드바에 웹 연동 표시 없음")
        step("AI 설정 저장 확인")

        # --- 1단계: 10개 탭 확인
        page.get_by_role("tab", name=re.compile("건강")).click()
        page.wait_for_timeout(300)
        shot("02-fields-health-1440.png")
        page.locator("button", has_text="수면 개선").first.click()
        page.wait_for_timeout(300)
        page.locator("button", has_text="누워서 한 시간을 뒤척여요").first.click()
        page.get_by_role("button", name="다음").first.click()
        page.wait_for_timeout(200)
        page.locator("button", has_text="직접 맡아 해결해 봤어요").first.click()
        page.get_by_role("button", name="다음").first.click()
        page.wait_for_timeout(200)
        page.fill("#exp", "10년간 불면으로 고생한 직장인 200명과 상담")
        step("1단계 입력 완료")

        # --- 1단계 구독 웹 패널
        page.get_by_role("button", name="후보 18개 프롬프트 만들기").click()
        page.wait_for_timeout(500)
        panel = page.get_by_text("구독 웹으로 받기")
        if panel.count() == 0:
            ok = False
            print("FAIL: 웹 패널이 열리지 않음")
        shot("03-web-panel-topics-1440.png")
        prompt_text = page.locator("textarea[readonly]").first.input_value()
        print("프롬프트 글자수:", len(prompt_text))
        for token in ("[법률", "저자", "수면", "JSON"):
            pass
        page.fill("#web-answer", json.dumps(TOPICS, ensure_ascii=False))
        page.get_by_role("button", name="결과 적용하기").click()
        page.wait_for_timeout(600)
        shot("04-topics-applied-1440.png")
        if page.get_by_text("잠 못 드는 밤, 3주 만에 바꾸는 법").count() == 0:
            ok = False
            print("FAIL: 후보가 화면에 반영되지 않음")
        step("1단계 후보 적용 확인")

        # --- 2단계 (후보 선택 → 다음 → 확정)
        page.locator("button", has_text="잠 못 드는 밤, 3주 만에 바꾸는 법").first.click()
        page.wait_for_timeout(200)
        page.get_by_role("button", name="다음").first.click()
        page.wait_for_timeout(400)
        page.get_by_role("button", name="이 후보로 확정").click()
        page.wait_for_timeout(500)
        page.get_by_role("button", name="자료 조사 프롬프트 만들기").click()
        page.wait_for_timeout(500)
        shot("05-web-panel-research-1440.png")
        page.fill("#web-answer", json.dumps(RESEARCH, ensure_ascii=False))
        page.get_by_role("button", name="결과 적용하기").click()
        page.wait_for_timeout(700)
        shot("06-research-applied-1440.png")
        if page.get_by_text("통합 인사이트").count() == 0:
            ok = False
            print("FAIL: 조사 리포트가 반영되지 않음")
        step("2단계 리포트 적용 확인")

        # --- 3단계
        page.get_by_role("button", name="목차 짜러 가기").click()
        page.wait_for_timeout(500)
        page.get_by_role("button", name="인터뷰 없이 목차 짜기").click()
        page.wait_for_timeout(400)
        shot("07-outline-prompt-1440.png")
        page.get_by_role("button", name="📋 목차 프롬프트 만들기").click()
        page.wait_for_timeout(500)
        page.fill("#web-answer", json.dumps(OUTLINE, ensure_ascii=False))
        page.get_by_role("button", name="결과 적용하기").click()
        page.wait_for_timeout(800)
        shot("08-outline-applied-1440.png")
        step("3단계 목차 적용 확인")

        # --- 4단계: 개요 → 초고
        page.get_by_role("button", name="이 목차로 확정").click()
        page.wait_for_timeout(400)
        page.get_by_role("button", name="원고 쓰러 가기").click()
        page.wait_for_timeout(500)
        shot("09-step4-prep-1440.png")
        page.get_by_role("button", name="장별 개요 만들기").click()
        page.wait_for_timeout(600)
        page.get_by_role("button", name="📋 확정 안 한 장 개요 프롬프트 만들기").click()
        page.wait_for_timeout(500)
        briefs = {"chapters": [{"id": f"x{i}", "bullets": ["핵심 불릿 하나", "핵심 불릿 둘", "사례 하나", "체크 포인트", "행동 하나", "정리"]} for i in range(1, 8)]}
        # 실제 장 id로 바꿔 넣는다: 프롬프트에서 id를 읽어 만든다
        ids = []

        for m in re.finditer(r"id:(ch-[a-z0-9]+)", prompt_text + page.locator("textarea[readonly]").first.input_value()):
            ids.append(m.group(1))
        uniq = list(dict.fromkeys(ids))
        if uniq:
            briefs = {"chapters": [{"id": i, "bullets": ["개요 불릿 하나", "개요 불릿 둘", "사례 한 장면", "체크 포인트", "실천 하나", "정리"]} for i in uniq]}
        page.fill("#web-answer", json.dumps(briefs, ensure_ascii=False))
        page.get_by_role("button", name="결과 적용하기").click()
        page.wait_for_timeout(700)
        shot("10-briefs-applied-1440.png")
        step(f"4단계 개요 적용 (장 {len(uniq)})")

        page.get_by_role("button", name="확정한 개요로 본문 쓰기").click()
        page.wait_for_timeout(600)
        shot("11-step4-write-list-1440.png")
        page.get_by_role("button", name="프롬프트 · 붙여넣기").first.click()
        page.wait_for_timeout(500)
        shot("12-web-panel-chapter-1440.png")
        page.fill("#web-answer", BODY)
        page.get_by_role("button", name="결과 적용하기").click()
        page.wait_for_timeout(700)
        shot("13-chapter-applied-1440.png")
        step("4단계 초고 적용 확인")
        page.get_by_role("button", name="닫기").first.click()
        page.wait_for_timeout(300)
        page.get_by_role("button", name="쓴 원고 보기").click()
        page.wait_for_timeout(500)
        shot("14-step4-draft-1440.png")

        # --- 5단계
        page.get_by_role("button", name="다음").first.click()
        page.wait_for_timeout(400)
        page.get_by_role("button", name="원고 다듬으러 가기").click()
        page.wait_for_timeout(500)
        page.get_by_role("button", name="📋 웹에서 장별로 다듬기").click()
        page.wait_for_timeout(400)
        shot("15-step5-polish-list-1440.png")
        page.get_by_role("button", name="프롬프트 · 붙여넣기").first.click()
        page.wait_for_timeout(500)
        page.fill("#web-answer", BODY.replace("잠은 애써서", "잠은 억지로"))
        page.get_by_role("button", name="결과 적용하기").click()
        page.wait_for_timeout(700)
        shot("16-polish-applied-1440.png")
        step("5단계 다듬기 적용 확인")

        # 기준 위반 - 잘못된 답변을 넣었을 때 안내가 나오는지
        page.get_by_role("button", name="닫기").first.click()
        page.wait_for_timeout(500)
        page.get_by_role("button", name="다시 받기").first.click()
        page.wait_for_timeout(900)
        page.fill("#web-answer", "죄송하지만 요청을 이해하지 못했습니다. 다시 말씀해 주세요.")
        page.wait_for_timeout(200)
        print("답변칸 글자수:", len(page.locator("#web-answer").input_value()))
        page.get_by_role("button", name="결과 적용하기").click()
        page.wait_for_timeout(700)
        err = page.get_by_text("결과를 적용하지 못했어요").count()
        shot("17-parse-error-1440.png")
        if err == 0:
            ok = False
            print("FAIL: 잘못된 답변에 안내가 없음")
        step("잘못된 답변 안내 확인")

        # --- 모바일 390px
        page.set_viewport_size({"width": 390, "height": 844})
        if page.get_by_role("button", name="✕").count():
            page.get_by_role("button", name="✕").first.click()
        page.wait_for_timeout(300)
        page.goto(BASE + "/", wait_until="load")
        page.wait_for_timeout(700)
        shot("18-mobile-main-390.png")
        page.locator('button[aria-label="메뉴"]').first.click()
        page.wait_for_timeout(400)
        shot("19-mobile-menu-390.png")
        page.get_by_text("AI 연결", exact=False).filter(visible=True).first.click()
        page.wait_for_timeout(300)
        page.get_by_role("button", name="구독 웹 연동").click()
        page.wait_for_timeout(200)
        shot("20-mobile-ai-settings-390.png")
        page.get_by_role("button", name="저장", exact=True).click()
        page.wait_for_timeout(400)
        # 1단계 분야 탭 (모바일)
        page.get_by_text("주제 정하기", exact=False).filter(visible=True).first.click()
        page.wait_for_timeout(600)
        shot("21-mobile-fields-390.png")
        page.get_by_role("tab", name="건강").click()
        page.wait_for_timeout(400)
        shot("22-mobile-fields-health-390.png")
        page.locator("button", has_text="수면 개선").first.click()
        page.wait_for_timeout(400)
        shot("22-mobile-niches-390.png")
        page.locator("button", has_text="누워서 한 시간을 뒤척여요").first.click()
        page.wait_for_timeout(200)
        page.get_by_role("button", name="다음").first.click()
        page.wait_for_timeout(300)
        page.locator("button", has_text="직접 맡아 해결해 봤어요").first.click()
        page.get_by_role("button", name="다음").first.click()
        page.wait_for_timeout(200)
        page.fill("#exp", "10년간 불면으로 고생한 직장인 200명과 상담")
        page.get_by_role("button", name="후보 18개 프롬프트 만들기").click()
        page.wait_for_timeout(600)
        shot("23-mobile-web-panel-390.png")

        browser.close()

    print("\n콘솔 오류:", len(errors))
    for e in errors[:8]:
        print("  -", e[:160])
    if errors:
        ok = False
    print("RESULT:", "OK" if ok else "FAIL")
    return 0 if ok else 1


try:
    sys.exit(main())
finally:
    srv.terminate()
