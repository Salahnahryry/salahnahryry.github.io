// Every dot is a real record. Noise pushes dots off their place; quiet lets them return.
const $ = s => document.querySelector(s), cv = $("#dots"), g = cv.getContext("2d"), tip = $("#tip");
const rest = $("#rest"), still = matchMedia("(prefers-reduced-motion:reduce)");
const data = await fetch("data.json").then(r => r.json());
await document.fonts.load('800 100px Anek', "Shreyash").catch(() => {});

const INK = "#141214", RED = "#d3160f", RAG = ["", "#1d9a4b", "#8fae1b", "#f0a30a", "#ea6a12", "#d3160f"];
const upright = matchMedia("(max-width:600px), (max-width:1100px) and (orientation:portrait)");   // same test as the stylesheet: picture above the words
let W, H, D, phone, tall, N, box;
let x, y, vx, vy, tx, ty, r, tr, col, on, seed;
let scene = "name", word = "", noise = 1, labels = [], hits = [], fig = "primes", number = "6174", here = $("#hello"), off = 0;

function resize() {
  D = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; phone = upright.matches; tall = phone && W >= 600 && H >= 900;
  cv.width = W * D; cv.height = H * D;
  const n = phone ? 4200 : 6200;
  if (n !== N) {
    N = n;
    [x, y, vx, vy, tx, ty, r, tr, on, seed] = Array.from({ length: 10 }, () => new Float32Array(N));
    col = new Array(N).fill(INK);
    for (let i = 0; i < N; i++) { x[i] = Math.random() * W; y[i] = Math.random() * H; seed[i] = Math.random(); r[i] = 2; }
  }
  // Where the picture lives: right of the text, or above it on a phone.
  const gut = Math.max(20, Math.min(64, W * .04));
  box = phone ? { l: gut, t: 70, w: W - 2 * gut, h: H * (tall ? .45 : .33) } : { l: W * .47, t: H * .14, w: W * .49, h: H * .72 };
  lay();
}

/* ---- layouts: each gives every dot a home ---- */
const put = (i, X, Y, R, c = INK) => { tx[i] = X; ty[i] = Y; tr[i] = R; col[i] = c; on[i] = 1; };
function spare(from) { for (let i = from; i < N; i++) { tr[i] = 0; on[i] = 0; tx[i] = box.l + seed[i] * box.w; ty[i] = box.t + ((seed[i] * 97) % 1) * box.h; } }

function letters(lines, b, middle) {
  const c = document.createElement("canvas"), k = c.getContext("2d", { willReadFrequently: true });
  c.width = Math.max(1, b.w | 0); c.height = Math.max(1, b.h | 0);
  const font = s => { k.font = `800 ${s}px Anek, "Anek Deva", sans-serif`; k.fontStretch = "condensed"; };
  font(100);
  const widest = Math.max(...lines.map(t => k.measureText(t).width)), size = Math.min(c.width / widest * 97, c.height / lines.length * 1.06);
  if (middle) b = { ...b, t: b.t + (b.h - size * .92 * lines.length) / 2 };
  font(size); k.textBaseline = "alphabetic";
  lines.forEach((t, i) => k.fillText(t, 0, size * .8 + i * size * .92));
  const px = k.getImageData(0, 0, c.width, c.height).data;
  let area = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 128) area++;
  const step = Math.max(2, Math.sqrt(area / (N * .97))); let i = 0;
  for (let Y = step / 2, row = 0; Y < c.height; Y += step, row++) for (let X = (row % 2) * step / 2; X < c.width; X += step)
    if (i < N && px[((Y | 0) * c.width + (X | 0)) * 4 + 3] > 128) put(i++, b.l + X, b.t + Y, step * .46);
  spare(i);
}

