import { dry } from "../sukhega/model.js";
import { forecast, duration, clock } from "./weather.js";
const $ = s => document.querySelector(s);

// The ticket is dated by punching, like the real ones.
const d = new Date();
const cells = (n, on) => Array.from({ length: n }, (_, i) => `<i${i + 1 === on ? ' class="hole"' : ""}>${i + 1}</i>`).join("");
$("#months").innerHTML = cells(12, d.getMonth() + 1);
$("#days").innerHTML = cells(31, d.getDate());
$("#issued").textContent = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const names = { analyst: "an analyst", engineer: "an engineer", product: "a product person" };
function setLens(as) {
  document.body.dataset.as = as;
  document.querySelectorAll("[data-set]").forEach(b => b.setAttribute("aria-pressed", b.dataset.set === as));
  const others = Object.keys(names).filter(k => k !== as);
  $("#reading").innerHTML = `Told for someone hiring ${names[as]}. Switch to ` +
    others.map(k => `<button type="button" data-to="${k}">${k}</button>`).join(" or ") + ".";
  try { history.replaceState(null, "", as === "analyst" ? location.pathname + location.hash : "?for=" + as + location.hash); } catch {}
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-set],[data-to]");
  if (!b) return;
  setLens(b.dataset.set || b.dataset.to);
  if (b.dataset.to) $("#reading button").focus();
});
const asked = new URLSearchParams(location.search).get("for");
setLens(names[asked] ? asked : "analyst");

const SHIRT = `<svg viewBox="0 0 120 128" aria-hidden="true"><path class="shirt" d="M42 8 L22 14 L4 42 L22 54 L30 45 L30 112 L90 112 L90 45 L98 54 L116 42 L98 14 L78 8 Q60 26 42 8Z"/><rect class="peg" x="35" y="0" width="7" height="19"/><rect class="peg" x="78" y="0" width="7" height="19"/><path class="drip" d="M48 114q-5 8 0 9q5-1 0-9"/><path class="drip" d="M72 114q-5 8 0 9q5-1 0-9"/></svg>`;
const SHOW = ["Pune", "Mumbai", "Delhi", "Bengaluru", "Kolkata", "Chennai", "Cherrapunji", "Srinagar"];
const shirt = (city, i, ok, text) => `<li class="${ok ? "" : "wet"}" style="--i:${i}">${SHIRT}<b>${city}</b><small>${text}</small></li>`;

const get = f => fetch("sukhega/data/" + f).then(r => r.json());
const [params, results] = await Promise.all([get("params.json"), get("results.json")]);
const note = $("#line-note"), when = $("#when");
const usual = m => SHOW.map((c, i) => {
  const p = results.p_dry[c].line[m];
  return shirt(c, i, p >= .5, `${Math.round(p * 100)}% of days`);
}).join("");
const span = `${results.counts.from} to ${results.counts.to}`;
function july() {
  $("#line").innerHTML = usual(6);
  note.textContent = `July, ${span}. How often a T-shirt hung outside at 8 am was dry by 7 pm. Dark shirts fail on most days.`;
}
try {
  const sky = await forecast(SHOW.map(k => results.cities[k]), 4);
  const hour = +sky[0].now.slice(11, 13), late = hour > 13;
  const today = SHOW.map((city, i) => {
    const { hours, now } = sky[i];
    let at = hours.findIndex(h => h.time === now);
    if (late) at = hours.findIndex((h, j) => j > at && h.time.endsWith("T08:00"));
    const h = dry(hours.slice(at, at + 48), params).hours;
    const start = +hours[at].time.slice(11, 13), ok = h !== null && start + h <= 19;
    return shirt(city, i, ok, ok ? `dry in ${duration(h)}` : "not by evening");
  }).join("");
  const live = () => {
    $("#line").innerHTML = today;
    note.textContent = `Live forecast, for a cotton T-shirt hung outside at ${late ? "8 am tomorrow" : clock(hour) + " today"}. White shirts are dry by 7 pm. Dark ones are not.`;
  };
  let isLive = true;
  live();
  when.hidden = false;
  when.textContent = "Now show me July";
  when.onclick = () => { isLive = !isLive; (isLive ? live : july)(); when.textContent = isLive ? "Now show me July" : "Back to the live forecast"; };
} catch {
  const m = d.getMonth();
  $("#line").innerHTML = usual(m);
  note.textContent = `The live forecast did not load, so this is how often an 8 am wash dried by evening in this month, ${span}.`;
}
