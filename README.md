# shreyhush

Personal site of Shreyash Mundhe, and home of **Sukhega Kya?** ("Will it dry?"), a washing forecast for India.

Plain HTML, CSS and JavaScript. No framework, no build step, no tracking.

| Path | What it is |
|---|---|
| `index.html`, `research/`, `assets/` | The site |
| `sukhega/` | The live app. Fetches the forecast and runs the drying model in the browser |
| `pipeline/` | The study behind it: ingest, checks, simulation, SQL models, forecast test |

## Run the site

    python -m http.server 8000

## Rebuild the study

    pip install -r pipeline/requirements.txt
    cd pipeline
    python ingest.py   # about 10 minutes, limited by the free API; safe to stop and restart
    python build.py    # about 20 seconds; stops if a data check fails

Raw data and the DuckDB file go to `pipeline/data/`. Set `SUKHEGA_DATA` to put them elsewhere.

## Test

    python -m pytest pipeline/tests
    python pipeline/tests/browser_check.py screenshots/   # needs playwright and Microsoft Edge

## What it does not claim

The drying times come from a physics model that has not yet been checked against a weighed shirt.
"Actual" outcomes are that model run on recorded weather (ERA5), not observed laundry.

## Credits

Weather: [Open-Meteo](https://open-meteo.com/), CC BY 4.0, including ERA5 from the Copernicus Climate Change Service.
Typeface: Anek by Ek Type, SIL Open Font License (`assets/OFL.txt`).