const words = () => here.querySelector("div").getBoundingClientRect().top - here.getBoundingClientRect().top;   // where this section's text starts
const LAY = {
  name() { const w = W - 2 * Math.max(20, Math.min(64, W * .04)), t = H < 480 ? 52 : phone ? 90 : 70; letters(["Shreyash", "Mundhe"], { l: (W - w) / 2, t, w, h: Math.max(60, words() - t - 28) }, phone); },
  about() { FIG[fig](); },
  kap() { letters([number], box, true); },
  word() {                                                      // fill the space above the text, tails of y and g included
    const l = Math.max(20, Math.min(64, W * .04)), t = H < 480 ? 56 : 80, h = Math.min(H * .52, (words() - t - 24) / 1.14), say = [word.trim() || "say hi"];
    if (h < 60 && !phone) letters(say, { l: W * .54, t, w: W * .42, h: H * .55 });   // no room above: go beside it
    else letters(say, { l, t, w: W - 2 * l, h: Math.max(60, h) });
  },
  quakes() {
    const s = Math.min(box.w / 360, box.h / 150), L = box.l + (box.w - 360 * s) / 2, T = box.t + (box.h - 150 * s) / 2;
    data.quakes.forEach(([lon, lat, a, b], i) => {
      const X = L + ((lon + 360 - 25) % 360) * s, Y = T + (78 - lat) * s, moved = Math.abs(b - a) >= .295; // map cut through the Atlantic: the Pacific stays whole
      put(i, X, Y, (phone ? .8 : 1.5) * Math.pow(1.9, b - 6) + .9, moved ? RED : INK);
      hits.push([X, Y, `First ${a.toFixed(1)}, now ${b.toFixed(1)}`]);
    });
    spare(data.quakes.length);
  },
  kill() {
    const per = phone ? 100 : 50, k = data.kill, whole = Math.round(k.events / per), lost = Math.round(k.lost / per), twice = Math.round(k.twice / per);
    const gap = box.w * .07, w = (box.w - 2 * gap) / 3, cols = phone ? 16 : 24, s = Math.min(w / cols, box.h * .9 / Math.ceil((whole + twice) / cols)), base = box.t + box.h - 46;
    let i = 0;
    [["Saves first", 0, lost], ["Saves late", twice, 0], ["Mine", 0, 0]].forEach(([name, extra, miss], b) => {
      const l = box.l + b * (w + gap), gone = new Set();
      for (let q = 0; gone.size < miss; q++) gone.add(Math.floor((q * .61803 % 1) * whole)); // positions of holes are illustrative, the count is real
      for (let q = 0; q < whole + extra; q++) { const X = l + (q % cols + .5) * s, Y = base - (Math.floor(q / cols) + .5) * s;
        if (gone.has(q)) put(i++, X, Y, s * .13, RED); else put(i++, X, Y, s * .37, q >= whole ? RED : INK); }
      labels.push([name, l, base + 22, 700], [b === 0 ? `${k.lost.toLocaleString("en-IN")} lost` : b === 1 ? `${k.twice.toLocaleString("en-IN")} twice` : "none lost", l, base + 43, 450]);
    });
    spare(i);
  },
  money() {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri"], w = box.w / 5, base = box.t + box.h - 46, most = Math.max(...data.paydays), cols = Math.ceil(Math.sqrt(most * w * .86 / (box.h - 60)));
    const s = Math.min(w * .86 / cols, (box.h - 60) / Math.ceil(most / cols)); let i = 0;
    days.forEach((d, b) => {
      const l = box.l + b * w;
      for (let q = 0; q < data.paydays[b]; q++) if (i < N) put(i++, l + (q % cols + .5) * s, base - (Math.floor(q / cols) + .5) * s, s * .38);
      labels.push([d, l, base + 22, 700], [data.paydays[b].toLocaleString("en-IN"), l, base + 43, 450]);
    });
    spare(i);
  },
  late() {
    const edge = phone ? 50 : 104, w = (box.w - edge) / 5, names = w < 105 ? ["G", "A/G", "A", "A/R", "R"] : ["Green", "Amber/Green", "Amber", "Amber/Red", "Red"], lo = -1500, hi = 3700, Y = v => box.t + (hi - v) / (hi - lo) * (box.h - 40);
    data.slips.forEach(([rate, days], i) => {
      const spread = (((i * .754877) % 1) - .5) * w * .72;
      put(i, box.l + edge + (rate - .5) * w + spread, Y(days) + (((i * .569840) % 1) - .5) * 5, phone ? 1.9 : 3, RAG[rate]);
    });
    names.forEach((n, i) => labels.push([n, box.l + edge + (i + .5) * w, box.t + box.h - 6, 700, "center"]));
    labels.push([phone ? "+5 yrs" : "5 years late", box.l, Y(1826) + 5, 450], ["on time", box.l, Y(0) + 5, 450]);
    spare(data.slips.length);
  },
  pid() { pidStep(); },
};
/* ---- pictures of things I like ---- */
const caption = (a, b) => labels.push([a, box.l, box.t + box.h - 20, 700], [b, box.l, box.t + box.h + 3, 450]);
const luck = Float32Array.from({ length: 6200 }, () => { let s = -6; for (let k = 0; k < 12; k++) s += Math.random(); return s; });
const FIG = {
  primes() {                                                    // Ulam's spiral: count outwards from the middle
    const side = Math.floor(Math.sqrt(N)) - (Math.floor(Math.sqrt(N)) % 2 ? 0 : 1), n = side * side, h = box.h - 50, s = Math.min(box.w, h) / side;
    const no = new Uint8Array(n + 1); no[1] = 1; for (let a = 2; a * a <= n; a++) if (!no[a]) for (let b = a * a; b <= n; b += a) no[b] = 1;
    let X = 0, Y = 0, dx = 1, dy = 0, run = 1, left = 1, turns = 0;
    for (let v = 1; v <= n; v++) {
      put(v - 1, box.l + box.w / 2 + X * s, box.t + h / 2 + Y * s, s * (no[v] ? .13 : .47), INK);
      X += dx; Y += dy; if (!--left) { [dx, dy] = [dy, -dx]; if (++turns % 2 === 0) run++; left = run; }
    }
    spare(n); caption("Counting outwards in a spiral", "Big dots are primes. See the diagonals?");
  },
  rule() {                                                      // Rule 90: a cell is on when exactly one of the two above it is
    const rows = phone ? 64 : 128, h = box.h - 50, s = Math.min(box.w / (2 * rows), h / rows); let row = [1], i = 0;
    for (let q = 0; q < rows; q++) {
      row.forEach((on, k) => { if (on) put(i++, box.l + box.w / 2 + (2 * k - q) * s, box.t + h - (rows - q - .5) * s, s * .86); });
      row = Array.from({ length: q + 2 }, (_, k) => (row[k - 1] || 0) ^ (row[k] || 0));
    }
    spare(i); caption("Draw a dot if exactly one above it is a dot", "Keep going and you get this.");
  },
  bell() {
    const bins = phone ? 25 : 33, w = box.w / bins, h = box.h - 50, count = new Array(bins).fill(0), at = [];
    for (let i = 0; i < N; i++) { const b = Math.max(0, Math.min(bins - 1, Math.floor((luck[i] + 3.4) / 6.8 * bins))); at.push([b, count[b]++]); }
    const most = Math.max(...count), cols = Math.max(2, Math.round(w * .9 / Math.sqrt(w * .9 * h / most))), s = Math.min(w * .9 / cols, h / Math.ceil(most / cols));
    at.forEach(([b, q], i) => put(i, box.l + b * w + (q % cols + .5) * s, box.t + h - (Math.floor(q / cols) + .5) * s, s * .42));
    caption(`${N.toLocaleString("en-IN")} random numbers`, "One tells you nothing. A lot of them look like this.");
  },
};
document.querySelectorAll("[data-fig]").forEach(b => {
  const show = () => { if (fig === b.dataset.fig) return; fig = b.dataset.fig; document.querySelectorAll("[data-fig]").forEach(o => o.setAttribute("aria-pressed", o === b)); if (scene === "about") go("about"); };
  b.onclick = b.onfocus = show; b.onpointerenter = e => e.pointerType === "mouse" && show();
});

