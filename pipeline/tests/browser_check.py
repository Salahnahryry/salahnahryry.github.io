"""Opens every page at phone and desktop width. Usage: python browser_check.py out_dir
Fails on console errors, broken requests, sideways scroll or a control that does nothing."""
import asyncio, functools, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.async_api import async_playwright



class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # the default of 5 refuses connections from several browsers


server = Server(("127.0.0.1", 0), functools.partial(Quiet, directory=Path(__file__).resolve().parents[2]))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE, OUT = f"http://127.0.0.1:{server.server_port}", Path(sys.argv[1])
SIZES = {"desktop": (1440, 900), "phone": (390, 844)}
problems = []
gate = asyncio.Semaphore(3)


async def page_run(*args, **kw):
    async with gate:
        await check(*args, **kw)


async def check(browser, path, size, block=False):
    tag = f"{path.strip('/').replace('/', '_') or 'home'}-{size}{'-offline' if block else ''}"
    w, h = SIZES[size]
    ctx = await browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce")
    page = await ctx.new_page()
    page.set_default_timeout(15000)
    if block:
        await page.route("**/api.open-meteo.com/**", lambda r: r.abort())
    else:
        page.on("console", lambda m: m.type == "error" and problems.append(f"{tag}: {m.text}"))
        page.on("response", lambda r: r.status >= 400 and problems.append(f"{tag}: {r.status} {r.url}"))
    page.on("pageerror", lambda e: problems.append(f"{tag}: {e}"))
    await page.goto(BASE + path, wait_until="networkidle")
    over = await page.evaluate("document.documentElement.scrollWidth - innerWidth")
    if over > 0:
        wide = await page.evaluate("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+.5).slice(0,4).map(e=>e.tagName+'.'+e.className)")
        problems.append(f"{tag}: scrolls sideways by {over}px {wide}")
    if path == "/":
        if await page.locator("#line li").count() != 8:
            problems.append(f"{tag}: clothesline did not fill")
        await page.click("[data-set=engineer]")
        if not await page.locator("[data-lens=engineer]").first.is_visible():
            problems.append(f"{tag}: punching does nothing")
        if not block:
            await page.click("#when")
            if not await page.locator("#line .wet").count():
                problems.append(f"{tag}: July shows no wet shirts")
    if path == "/sukhega/" and not block:
        words = page.locator("#words")
        for click in ("input[name=load][value=jeans]", "input[name=setup][value=indoors]", "#bars button:nth-child(12)"):
            before = await words.inner_text()
            await page.locator(click).click(force=True)
            if await words.inner_text() == before:
                problems.append(f"{tag}: {click} changed nothing")
        await page.reload(wait_until="networkidle")
    await page.screenshot(path=OUT / f"{tag}.png", full_page=True)
    await page.screenshot(path=OUT / f"{tag}-fold.png")
    await ctx.close()


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel="msedge")
        jobs = [page_run(b, path, s) for path in ("/", "/sukhega/", "/research/") for s in SIZES]
        jobs += [page_run(b, path, "phone", block=True) for path in ("/", "/sukhega/")]
        for r in await asyncio.gather(*jobs, return_exceptions=True):
            if isinstance(r, Exception):
                problems.append(repr(r)[:400])
        await b.close()
    print("\n".join(problems) or "all pages clean")
    sys.exit(bool(problems))

asyncio.run(main())
