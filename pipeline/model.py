"""How long does wet cotton take to dry in this weather?

Energy balance on a hanging cloth (Penman 1948), then a falling-rate phase below the
critical moisture content, stopping at cotton's equilibrium regain for the air's humidity.
That last part is the monsoon: above roughly 85% RH, cotton settles wetter than "dry".

sukhega/model.js is the same model. tests/test_model.py holds the two together.
"""
import json
import numpy as np
import config as c

P = json.loads((c.SITE / "sukhega/data/params.json").read_text())


# A hung shirt is two layers. Each layer has one face to the air (less some overlap: 0.8), and the
# sun lands on one side only, at a slant, so per layer it gets about 0.16 of what flat ground gets.
def hourly_terms(t, rh, wind, sun, rain, setup="line", load="tshirt", p=P):
    """Weather -> (constant-phase drying rate per hour, equilibrium moisture, rain gain per hour)."""
    s, l = p["setups"][setup], p["loads"][load]
    es = 0.6108 * np.exp(17.27 * t / (t + 237.3))
    slope = 4098 * es / (t + 237.3) ** 2
    vpd = es * (1 - np.clip(rh, 0, 100) / 100)
    u = np.maximum(wind * s["wind"], s["min_wind"])
    h = p["exposed_sides"] * (p["h_still"] + p["h_wind"] * u)
    watts = (slope * sun * s["sun"] + h * vpd) / (slope + p["gamma_kpa_per_k"])
    rate = watts / p["latent_wh_per_g"] / l["gsm"]
    eq = np.interp(rh, p["regain_rh"], p["regain_x"])
    gain = rain * 1000 * p["rain_capture"] * s["rain"] / l["gsm"]
    return rate, eq, gain


def drying_hours(rate, eq, gain, load="tshirt", p=P):
    """Arrays shaped (loads, hours) -> hours until dry. NaN means not within the horizon."""
    n, hours = rate.shape
    x = np.full(n, p["loads"][load]["x0"])
    out = np.full(n, np.nan)
    dt = 1 / p["substeps"]
    for k in range(hours):
        r, e, g = rate[:, k], eq[:, k], gain[:, k]
        span = np.maximum(p["critical_moisture"] - e, 1e-6)
        for j in range(p["substeps"]):
            x = np.minimum(x + g * dt, np.maximum(x, p["max_moisture"]))
            step = r * dt * np.clip((x - e) / span, 0, 1)
            x = np.where(x > e, np.maximum(x - step, e), x)
            newly = np.isnan(out) & (x <= p["dry_at"])
            out[newly] = k + (j + 1) * dt
    return out


def every_start(t, rh, wind, sun, rain, setup="line", load="tshirt", p=P):
    """Hang a load at every hour of a series. The last horizon-1 hours have no full window."""
    H = p["horizon_h"]
    terms = hourly_terms(t, rh, wind, sun, rain, setup, load, p)
    return drying_hours(*[np.lib.stride_tricks.sliding_window_view(a, H) for a in terms], load, p)
