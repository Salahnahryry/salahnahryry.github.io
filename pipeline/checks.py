"""Data contract. Each check is a query that must return zero bad rows."""
CONTRACT = {
    "one row per source, city, hour":
        "SELECT count(*) - count(DISTINCT (source, city, ts)) FROM stg_weather",
    "no missing hours inside a series":
        """SELECT count(*) FROM (SELECT ts - lag(ts) OVER (PARTITION BY source, city ORDER BY ts) AS gap
           FROM stg_weather) WHERE gap <> INTERVAL 1 HOUR""",
    "no nulls":
        "SELECT count(*) FROM stg_weather WHERE t IS NULL OR rh IS NULL OR wind IS NULL OR sun IS NULL OR rain IS NULL",
    "values are physically possible":
        """SELECT count(*) FROM stg_weather WHERE t NOT BETWEEN -30 AND 52 OR rh NOT BETWEEN 0 AND 100
           OR wind NOT BETWEEN 0 AND 60 OR sun NOT BETWEEN 0 AND 1300 OR rain NOT BETWEEN 0 AND 250""",
    "sun is down at local midnight (timezone check)":
        "SELECT count(*) FROM stg_weather WHERE hour(ts) IN (0, 1, 23) AND sun > 0",
    "every configured city arrived":
        "SELECT {n_cities} - count(DISTINCT city) FROM stg_weather WHERE source = 'actual'",
}


def run(con, n_cities):
    results = {name: con.execute(q.format(n_cities=n_cities)).fetchone()[0] for name, q in CONTRACT.items()}
    for name, bad in results.items():
        print(f"{'ok  ' if bad == 0 else 'FAIL'} {name}: {bad}")
    return results
