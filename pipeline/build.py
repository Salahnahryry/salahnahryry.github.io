"""raw JSON -> staging -> contract -> simulated loads -> marts -> JSON the site reads."""
import copy, json, sys, time
from concurrent.futures import ProcessPoolExecutor
import duckdb, numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
import checks, config as c, model

WORKERS = 4
MONSOON = [6, 7, 8, 9]


def sql(con, name):
    text = (c.ROOT / "sql" / name).read_text(encoding="utf-8")
    con.execute(text.replace("{raw}", c.RAW.as_posix()).replace("{test_year}", str(c.BACKTEST_YEAR))
                .replace("{train_year}", str(c.TRAIN_YEAR)))


def simulate(args):
    source, city, df = args
    w = [df[k].to_numpy() for k in ("t", "rh", "wind", "sun", "rain")]
    n = len(df) - model.P["horizon_h"] + 1
    return pd.concat([pd.DataFrame({"source": source, "city": city, "setup": s,
                                    "hang_ts": df.ts.to_numpy()[:n], "dry_h": model.every_start(*w, setup=s)})
                      for s in model.P["setups"]])


def variants():
    """One assumption at a time, each moved well past where I believe it."""
    for path, lo, hi in [(("dry_at",), .10, .14), (("exposed_sides",), .6, 1.1), (("rain_capture",), .25, .75),
                         (("critical_moisture",), .22, .38), (("setups", "line", "sun"), .08, .25),
                         (("setups", "line", "wind"), .3, .7), (("loads", "tshirt", "x0"), .45, .85)]:
        for v in (lo, hi):
            p = copy.deepcopy(model.P)
            d = p
            for k in path[:-1]:
                d = d[k]
            d[path[-1]] = v
            yield f"{path[-1] if path[0] != 'setups' else 'line ' + path[-1]} = {v}", p


def july_rates(args):
    """Share of July 8 am line loads dry by evening, per city, under one set of assumptions."""
    name, p, frames = args
    out = {}
    H = p["horizon_h"]
    for city, df in frames.items():
        terms = model.hourly_terms(*[df[k].to_numpy() for k in ("t", "rh", "wind", "sun", "rain")], "line", "tshirt", p)
        idx = np.flatnonzero((df.ts.dt.month == 7) & (df.ts.dt.hour == 8))
        win = [np.lib.stride_tricks.sliding_window_view(a, H)[idx] for a in terms]
        out[city] = float(np.mean(model.drying_hours(*win, "tshirt", p) <= 11))
    return name, out


def correct(bt):
    """The raw forecast runs damp. Learn by how much on the training year, then never look back at it."""
    x = ["fc_dry_h", "fc_rh", "fc_sun", "climate_p"]
    out = []
    for _, g in bt.groupby("setup"):
        train, test = g[g.year == c.TRAIN_YEAR], g[g.year == c.BACKTEST_YEAR].copy()
        fit = make_pipeline(StandardScaler(), LogisticRegression()).fit(train[x], train.actual.astype(int))
        test["corrected_says"] = fit.predict_proba(test[x])[:, 1] >= 0.5
        out.append(test)
    return pd.concat(out)


def score(bt, col):
    said, was = bt[col].to_numpy(bool), bt["actual"].to_numpy(bool)
    return {"accuracy": (said == was).mean(),
            "wet_surprises": (said & ~was).sum() / max(said.sum(), 1),     # told yes, came home to wet clothes
            "missed_days": (~said & was).sum() / max(was.sum(), 1)}        # a good day you were warned off


def bootstrap_gap(bt, a, b, n=2000, seed=7):
    """Accuracy gap a-b. Resamples whole weeks across all cities: neighbours share weather."""
    diff = (bt[a] == bt.actual).astype(float) - (bt[b] == bt.actual).astype(float)
    g = diff.groupby(pd.to_datetime(bt.day).dt.isocalendar().week.to_numpy()).agg(["sum", "count"]).to_numpy()
    pick = np.random.default_rng(seed).integers(0, len(g), (n, len(g)))
    s = g[pick].sum(axis=1)
    return [float(diff.mean()), *map(float, np.percentile(s[:, 0] / s[:, 1], [2.5, 97.5]))]


