-- One typed row per source, city and hour. Raw JSON arrays are unnested here and nowhere else.
CREATE OR REPLACE TABLE stg_weather AS
WITH files AS (
  SELECT _meta.source AS source, _meta.city AS city, _meta.year AS year, hourly
  FROM read_json('{raw}/*/*.json', maximum_object_size = 50000000,
    columns = {_meta: 'STRUCT(source VARCHAR, city VARCHAR, "year" INT, fetched_at VARCHAR)',
               hourly: 'STRUCT("time" VARCHAR[], temperature_2m DOUBLE[], relative_humidity_2m DOUBLE[],
                        wind_speed_10m DOUBLE[], shortwave_radiation DOUBLE[], precipitation DOUBLE[])'})
)
SELECT source, city, CAST(ts AS TIMESTAMP) AS ts, t, rh, wind, sun, rain
FROM (
  SELECT source, city,
    unnest(hourly."time") AS ts, unnest(hourly.temperature_2m) AS t,
    unnest(hourly.relative_humidity_2m) AS rh, unnest(hourly.wind_speed_10m) AS wind,
    unnest(hourly.shortwave_radiation) AS sun, unnest(hourly.precipitation) AS rain
  FROM files
);

-- The forecast archive opens mid-January 2024; before that the API returns empty hours.
-- Trim only that leading blank. A gap anywhere later must still break the contract.
DELETE FROM stg_weather USING (
  SELECT source AS s, city AS c, min(ts) AS first_ts FROM stg_weather WHERE t IS NOT NULL GROUP BY ALL
) opened
WHERE source = opened.s AND city = opened.c AND ts < opened.first_ts;
