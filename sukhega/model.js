// Same drying model as pipeline/model.py. pipeline/tests/test_model.py checks they agree.
function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
}

export function hourTerms(w, p, setup, load) {
  const s = p.setups[setup], l = p.loads[load];
  const es = 0.6108 * Math.exp(17.27 * w.t / (w.t + 237.3));
  const slope = 4098 * es / (w.t + 237.3) ** 2;
  const vpd = es * (1 - Math.min(100, Math.max(0, w.rh)) / 100);
  const u = Math.max(w.wind * s.wind, s.min_wind);
  const h = p.exposed_sides * (p.h_still + p.h_wind * u);
  const watts = (slope * w.sun * s.sun + h * vpd) / (slope + p.gamma_kpa_per_k);
  return {
    rate: watts / p.latent_wh_per_g / l.gsm,
    eq: interp(w.rh, p.regain_rh, p.regain_x),
    gain: w.rain * 1000 * p.rain_capture * s.rain / l.gsm,
  };
}

/** hours: [{t, rh, wind, sun, rain}] from the hour of hanging. Returns {hours|null, trace}. */
export function dry(hours, p, setup = "line", load = "tshirt") {
  let x = p.loads[load].x0, done = null;
  const dt = 1 / p.substeps, trace = [x], n = Math.min(hours.length, p.horizon_h);
  for (let k = 0; k < n; k++) {
    const { rate, eq, gain } = hourTerms(hours[k], p, setup, load);
    const span = Math.max(p.critical_moisture - eq, 1e-6);
    for (let j = 0; j < p.substeps; j++) {
      x = Math.min(x + gain * dt, Math.max(x, p.max_moisture));
      const step = rate * dt * Math.min(1, Math.max(0, (x - eq) / span));
      if (x > eq) x = Math.max(x - step, eq);
      if (done === null && x <= p.dry_at) done = k + (j + 1) * dt;
    }
    trace.push(x);
  }
  return { hours: done, trace };
}
