"""Draws assets/card.png, the picture people see when the link is shared. Usage: python tools/card.py (needs playwright and Edge)"""
import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

ASSETS = Path(__file__).resolve().parents[1] / "assets"
FONT = base64.b64encode((ASSETS / "anek-latin.woff2").read_bytes()).decode()
DRAW = """async font => {
  const face = new FontFace("Anek", `url(data:font/woff2;base64,${font})`, { weight: "100 800", stretch: "75% 125%" });
  document.fonts.add(await face.load());
  const W = 1200, H = 630, INK = "#141214";
  const make = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  let seed = 7; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // The name stays inside the middle 630 pixels, because some apps crop the picture to a square.
  const mask = make(), k = mask.getContext("2d");
  k.font = '800 198px Anek'; k.fontStretch = "condensed";
  const wide = k.measureText("Shreyash").width, left = (W - wide) / 2, right = left + wide;
  k.fillText("Shreyash", left, 232); k.fillText("Mundhe", left, 414);
  const px = k.getImageData(0, 0, W, H).data;

  const out = make(), g = out.getContext("2d");
  g.fillStyle = "#ff5226"; g.fillRect(0, 0, W, H); g.fillStyle = INK;
  const step = 5.6, dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  for (let y = 0, row = 0; y < H; y += step * .87, row++) for (let x = (row % 2) * step / 2; x < W; x += step)
    if (px[((y | 0) * W + (x | 0)) * 4 + 3] > 127) dot(x, y, 2.62);
  for (let i = 0; i < 9000; i++) {                                    // noise, thicker towards the edges and gone before the name
    const x = rnd() * W, y = rnd() * H, away = Math.max(left - x, x - right) / left;
    if (away > .12 && rnd() < Math.pow(away, 1.9)) dot(x, y, .9 + rnd() * 2);
  }
  g.font = '560 29px Anek'; g.fontStretch = "normal"; g.textAlign = "center";
  g.fillText("Give me a messy spreadsheet and", W / 2, 520); g.fillText("I'll tell you what's going on in it.", W / 2, 557);
  return out.toDataURL("image/png").split(",")[1];
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    png = base64.b64decode(browser.new_page().evaluate(DRAW, FONT))
    browser.close()
(ASSETS / "card.png").write_bytes(png)
print(f"card.png {len(png) // 1024} KB")
