"""
Download daily modeled weather (Open-Meteo / ERA5) for every crag in data/crags.json
and save one CSV per crag in data/weather/<id>.csv.

Run from the project root (it skips crags that already have a CSV,
so you can rerun it after an error):
    pip install requests
    python scripts/fetch_weather.py

Output columns: date,tmax,tmin,precip   (°F and inches)
"""
import csv
import json
import time
from datetime import date, timedelta
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
CRAGS_FILE = ROOT / "data" / "crags.json"
OUT_DIR = ROOT / "data" / "weather"
API = "https://archive-api.open-meteo.com/v1/archive"

START = "1950-01-01"
# The archive lags a few days behind today, so stop a week ago.
END = (date.today() - timedelta(days=7)).isoformat()


WAIT_BETWEEN_CRAGS = 65   # seconds. Long date ranges count as many API calls,
                          # so give the per-minute limit time to reset.
MAX_RETRIES = 6


def fetch(crag):
    params = {
        "latitude": crag["lat"],
        "longitude": crag["lon"],
        "start_date": START,
        "end_date": END,
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
        "temperature_unit": "fahrenheit",
        "precipitation_unit": "inch",
        "timezone": "auto",
    }
    for attempt in range(1, MAX_RETRIES + 1):
        r = requests.get(API, params=params, timeout=120)
        if r.status_code == 429:                       # rate limited: wait and retry
            retry_after = r.headers.get("Retry-After", "")
            wait = int(retry_after) if retry_after.isdigit() else 60 * attempt
            print(f"\n  Rate limited. Waiting {wait} s (try {attempt} of {MAX_RETRIES}) ...", end=" ", flush=True)
            time.sleep(wait)
            continue
        r.raise_for_status()
        return r.json()
    raise RuntimeError(f"Still rate limited after {MAX_RETRIES} tries. Wait an hour and run the script again.")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    crags = json.loads(CRAGS_FILE.read_text())

    for n, crag in enumerate(crags):
        out = OUT_DIR / f"{crag['id']}.csv"
        if out.exists() and out.stat().st_size > 0:   # already downloaded: skip it
            print(f"Skipping {crag['name']} (already have {out.name})")
            continue
        if n > 0:
            print(f"Waiting {WAIT_BETWEEN_CRAGS} s so the API limit can reset ...")
            time.sleep(WAIT_BETWEEN_CRAGS)

        print(f"Fetching {crag['name']} ...", end=" ", flush=True)
        data = fetch(crag)
        d = data["daily"]
        with out.open("w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["date", "tmax", "tmin", "precip"])
            for row in zip(d["time"], d["temperature_2m_max"],
                           d["temperature_2m_min"], d["precipitation_sum"]):
                if None in row:          # skip the occasional missing day
                    continue
                w.writerow([row[0], round(row[1], 1), round(row[2], 1), round(row[3], 3)])

        # Record what grid cell the API actually used, for your methods section.
        print(f"{len(d['time'])} days, grid cell elevation {data.get('elevation')} m -> {out.name}")


if __name__ == "__main__":
    main()