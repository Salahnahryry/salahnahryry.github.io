// The dots, grown up. Eight balls fall into the last-but-one screen; grab one and throw it.
const pile = document.querySelector("#pile"), room = pile.closest("section"), bar = document.querySelector(".top");
const still = matchMedia("(prefers-reduced-motion:reduce)");
const balls = [...pile.children].map((el, i) => ({ el, art: el.querySelector("svg"), size: [1.06, 1.04, 1, .95, .97, 1, .93, .95][i], x: 0, y: 0, vx: 0, vy: 0, a: 0, w: 0, r: 0 }));
let W, H, held = null, mx = 0, my = 0, begun = false, running = false, last = 0, calm = 0;

function measure() {
  const oldW = W, oldH = H;
  W = room.clientWidth;
  const r = Math.min(185, Math.max(124, Math.sqrt(.44 * W * Math.max(innerHeight, 620) / (8 * Math.PI))));
  H = Math.max(innerHeight, Math.round(8 * Math.PI * r * r / (W * .58) + 150));
  room.style.height = H + "px";
  balls.forEach((b, i) => {
    b.r = Math.min(r * b.size, W / 2 - 8); b.el.style.setProperty("--r", b.r + "px");
    if (!begun) { b.x = W * ((i * .618 + .2) % 1); b.y = -b.r - i * b.r * 1.1; b.vx = (i % 2 ? -1 : 1) * 60; }
    else { b.x *= W / oldW; b.y += H - oldH; }
  });
}

function step(dt) {
  for (const b of balls) {
    b.ox = b.x; b.oy = b.y; b.touch = false;
    if (b === held) { b.x += (mx - b.x) * .12; b.y += (my - b.y) * .12; }
    else { b.vy += 2300 * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
  }
  const bumps = [];
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const p = balls[i], q = balls[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, over = p.r + q.r - d;
      if (over <= 0) continue;
      const nx = dx / d, ny = dy / d, a = p === held ? 0 : q === held ? 1 : .5;
      p.x -= nx * over * a; p.y -= ny * over * a; q.x += nx * over * (1 - a); q.y += ny * over * (1 - a);
      p.touch = q.touch = true;
      if (!k) bumps.push([p, q, nx, ny, (q.vx - p.vx) * nx + (q.vy - p.vy) * ny]);
    }
    for (const b of balls) {
      if (b.x < b.r) b.x = b.r; else if (b.x > W - b.r) b.x = W - b.r;
      if (b.y > H - b.r) { b.y = H - b.r; b.touch = true; }
    }
  }
  for (const b of balls) {
    const ix = b.vx, iy = b.vy;
    b.vx = (b.x - b.ox) / dt; b.vy = (b.y - b.oy) / dt;
    if (b !== held) {
      if (b.y >= H - b.r - .01 && iy > 160) b.vy = -iy * .38;
      if ((b.x <= b.r && ix < -80) || (b.x >= W - b.r && ix > 80)) b.vx = -ix * .5;
    }
  }
  for (const [p, q, nx, ny, hit] of bumps) if (hit < -160) {
    const e = -hit * .2;
    if (p !== held) { p.vx -= nx * e; p.vy -= ny * e; }
    if (q !== held) { q.vx += nx * e; q.vy += ny * e; }
  }
  for (const b of balls) {
    const drag = b.touch ? .9982 : .9997, v = Math.hypot(b.vx, b.vy), cap = v > 3200 ? 3200 / v : 1;
    b.vx *= drag * cap; b.vy *= drag * cap;
    if (b.touch) b.w += (b.vx / b.r - b.w) * .08;
    b.a += b.w * dt;
  }
}

function draw() {
  for (const b of balls) {
    b.el.style.transform = `translate(${(b.x - b.r).toFixed(1)}px,${(b.y - b.r).toFixed(1)}px)`;
    // Only the drawing rolls. Words stay upright, and so does the mouth.
    if (!b.el.classList.contains("mouth")) b.art.style.transform = `rotate(${b.a.toFixed(3)}rad)`;
  }
}
function loop(now) {
  const t = Math.min(.033, (now - last) / 1000); last = now;
  for (let k = 0; k < 8; k++) step(Math.max(t, .004) / 8);
  draw();
  calm = !held && balls.every(b => Math.hypot(b.vx, b.vy) < 7) ? calm + 1 : 0;
  if (calm > 40) { running = false; balls.forEach(b => b.vx = b.vy = b.w = 0); return; }   // asleep until touched
  requestAnimationFrame(loop);
}
function wake() { calm = 0; if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); } }
function settle() { for (let k = 0; k < 4000; k++) step(1 / 480); balls.forEach(b => { b.vx = b.vy = b.w = b.a = 0; }); draw(); }

const spot = e => { const q = room.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
let grabX = 0, grabY = 0, far = 0;
balls.forEach(b => {
  b.el.addEventListener("pointerdown", e => {
    far = 0;
    if (e.button || e.pointerType === "touch" || still.matches) return;
    const [X, Y] = spot(e); held = b; grabX = b.x - X; grabY = b.y - Y; mx = b.x; my = b.y; b.el.classList.add("held"); wake();
  });
  b.el.addEventListener("click", e => {                                    // on a touchscreen dragging scrolls, so a tap kicks
    if (far > 6) return e.preventDefault();
    if (e.pointerType === "touch" && !e.target.closest("a") && !still.matches) { const [X] = spot(e); b.vy = -1050; b.vx = (b.x - X) * 7; b.w = b.vx / b.r; wake(); }
  });
  b.el.addEventListener("dragstart", e => e.preventDefault());
});
addEventListener("pointermove", e => { if (!held) return; const [X, Y] = spot(e), nx = X + grabX, ny = Y + grabY; far += Math.hypot(nx - mx, ny - my); mx = nx; my = ny; });
const drop = () => { if (held) { held.el.classList.remove("held"); held = null; wake(); } };
addEventListener("pointerup", drop); addEventListener("pointercancel", drop); addEventListener("blur", drop);

await document.fonts.ready;
pile.classList.add("live"); measure(); draw();
addEventListener("resize", () => { if (room.clientWidth === W && innerWidth <= 820) return; measure(); if (still.matches) settle(); else if (begun) wake(); else draw(); }); // a phone's address bar is not a resize
if (still.matches) { begun = true; settle(); }
else new IntersectionObserver((es, io) => { if (es.some(e => e.isIntersecting)) { begun = true; io.disconnect(); wake(); } }, { rootMargin: "0px 0px -35% 0px" }).observe(room);
new IntersectionObserver(es => bar.classList.toggle("away", es.at(-1).isIntersecting), { rootMargin: "-30px 0px -95% 0px" }).observe(room);