/* ---- Kaprekar: biggest minus smallest, again and again ---- */
let walk;
function road(n) { const out = []; while (n !== "6174") { const up = [...n].sort().join(""), down = [...up].reverse().join(""), d = String(down - up).padStart(4, "0"); out.push([down, up, d]); n = d; } return out; }
function travel(e) {
  e?.preventDefault(); clearTimeout(walk);
  const v = $("#digits").value, list = $("#steps"); list.textContent = "";
  const say = (t, strong) => { const li = document.createElement("li"); li.append(t); if (strong) { const b = document.createElement("b"); b.textContent = strong; li.append(b); } list.append(li); };
  if (!/^\d{4}$/.test(v)) return say("Four digits, please.");
  if (new Set(v).size === 1) return say("Those just give 0. Try different digits.");
  const steps = road(v); let i = 0;
  const show = n => { number = n; if (scene === "kap") { lay(); } };
  if (!steps.length) { show(v); return say("You started there. ", "6174"); }
  show(v);
  const next = () => { const [a, b, d] = steps[i++]; say(`${a} − ${b} = `, d); show(d); if (i < steps.length) walk = setTimeout(next, still.matches ? 0 : 1700); };
  walk = setTimeout(next, still.matches ? 0 : 900);
}
$("#four").onsubmit = travel;
$("#digits").oninput = e => { e.target.value = e.target.value.replace(/\D/g, ""); if (e.target.value.length === 4) travel(); };

function lay() { labels = []; hits = []; LAY[scene](); if (still.matches) { x.set(tx); y.set(ty); r.set(tr); noise = 0; } }

