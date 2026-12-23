import { dry } from "./model.js";
import { forecast, clock, duration } from "../assets/weather.js";
const $ = s => document.querySelector(s);
const [params, res] = await Promise.all(["params", "results"].map(f => fetch(`data/${f}.json`).then(r => r.json())));
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const state = { place: null, sky: null, start: 0, picked: null };
const pick = name => $(`input[name=${name}]:checked`).value;

/* ---------- live answer ---------- */
const names = Object.keys(res.cities).sort();
$("#city").innerHTML = names.map(k => `<option>${k}</option>`).join("");
$("#city").value = "Pune";

async function load(place, label) {
  state.place = label;
  $("#answer").setAttribute("aria-busy", "true");
  $("#words").textContent = `Getting the sky over ${label}.`;
  try {
    const [sky] = await forecast([place], 4);
    if (state.place !== label) return;           // a newer choice won
    state.sky = sky; state.picked = null;
    state.start = Math.max(0, sky.hours.findIndex(h => h.time === sky.now));
    draw();
  } catch {
    if (state.place !== label) return;
    state.sky = null;
    $("#verdict").textContent = "पता नहीं";
    $("#words").innerHTML = `"No idea." The weather service did not answer. <button class="link" type="button" id="retry">Try again</button>`;
    $("#retry").onclick = () => load(place, label);
    $("#bars").innerHTML = $("#ticks").innerHTML = $("#curve").innerHTML = "";
  }
  $("#answer").removeAttribute("aria-busy");
}

const dayWord = (time, now) => time.slice(0, 10) === now.slice(0, 10) ? "today" : "tomorrow";
function draw() {
  if (!state.sky) return;
  const { hours, now } = state.sky, setup = pick("setup"), thing = pick("load");
  const runs = Array.from({ length: 24 }, (_, i) => dry(hours.slice(state.start + i, state.start + i + 48), params, setup, thing));
  const i = state.picked ?? 0, run = runs[i], from = hours[state.start + i];
  const ok = run.hours !== null && run.hours <= 12;
  $("#answer").className = "answer " + (ok ? "yes" : "no");
  $("#verdict").textContent = ok ? "सूखेगा" : "नहीं सूखेगा";
  const when = i === 0 ? "now" : `at ${clock(+from.time.slice(11, 13))} ${dayWord(from.time, now)}`;
  const best = runs.reduce((b, r, k) => r.hours !== null && (b < 0 || r.hours < runs[b].hours) ? k : b, -1);
  let text = run.hours === null ? `It won't dry. Hang it ${when} and it is still damp two days later.`
    : ok ? `It will dry. Hang it ${when} and it takes about ${duration(run.hours)}.`
    : `Not in a day's hanging. Hung ${when}, it needs about ${duration(run.hours)}.`;
  if (best >= 0 && best !== i && (run.hours === null || runs[best].hours < run.hours - .75)) {
    const b = hours[state.start + best];
    text += ` Best slot: ${clock(+b.time.slice(11, 13))} ${dayWord(b.time, now)}, ${duration(runs[best].hours)}.`;
  }
  $("#words").textContent = text;

  const top = Math.max(12, ...runs.map(r => r.hours ?? 0));
  $("#bars").innerHTML = runs.map((r, k) => {
    const h = hours[state.start + k], label = `Hang at ${clock(+h.time.slice(11, 13))} ${dayWord(h.time, now)}: ${r.hours === null ? "not dry in 48 h" : duration(r.hours)}`;
    return `<button type="button" data-k="${k}" title="${label}" aria-label="${label}" aria-pressed="${k === i}" class="${r.hours === null ? "never" : ""}"><i style="height:${r.hours === null ? 100 : r.hours / top * 100}%"></i></button>`;
  }).join("");
  $("#ticks").innerHTML = runs.map((_, k) => k % 3 ? "" : `<span>${clock(+hours[state.start + k].time.slice(11, 13)).replace(" ", "")}</span>`).join("");
  curve(run.trace, hours.slice(state.start + i));
}

