"""The SQL is tested on small hand-made tables whose answers can be worked out on paper."""
import datetime as dt
import duckdb, pandas as pd, pytest
import build, checks


@pytest.fixture
def con():
    con = duckdb.connect()
    ts = pd.date_range("2025-07-01", periods=24 * 12, freq="h")
    con.register("w", pd.DataFrame({"ts": ts}))
    con.execute("""CREATE TABLE stg_weather AS SELECT s.source, 'Testpur' AS city, ts, 25.0::DOUBLE AS t, 80.0::DOUBLE AS rh, 1.0::DOUBLE AS wind,
        CASE WHEN hour(ts) BETWEEN 7 AND 18 THEN 300.0::DOUBLE ELSE 0 END AS sun, 0.0::DOUBLE AS rain
        FROM w, (VALUES ('actual'), ('forecast')) s(source)""")
    return con


def test_contract_passes_clean_data_and_catches_each_fault(con):
    assert not any(checks.run(con, 1).values())
    con.execute("INSERT INTO stg_weather SELECT * FROM stg_weather LIMIT 1")
    con.execute("UPDATE stg_weather SET rh = 140 WHERE ts = '2025-07-03 05:00'")
    con.execute("UPDATE stg_weather SET sun = 200 WHERE ts = '2025-07-04 00:00'")
    con.execute("DELETE FROM stg_weather WHERE ts = '2025-07-06 10:00'")
    con.execute("UPDATE stg_weather SET t = NULL WHERE ts = '2025-07-08 10:00'")
    assert all(checks.run(con, 2).values())


def test_streaks_and_backtest_by_hand(con):
    # Mornings 1..11 July. Wet on 2, 3, 4 and on 8, 9. Forecast is wrong only on the 3rd.
    wet = {2, 3, 4, 8, 9}
    rows = []
    for year in (2023, 2025):
        for d in range(1, 12):
            for source in ("actual", "forecast"):
                bad = d in wet and not (source == "forecast" and d == 3)
                rows.append((source, "Testpur", "line", dt.datetime(year, 7, d, 8), None if bad else 6.0))
    loads = pd.DataFrame(rows, columns=["source", "city", "setup", "hang_ts", "dry_h"])
    con.execute("CREATE TABLE fct_loads AS SELECT * FROM loads")
    build.sql(con, "30_marts.sql")
    assert con.execute("SELECT days, day(start_day) FROM mart_wet_streaks").fetchone() == (3, 2)
    bt = con.execute("SELECT * FROM mart_backtest ORDER BY day").df()
    assert len(bt) == 10  # 1 July has no yesterday
    s = build.score(bt, "model_says")
    assert s["accuracy"] == pytest.approx(0.9)
    assert s["wet_surprises"] == pytest.approx(1 / 6)
    assert s["missed_days"] == 0
