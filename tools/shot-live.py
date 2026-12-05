#!/usr/bin/env python3
"""실서버 확인: 첫 화면·이용 안내·코드 입력 화면을 데스크톱(1440)·폰(390)으로 찍는다."""
import os, json
from playwright.sync_api import sync_playwright

BASE = "https://kimjongyeop-kimjakga-ai.vercel.app"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shots-pilot", "live")
os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])

    d = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    d.goto(BASE + "/welcome.html", wait_until="load", timeout=60000)
    d.wait_for_timeout(1800)
    d.screenshot(path=os.path.join(OUT, "01-welcome-desktop-top.png"))
    d.evaluate("() => document.querySelector('#apply').scrollIntoView()")
    d.wait_for_timeout(900)
    d.screenshot(path=os.path.join(OUT, "02-welcome-desktop-apply.png"))
    d.goto(BASE + "/guide.html", wait_until="load", timeout=60000)
    d.wait_for_timeout(1500)
    d.screenshot(path=os.path.join(OUT, "05-guide-desktop-top.png"))

    m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    m.goto(BASE + "/welcome.html", wait_until="load", timeout=60000)
    m.wait_for_timeout(1800)
    m.screenshot(path=os.path.join(OUT, "03-welcome-390-top.png"))
    chk_top = m.evaluate("""() => ({hScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        applyForm: !!document.querySelector('#applyForm'),
        applyInputs: document.querySelectorAll('#apply input, #apply textarea').length,
        cta: (document.querySelector('.top nav a.cta')||{}).textContent})""")
    print("390 top", json.dumps(chk_top, ensure_ascii=False))
    m.evaluate("() => document.querySelector('#apply').scrollIntoView()")
    m.wait_for_timeout(800)
    m.screenshot(path=os.path.join(OUT, "04-welcome-390-apply.png"))
    m.evaluate("() => window.scrollBy(0, 620)")
    m.wait_for_timeout(600)
    m.screenshot(path=os.path.join(OUT, "04b-welcome-390-apply2.png"))
    m.goto(BASE + "/gate.html", wait_until="load", timeout=60000)
    m.wait_for_timeout(1200)
    m.screenshot(path=os.path.join(OUT, "06-gate-390.png"))
    print("gate", json.dumps(m.evaluate("""() => ({hScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        title: document.title})"""), ensure_ascii=False))
    b.close()
print("saved", OUT)