/* ---- a real PID loop pushing a slow, slightly springy load ---- */
const pid = { v: 0, s: 0, sum: 0, trace: new Array(360).fill(0), goal: new Array(360).fill(0), t: 0 }, knob = k => +$("#" + k).value;
function pidStep(warm) {
  for (let q = 0; q < 2; q++) {
    pid.t += 1 / 60;
    const goal = Math.floor(pid.t / 3) % 2 ? .22 : .78, err = goal - pid.v, dt = 1 / 60;
    pid.sum = Math.max(-2, Math.min(2, pid.sum + err * dt));
    const push = Math.max(-60, Math.min(60, knob("kp") * err + knob("ki") * pid.sum - knob("kd") * pid.s));
    pid.s += (push - 2 * pid.s) * dt; pid.v = Math.max(-.3, Math.min(1.3, pid.v + pid.s * dt));
    if (q) { pid.trace.push(pid.v); pid.trace.shift(); pid.goal.push(goal); pid.goal.shift(); }
  }
  if (warm) return;
  const M = Math.floor(N * .62), n = pid.trace.length;
  for (let i = 0; i < N; i++) {
    const line = i < M, u = line ? i / M : (i - M) / (N - M), k = Math.min(n - 1, Math.floor(u * n)), v = line ? pid.trace[k] : pid.goal[k];
    put(i, box.l + u * box.w, box.t + box.h * (1 - Math.max(-.1, Math.min(1.1, v))) + (line ? (seed[i] - .5) * 16 : 0), line ? 2 : 1.3, line ? INK : RED);
  }
}
document.querySelectorAll(".knobs input").forEach(k => { const show = () => k.nextElementSibling.value = k.value; k.oninput = show; show(); });

for (let k = 0; k < 420; k++) pidStep(true);                      // arrive with the wobble already on screen

/* ---- noise comes from you ---- */
let px = -1, py = -1, pt = 0;
addEventListener("pointermove", e => {
  off = here.getBoundingClientRect().top;
  const now = performance.now(), dt = Math.max(8, now - pt);
  if (px >= 0 && e.pointerType === "mouse" && scene !== "pid" && !still.matches) {
    const speed = Math.hypot(e.clientX - px, e.clientY - py) / dt;      // px per ms
    if (speed > 2.6) noise = Math.min(1, noise + (speed - 2.6) * .05);  // an ordinary reach for a link stays quiet
  }
  px = e.clientX; py = e.clientY; pt = now; hover();
}, { passive: true });
function hover() {
  let best = null, near = 14;
  if (noise < .1) for (const h of hits) { const d = Math.hypot(h[0] - px, h[1] + off - py); if (d < near) { near = d; best = h; } }
  tip.hidden = !best;
  if (best) { tip.textContent = best[2]; tip.style.transform = `translate(${Math.min(px + 16, W - 210)}px,${py + 18}px)`; }
}
addEventListener("pointerdown", e => {
  px = e.clientX; py = e.clientY; hover();
  if (e.pointerType === "touch" && !e.target.closest("a,button,input,label") && tip.hidden && !still.matches) noise = Math.min(1, noise + .6);
});

/* ---- type anywhere ---- */
let back;
const spell = t => {                                            // an empty word gives the name back
  word = t; const end = here.id === "bye"; if (end) $("#word").value = t;
  clearTimeout(back); go(t || end ? "word" : "name");
  if (t && !end) back = setTimeout(() => spell(""), 9000);
};
addEventListener("keydown", e => {
  if (e.target.matches("input") || e.ctrlKey || e.metaKey || e.altKey || !["name", "word"].includes(scene)) return;
  if (e.key === "Escape" && word) return spell("");
  if (e.key === "Backspace" && word) { e.preventDefault(); return spell(word.slice(0, -1)); }
  if (e.key === " " && word && !e.target.matches("a,button")) { e.preventDefault(); return spell((word + " ").slice(0, 12)); }
  if (/^[\p{L}\p{N}!?]$/u.test(e.key)) spell((word + e.key).slice(0, 12));
});
$("#word").oninput = e => { word = e.target.value; lay(); };

/* ---- mail: a computer may have no mail app, so open Gmail with my address filled in. Phones do have one. ---- */
if (matchMedia("(hover:hover)").matches) document.querySelectorAll(".mailto").forEach(a => {
  a.href = "https://mail.google.com/mail/?view=cm&fs=1&to=" + a.getAttribute("href").slice(7); a.target = "_blank"; a.rel = "noopener";
});