function curve(trace, hrs) {
  const W = Math.max(300, $("#curve").clientWidth || 760), H = 230, L = 44, R = 14, T = 14, B = 30, n = trace.length - 1;
  const X = k => L + k / n * (W - L - R), hi = Math.max(.7, ...trace), Y = v => T + (1 - v / hi) * (H - T - B);
  $("#curve").setAttribute("viewBox", `0 0 ${W} ${H}`);
  const ticks = [0, .2, .4, .6, .8, 1].filter(v => v <= hi);
  $("#curve").innerHTML = ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ddd"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${Math.round(v * 100)}%</text>`).join("")
    + Array.from({ length: Math.floor(n / 12) + 1 }, (_, k) => `<text x="${X(k * 12)}" y="${H - 6}" text-anchor="${k * 12 === n ? "end" : k ? "middle" : "start"}">${k ? k * 12 + " h" : "hung"}</text>`).join("")
    + `<line x1="${L}" x2="${W - R}" y1="${Y(params.dry_at)}" y2="${Y(params.dry_at)}" stroke="#c4161f" stroke-width="1.5"/><text x="${W - R}" y="${Y(params.dry_at) - 7}" text-anchor="end" style="fill:#1c1a1f">feels dry below this</text>`
    + `<path d="${trace.map((v, k) => (k ? "L" : "M") + X(k).toFixed(1) + " " + Y(v).toFixed(1)).join("")}" fill="none" stroke="#2f7d40" stroke-width="3" stroke-linejoin="round"/>`
    + `<g id="cur" visibility="hidden"><line y1="${T}" y2="${H - B}" stroke="#1c1a1f"/><circle r="5.5" fill="#2f7d40" stroke="#fff" stroke-width="2"/></g>`;
  const svg = $("#curve"), read = $("#read"), cur = $("#cur"), rest = "Move along the line to read any hour.";
  read.textContent = rest;
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), k = Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * n)));
    cur.setAttribute("visibility", "visible"); cur.setAttribute("transform", `translate(${X(k)} 0)`);
    cur.lastChild.setAttribute("cy", Y(trace[k]));
    const h = hrs[k];
    read.textContent = `${k} h in${h ? ` (${clock(+h.time.slice(11, 13))})` : ""}: ${Math.round(trace[k] * 100)}% water by weight` + (h ? `. Air ${Math.round(h.t)}°C, ${Math.round(h.rh)}% humid.` : ".");
  };
  svg.onpointerleave = () => { cur.setAttribute("visibility", "hidden"); read.textContent = rest; };
}

$("#city").onchange = e => load(res.cities[e.target.value], e.target.value);
$("#here").onclick = () => {
  const say = t => { $("#here-note").textContent = t; };
  if (!navigator.geolocation) return say("This browser cannot share a location. Pick a city instead.");
  say("Waiting for permission.");
  navigator.geolocation.getCurrentPosition(p => {
    say("Using your location, rounded to about 1 km. It goes only to the weather service.");
    load({ lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }, "your place");
  }, () => say("Location was not shared. Pick a city instead."), { timeout: 10000 });
};
document.querySelectorAll("input[name=setup],input[name=load]").forEach(x => x.onchange = draw);
$("#bars").onclick = e => { const b = e.target.closest("button"); if (b) { state.picked = +b.dataset.k; draw(); $(`#bars [data-k="${b.dataset.k}"]`).focus(); } };

/* ---------- findings ---------- */
const RAMP = ["#e8f5e9", "#c2e3c5", "#93cb9a", "#62ab6e", "#3b8a4b", "#226a34", "#124a22"]; // light = dries, dark = does not
function heat(setup) {
  const rows = Object.entries(res.p_dry).map(([k, v]) => [k, v[setup]]).sort((a, b) => a[1][6] - b[1][6]);
  $("#heat").innerHTML = `<thead><tr><th scope="col">City</th>${MONTHS.map(m => `<th scope="col">${m}</th>`).join("")}</tr></thead><tbody>` +
    rows.map(([k, v]) => `<tr><th scope="row">${k}</th>${v.map((p, m) => {
      const s = Math.min(6, Math.floor((1 - p) * 7));
      return `<td style="background:${RAMP[s]};color:${s > 3 ? "#fff" : "#1c1a1f"}" title="${k}, ${MONTHS[m]}: ${Math.round(p * 100)}% of days">${Math.round(p * 100)}</td>`; }).join("")}</tr>`).join("") + "</tbody>";
}
document.querySelectorAll("input[name=heat]").forEach(x => x.onchange = () => heat(x.value));
heat("line");

const runs = res.streaks.filter(s => s.setup === "line").sort((a, b) => b.days - a.days).slice(0, 12), most = runs[0].days;
const nice = d => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
$("#runs").innerHTML = runs.map(s => `<li title="${nice(s.start)} to ${nice(s.end)}"><b>${s.city}</b><div><i style="width:calc((100% - var(--room))*${s.days / most})"></i><small>${s.days} days, from ${nice(s.start)}</small></div></li>`).join("");

const RULES = { corrected_says: "Sukhega, corrected", model_says: "Sukhega, raw physics", rain_rule_says: "“No rain forecast, so hang it”", climate_says: "What this month is usually like", yesterday_says: "Same as yesterday" };
const pc = x => (x * 100).toFixed(1) + "%", bt = res.backtest.line_monsoon.rules;
$("#backtest tbody").innerHTML = Object.entries(RULES).map(([k, n]) => `<tr class="${k === "corrected_says" ? "me" : ""}"><th scope="row">${n}</th><td>${pc(bt[k].accuracy)}</td><td>${pc(bt[k].wet_surprises)}</td><td>${pc(bt[k].missed_days)}</td></tr>`).join("");

let wide = innerWidth;
addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; draw(); } });
load(res.cities.Pune, "Pune");
