"""Everything a reader might want to argue with lives here."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT.parent
# Raw pulls and the warehouse stay outside the repo. Override with SUKHEGA_DATA.
DATA = Path(os.environ.get("SUKHEGA_DATA", ROOT / "data"))
RAW = DATA / "raw"
DB = DATA / "sukhega.duckdb"

YEARS = range(2021, 2026)
TRAIN_YEAR = 2024     # forecasts used to fit the correction
BACKTEST_YEAR = 2025  # forecasts used only to score it
TZ = "Asia/Kolkata"
VARS = ["temperature_2m", "relative_humidity_2m", "wind_speed_10m",
        "shortwave_radiation", "precipitation"]

# name: (latitude, longitude, region)
CITIES = {
    "Mumbai": (19.08, 72.88, "Konkan"), "Pune": (18.52, 73.86, "Deccan"),
    "Nashik": (20.00, 73.79, "Deccan"), "Nagpur": (21.15, 79.09, "Vidarbha"),
    "Ratnagiri": (16.99, 73.31, "Konkan"), "Mahabaleshwar": (17.92, 73.66, "Ghats"),
    "Panaji": (15.49, 73.83, "Konkan"), "Mangaluru": (12.91, 74.86, "Malabar"),
    "Kochi": (9.93, 76.27, "Malabar"), "Thiruvananthapuram": (8.52, 76.94, "Malabar"),
    "Bengaluru": (12.97, 77.59, "Deccan"), "Hyderabad": (17.39, 78.49, "Deccan"),
    "Chennai": (13.08, 80.27, "Coromandel"), "Visakhapatnam": (17.69, 83.22, "Coromandel"),
    "Bhubaneswar": (20.30, 85.82, "East"), "Kolkata": (22.57, 88.36, "East"),
    "Guwahati": (26.14, 91.74, "North-east"), "Cherrapunji": (25.28, 91.72, "North-east"),
    "Patna": (25.59, 85.14, "Gangetic"), "Lucknow": (26.85, 80.95, "Gangetic"),
    "Delhi": (28.61, 77.21, "North"), "Jaipur": (26.91, 75.79, "North"),
    "Ahmedabad": (23.02, 72.57, "West"), "Srinagar": (34.08, 74.80, "Himalaya"),
}

API_WEIGHT_PER_MIN = 480  # Open-Meteo's free tier allows 600