/* ---- say shh: sound stays in this tab ---- */
let ear = null;
$("#mic").onclick = async e => {
  const b = e.currentTarget;
  if (ear) { ear.stream.getTracks().forEach(t => t.stop()); ear.ctx.close(); ear = null; b.textContent = "shush it with your voice"; return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: false, autoGainControl: false } });
    const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
    ear = { stream, ctx, an, bins: new Uint8Array(an.frequencyBinCount), calm: 0 }; b.textContent = "say shhh (click to stop listening)";
  } catch { b.textContent = "hold still, there's no microphone"; }
};
function listen() {
  ear.an.getByteFrequencyData(ear.bins);
  const hz = ear.ctx.sampleRate / 1024, band = (a, b) => { let s = 0, n = 0; for (let i = a / hz | 0; i < b / hz && i < ear.bins.length; i++, n++) s += ear.bins[i]; return s / n; };
  const hiss = band(2500, 8000), voice = band(120, 900);               // "shh" is all hiss, talking is mostly low
  if (hiss > 45 && hiss > voice * .8) ear.calm = 2.5;
  ear.calm = Math.max(0, ear.calm - 1 / 60);
  noise += ((ear.calm ? 0 : .8) - noise) * (ear.calm ? .08 : .02);
}

/* ---- draw ---- */
function go(name) { scene = name; if (!still.matches && name !== "word") noise = Math.max(noise, .45); lay(); tip.hidden = true; }
function frame() {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const q = rest.getBoundingClientRect(); if (q.top <= 0 && q.bottom >= H) return;   // nothing to see behind it
  off = here.getBoundingClientRect().top;                                             // the picture belongs to its section and scrolls with it
  if (ear) listen(); else noise *= .965;
  if (noise < .004) noise = 0;
  if (scene === "pid" && !(still.matches && pid.t > 9)) pidStep();
  g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.translate(0, off);
  const pull = .055 * (1 - noise) + .002, shake = noise * noise * 5.2, paths = new Map(), quick = scene === "pid" && noise < .05;
  for (let i = 0; i < N; i++) {
    if (still.matches || (quick && Math.abs(tx[i] - x[i]) < 3)) { x[i] = tx[i]; y[i] = ty[i]; vx[i] = vy[i] = 0; }
    else {
      vx[i] = (vx[i] + (tx[i] - x[i]) * pull + (Math.random() - .5) * shake) * .8;
      vy[i] = (vy[i] + (ty[i] - y[i]) * pull + (Math.random() - .5) * shake) * .8;
      x[i] += vx[i]; y[i] += vy[i];
    }
    const want = on[i] ? tr[i] : noise > .15 ? 1.4 : 0;
    r[i] += (want - r[i]) * .12;
    if (r[i] < .25) continue;
    let p = paths.get(col[i]); if (!p) paths.set(col[i], p = new Path2D());
    p.moveTo(x[i] + r[i], y[i]); p.arc(x[i], y[i], r[i], 0, 6.2832);
  }
  for (const [c, p] of paths) { g.fillStyle = c; g.fill(p); }
  if (labels.length && noise < .3) {
    g.globalAlpha = 1 - noise / .3; g.fillStyle = INK;
    for (const [t, X, Y, wt, al] of labels) { g.font = `${wt} ${phone && !tall ? 14 : 18}px Anek, sans-serif`; g.textAlign = al || "left"; g.fillText(t, X, Y); }
    g.globalAlpha = 1;
  }
}

const seen = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  document.body.style.setProperty("--bg", e.target.dataset.bg);
  if (!e.target.dataset.scene) return;
  if (here !== e.target) {
    const jump = here.getBoundingClientRect().top - e.target.getBoundingClientRect().top;
    for (let i = 0; i < N; i++)
      if (phone) { x[i] = box.l + Math.random() * box.w; y[i] = box.t + Math.random() * box.h; vx[i] = vy[i] = r[i] = 0; }   // start as noise inside the new picture, never fly over the words
      else y[i] += jump;                                                                                                       // same spot on screen, new section
    here = e.target; word = ""; clearTimeout(back); $("#word").value = "";
    if (scene === "word") scene = "";
    if (here.id === "kap" && !$("#steps").children.length) travel();
  }
  if (scene !== e.target.dataset.scene) go(e.target.dataset.scene);
}), { rootMargin: "-49% 0px -50% 0px" });
resize(); addEventListener("resize", resize); still.addEventListener("change", lay);
document.querySelectorAll("[data-bg]").forEach(s => seen.observe(s));
frame();