def main():
    t0 = time.time()
    c.DB.parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(c.DB))
    sql(con, "10_staging.sql")
    if any(checks.run(con, len(c.CITIES)).values()):
        sys.exit("contract broken, nothing published")

    wx = con.execute("SELECT * FROM stg_weather ORDER BY source, city, ts").df()
    groups = [(s, k, g.reset_index(drop=True)) for (s, k), g in wx.groupby(["source", "city"])]
    actual = {k: g for s, k, g in groups if s == "actual"}
    with ProcessPoolExecutor(WORKERS) as ex:
        loads = pd.concat(ex.map(simulate, groups))
        jobs = [("as published", model.P, actual)] + [(n, p, actual) for n, p in variants()]
        sens = dict(ex.map(july_rates, jobs))
    con.execute("CREATE OR REPLACE TABLE fct_loads AS SELECT * FROM loads")
    sql(con, "30_marts.sql")

    bt = correct(con.execute("SELECT * FROM mart_backtest").df())
    rules = ["corrected_says", "model_says", "rain_rule_says", "climate_says", "yesterday_says"]
    backtest = {}
    for setup in ("line", "balcony"):
        for label, months in (("year", range(1, 13)), ("monsoon", MONSOON)):
            b = bt[(bt.setup == setup) & bt.month.isin(months)]
            backtest[f"{setup}_{label}"] = {
                "n": len(b), "base_rate": float(b.actual.mean()),
                "rules": {r: {k: float(v) for k, v in score(b, r).items()} for r in rules},
                "gaps": {f"{x} - {y}": bootstrap_gap(b, x, y) for x, y in [
                    ("model_says", "rain_rule_says"), ("corrected_says", "rain_rule_says"),
                    ("corrected_says", "yesterday_says"), ("corrected_says", "climate_says")]}}

    base = pd.Series(sens["as published"])
    sensitivity = [{"assumption": k, "mean_july": float(np.mean(list(v.values()))),
                    "rank_corr": float(base.corr(pd.Series(v), method="spearman"))} for k, v in sens.items()]

    grid = {}
    for city, setup, m, p in con.execute("SELECT city, setup, month, p_dry FROM mart_city_month ORDER BY ALL").fetchall():
        grid.setdefault(city, {}).setdefault(setup, []).append(round(p, 3))
    hang = {}
    for city, setup, m, h, med in con.execute(
            "SELECT city, setup, month, hang_hour, median_h FROM mart_hang_hour ORDER BY ALL").fetchall():
        hang.setdefault(city, {}).setdefault(setup, {}).setdefault(str(m), []).append(round(med, 1))
    streaks = [dict(city=a, setup=b, start=str(s)[:10], end=str(e)[:10], days=d) for a, b, s, e, d in
               con.execute("SELECT * FROM mart_wet_streaks ORDER BY setup, days DESC").fetchall()]
    n_loads, n_hours = con.execute("SELECT (SELECT count(*) FROM fct_loads), (SELECT count(*) FROM stg_weather)").fetchone()

    out = {"cities": {k: {"lat": v[0], "lon": v[1], "region": v[2]} for k, v in c.CITIES.items()},
           "p_dry": grid, "hang_hour": hang, "streaks": streaks, "backtest": backtest, "sensitivity": sensitivity,
           "counts": {"loads": n_loads, "weather_hours": n_hours, "cities": len(c.CITIES),
                      "from": c.YEARS[0], "to": c.YEARS[-1], "test_year": c.BACKTEST_YEAR}}
    (c.SITE / "sukhega/data/results.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"{n_loads:,} loads from {n_hours:,} weather hours in {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
