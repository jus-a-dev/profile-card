import os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "index.html")
OUT = os.path.join(ROOT, "screenshots")
os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    for name, vp, scheme in [("desktop", {"width":1280,"height":800}, "light"), ("mobile", {"width":360,"height":740}, "dark")]:
        ctx = b.new_context(viewport=vp, color_scheme=scheme, is_mobile=(name=="mobile"), has_touch=(name=="mobile"))
        pg = ctx.new_page(); errs = []
        pg.on("console", lambda m: m.type=="error" and errs.append(m.text)); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL)
        theme = lambda: pg.evaluate("document.documentElement.dataset.theme")
        check(theme()==scheme, f"[{name}] initial theme follows system ({scheme})")
        check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), f"[{name}] no horizontal overflow")
        pg.screenshot(path=f"{OUT}/{name}-{scheme}.png", full_page=True)
        pg.click("#themeToggle")
        other = "dark" if scheme=="light" else "light"
        check(theme()==other, f"[{name}] toggle click switches to {other}")
        check(pg.get_attribute("#themeToggle","aria-pressed")==str(other=="dark").lower(), f"[{name}] aria-pressed updated")
        pg.reload()
        check(theme()==other, f"[{name}] theme persists after reload")
        pg.keyboard.press("t"); check(theme()==scheme, f"[{name}] 'T' shortcut toggles theme")
        pg.click("[data-skill=\"2\"]"); pg.wait_for_timeout(1200)
        check(pg.is_visible("#evidenceBox h2") and "ptcg" in pg.inner_text("#evidenceBox h2"), f"[{name}] RL skill opens evidence panel")
        check(pg.inner_text("#evidenceBox .stat strong")=="730.9", f"[{name}] count-up ends at 730.9")
        check(pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), f"[{name}] no overflow with panel open")
        pg.screenshot(path=f"{OUT}/{name}-{scheme}-panel.png", full_page=True)
        pg.keyboard.press("1"); pg.wait_for_timeout(1000)
        check("rag" in pg.inner_text("#evidenceBox h2") and pg.inner_text("#evidenceBox .stat strong")=="rank 1", f"[{name}] '1' switches to RAG, stat 'rank 1'")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
        check(pg.get_attribute("[data-skill=\"0\"]","aria-expanded")=="false" and "open" not in pg.get_attribute("#evidence","class"), f"[{name}] Escape closes panel")
        ctx.grant_permissions(["clipboard-read","clipboard-write"])
        pg.click("#copyBtn"); pg.wait_for_timeout(300)
        check("copied" in pg.inner_text("#toast"), f"[{name}] copy button shows toast")
        check(not errs, f"[{name}] no console errors {errs}")
        ctx.close()
    b.close()
sys.exit(1 if fails else 0)
