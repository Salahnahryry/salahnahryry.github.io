-- A "good" load is hung at 08:00 and dry by 19:00 the same day, before the evening damp.
CREATE OR REPLACE TABLE mart_mornings AS
SELECT source, city, setup, CAST(hang_ts AS DATE) AS day, month(hang_ts) AS month,
       dry_h, coalesce(dry_h <= 11, FALSE) AS dry_by_evening
FROM fct_loads WHERE hour(hang_ts) = 8;

CREATE OR REPLACE TABLE mart_city_month AS
SELECT city, setup, month, count(*) AS days, avg(dry_by_evening::INT) AS p_dry,
       median(coalesce(dry_h, 48)) AS median_h
FROM mart_mornings WHERE source = 'actual' GROUP BY ALL;

CREATE OR REPLACE TABLE mart_hang_hour AS
SELECT city, setup, month(hang_ts) AS month, hour(hang_ts) AS hang_hour,
       median(coalesce(dry_h, 48)) AS median_h, avg((coalesce(dry_h, 48) <= 12)::INT) AS p_12h
FROM fct_loads WHERE source = 'actual' GROUP BY ALL;

-- Gaps and islands: the longest run of mornings on which a wash would not have dried.
CREATE OR REPLACE TABLE mart_wet_streaks AS
WITH bad AS (
  SELECT city, setup, day,
         day - CAST(row_number() OVER (PARTITION BY city, setup ORDER BY day) AS INT) AS island
  FROM mart_mornings WHERE source = 'actual' AND NOT dry_by_evening
), runs AS (
  SELECT city, setup, min(day) AS start_day, max(day) AS end_day, count(*) AS days
  FROM bad GROUP BY city, setup, island
)
SELECT * FROM runs QUALIFY row_number() OVER (PARTITION BY city, setup ORDER BY days DESC, start_day) = 1;

-- What you would have been told the day before, beside what then happened.
CREATE OR REPLACE TABLE mart_backtest AS
WITH rain AS (
  SELECT source, city, CAST(ts AS DATE) AS day, sum(rain) AS rain_mm, avg(rh) AS rh, avg(sun) AS sun
  FROM stg_weather WHERE hour(ts) BETWEEN 8 AND 18 GROUP BY ALL
), climate AS (  -- built only from years before any forecast is used
  SELECT city, setup, month, avg(dry_by_evening::INT) AS p
  FROM mart_mornings WHERE source = 'actual' AND year(day) < {train_year} GROUP BY ALL
)
SELECT a.city, a.setup, a.day, a.month, a.dry_by_evening AS actual,
       f.dry_by_evening AS model_says,
       r.rain_mm < 1.0 AS rain_rule_says,
       climate.p >= 0.5 AS climate_says,
       y.dry_by_evening AS yesterday_says,
       year(a.day) AS year, coalesce(f.dry_h, 48) AS fc_dry_h, r.rh AS fc_rh, r.sun AS fc_sun, climate.p AS climate_p
FROM mart_mornings a
JOIN mart_mornings f ON f.source = 'forecast' AND (f.city, f.setup, f.day) = (a.city, a.setup, a.day)
JOIN rain r ON r.source = 'forecast' AND (r.city, r.day) = (a.city, a.day)
JOIN mart_mornings y ON y.source = 'actual' AND (y.city, y.setup, y.day) = (a.city, a.setup, a.day - 1)
JOIN climate ON (climate.city, climate.setup, climate.month) = (a.city, a.setup, a.month)
WHERE a.source = 'actual' AND year(a.day) IN ({train_year}, {test_year});
