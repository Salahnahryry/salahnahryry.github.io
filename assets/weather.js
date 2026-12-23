// Live hourly forecast from Open-Meteo, shaped for the drying model.
const VARS = "temperature_2m,relative_humidity_2m,wind_speed_10m,shortwave_radiation,precipitation";
export async function forecast(places, days = 4) {
  const q = new URLSearchParams({ latitude: places.map(p => p.lat).join(), longitude: places.map(p => p.lon).join(),
    hourly: VARS, forecast_days: days, timezone: "auto", wind_speed_unit: "ms" });
  const r = await fetch("https://api.open-meteo.com/v1/forecast?" + q, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error("weather " + r.status);
  const body = await r.json();
  return [body].flat().map(b => ({
    now: new Date(Date.now() + b.utc_offset_seconds * 1000).toISOString().slice(0, 13) + ":00",
    hours: b.hourly.time.map((time, i) => ({ time, t: b.hourly.temperature_2m[i], rh: b.hourly.relative_humidity_2m[i],
      wind: b.hourly.wind_speed_10m[i], sun: b.hourly.shortwave_radiation[i], rain: b.hourly.precipitation[i] }))
      .filter(h => [h.t, h.rh, h.wind, h.sun, h.rain].every(Number.isFinite)) }));
}
export const clock = h => `${h % 12 || 12} ${h % 24 < 12 ? "am" : "pm"}`;
export function duration(h) {
  if (h === null) return "over 48 h";
  const m = Math.round(h * 4) * 15;
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}
