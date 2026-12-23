"""Pull hourly weather from Open-Meteo. Idempotent: a finished file is never refetched.

Two sources per city:
  actual    ERA5 reanalysis, what the weather was
  forecast  the forecast issued one day earlier, what you would have been told
"""
import json, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import requests
import config as c

URLS = {"actual": "https://archive-api.open-meteo.com/v1/archive",
        "forecast": "https://previous-runs-api.open-meteo.com/v1/forecast"}
_lock, _spent = threading.Lock(), []


def throttle(weight):
    """Sliding one-minute budget shared by all workers."""
    while True:
        with _lock:
            now = time.monotonic()
            _spent[:] = [(t, w) for t, w in _spent if now - t < 60]
            if sum(w for _, w in _spent) + weight <= c.API_WEIGHT_PER_MIN:
                _spent.append((now, weight))
                return
        time.sleep(1)


def get(url, params, weight, job):
    for attempt in range(6):
        throttle(weight)
        try:
            r = requests.get(url, params=params, timeout=45)
        except requests.RequestException as e:
            print("retry", job, type(e).__name__, flush=True); time.sleep(2 ** attempt); continue
        if r.status_code == 200:
            return r.json()
        print("retry", job, r.status_code, r.text[:120], flush=True)
        # "Too many concurrent requests" clears in seconds; a spent budget needs the full minute.
        time.sleep(61 if r.status_code == 429 and "concurrent" not in r.text else 2 ** attempt)
    raise RuntimeError(f"gave up on {job}")


def fetch(job):
    source, city, year = job
    out = c.RAW / source / f"{city}_{year}.json"
    if out.exists():
        return "cached"
    lat, lon, _ = c.CITIES[city]
    suffix = "_previous_day1" if source == "forecast" else ""
    # The forecast archive times out on a full year, so it is read a quarter at a time.
    spans = [("01-01", "12-31")] if source == "actual" else \
        [("01-01", "03-31"), ("04-01", "06-30"), ("07-01", "09-30"), ("10-01", "12-31")]
    body = None
    for a, b in spans:
        part = get(URLS[source], dict(latitude=lat, longitude=lon, start_date=f"{year}-{a}", end_date=f"{year}-{b}",
                   hourly=",".join(v + suffix for v in c.VARS), timezone=c.TZ, wind_speed_unit="ms"), 27 / len(spans), job)
        if body is None:
            body = part
        else:
            for k, v in part["hourly"].items():
                body["hourly"][k] += v
    body["hourly"] = {k.removesuffix(suffix) if suffix else k: v for k, v in body["hourly"].items()}
    body["_meta"] = dict(source=source, city=city, year=year,
                         fetched_at=datetime.now(timezone.utc).isoformat(timespec="seconds"))
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(body)); tmp.replace(out)  # never leave a half file behind
    return "fetched"


def main():
    jobs = [("actual", k, y) for k in c.CITIES for y in c.YEARS]
    jobs += [("forecast", k, y) for y in (c.BACKTEST_YEAR, c.TRAIN_YEAR) for k in c.CITIES]
    done = 0
    with ThreadPoolExecutor(2) as ex:
        for res in ex.map(fetch, jobs):
            done += 1
            if done % 12 == 0:
                print(done, "/", len(jobs), res, flush=True)


if __name__ == "__main__":
    sys.exit(main())
