"""Opens every page at phone and desktop width. Usage: python check.py out_dir
Fails on console errors, broken requests or sideways scroll, and photographs every scene."""
import asyncio, functools, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.async_api import async_playwright



class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # the default of 5 refuses connections from several browsers


server = Server(("127.0.0.1", 0), functools.partial(Quiet, directory=Path(__file__).resolve().parents[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE, OUT = f"http://127.0.0.1:{server.server_port}", Path(sys.argv[1])
SIZES = {"desktop": (1440, 900), "phone": (390, 844)}
problems = []
gate = asyncio.Semaphore(3)


async def page_run(*args, **kw):
    async with gate:
        await check(*args, **kw)


async def check(browser, path, size, still=False):
    tag = f"{path.strip('/').replace('/', '_') or 'home'}-{size}{'-still' if still else ''}"
    w, h = SIZES[size]
    ctx = await browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if still else "no-preference")
    page = await ctx.new_page()
    page.set_default_timeout(15000)
    page.on("console", lambda m: m.type == "error" and problems.append(f"{tag}: {m.text}"))
    page.on("response", lambda r: r.status >= 400 and problems.append(f"{tag}: {r.status} {r.url}"))
    page.on("pageerror", lambda e: problems.append(f"{tag}: {e}"))
    await page.goto(BASE + path, wait_until="networkidle")
    over = await page.evaluate("document.documentElement.scrollWidth - innerWidth")
    if over > 0:
        problems.append(f"{tag}: scrolls sideways by {over}px")
    if path == "/":
        for n, s in enumerate(await page.query_selector_all("section")):
            await s.evaluate("e => e.scrollIntoView({behavior: 'instant'})")
            await page.wait_for_timeout(300 if still else 2300)
            await page.screenshot(path=OUT / f"{tag}-{n}.png")
        if size == "desktop" and not still:
            await page.evaluate("scrollTo(0, 0)")
            await page.wait_for_timeout(600)
            await page.keyboard.type("chai")
            await page.wait_for_timeout(1800)
            await page.screenshot(path=OUT / f"{tag}-typed.png")
            for i in range(14):
                await page.mouse.move(200 + 1000 * (i % 2), 200 + 40 * i)
            await page.wait_for_timeout(120)
            await page.screenshot(path=OUT / f"{tag}-shaken.png")
            fps = await page.evaluate("new Promise(r => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t > 1000 ? r(n) : requestAnimationFrame(f); })(); })")
            print("frames per second here:", fps)
    else:
        await page.screenshot(path=OUT / f"{tag}.png", full_page=True)
    await ctx.close()


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel="msedge")
        jobs = [page_run(b, path, s) for path in ("/", "/research/") for s in SIZES] + [page_run(b, "/", "phone", still=True)]
        for r in await asyncio.gather(*jobs, return_exceptions=True):
            if isinstance(r, Exception):
                problems.append(repr(r)[:400])
        await b.close()
    print("\n".join(problems) or "all pages clean")
    sys.exit(bool(problems))

asyncio.run(main())
