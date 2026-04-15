"""
Download a curated set of real public finance / business CSVs for training
the DeepColumnProfiler on realistic column distributions.

Sources are all public GitHub raw links from the `datasets` org and the
FiveThirtyEight data repo. URLs have been probed for availability before
being hard-coded here.

Usage:
    python -m python.data.fetch_business_data
"""
from __future__ import annotations

import argparse
import sys
import urllib.error
import urllib.request
from pathlib import Path


# (slug, url). Slug is just a filename — not a label.
BUSINESS_CSVS = [
    ("sp500_constituents", "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/master/data/constituents.csv"),
    ("vix_daily",          "https://raw.githubusercontent.com/datasets/finance-vix/main/data/vix-daily.csv"),
    ("gold_monthly",       "https://raw.githubusercontent.com/datasets/gold-prices/master/data/monthly.csv"),
    ("oil_brent_daily",    "https://raw.githubusercontent.com/datasets/oil-prices/master/data/brent-daily.csv"),
    ("exchange_rates",     "https://raw.githubusercontent.com/datasets/exchange-rates/main/data/daily.csv"),
    ("bond_yields_us_10y", "https://raw.githubusercontent.com/datasets/bond-yields-us-10y/master/data/monthly.csv"),
    ("inflation_consumer", "https://raw.githubusercontent.com/datasets/inflation/master/data/inflation-consumer.csv"),
    ("gdp",                "https://raw.githubusercontent.com/datasets/gdp/master/data/gdp.csv"),
    ("nasdaq_listings",    "https://raw.githubusercontent.com/datasets/nasdaq-listings/master/data/nasdaq-listed-symbols.csv"),
    ("nyse_listings",      "https://raw.githubusercontent.com/datasets/nyse-other-listings/master/data/nyse-listed.csv"),
    ("natural_gas_daily",  "https://raw.githubusercontent.com/datasets/natural-gas/master/data/daily.csv"),
    ("population",         "https://raw.githubusercontent.com/datasets/population/master/data/population.csv"),
    ("airport_codes",      "https://raw.githubusercontent.com/datasets/airport-codes/master/data/airport-codes.csv"),
    ("country_codes",      "https://raw.githubusercontent.com/datasets/country-codes/master/data/country-codes.csv"),
    ("covid_countries",    "https://raw.githubusercontent.com/datasets/covid-19/main/data/countries-aggregated.csv"),
    ("co2_ppm",            "https://raw.githubusercontent.com/datasets/co2-ppm/master/data/co2-mm-mlo.csv"),
    ("college_recent_grads","https://raw.githubusercontent.com/fivethirtyeight/data/master/college-majors/recent-grads.csv"),
    ("airline_safety",     "https://raw.githubusercontent.com/fivethirtyeight/data/master/airline-safety/airline-safety.csv"),
    ("fandango_scores",    "https://raw.githubusercontent.com/fivethirtyeight/data/master/fandango/fandango_score_comparison.csv"),
]


def download(url: str, out_path: Path, timeout: float = 30.0) -> bool:
    if out_path.exists() and out_path.stat().st_size > 0:
        return True
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "datawiz-fetch/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = resp.read()
        out_path.write_bytes(data)
        return True
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as e:
        print(f"  ! failed: {e}", file=sys.stderr)
        return False


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", type=Path,
                    default=Path(__file__).resolve().parent / "raw" / "business")
    args = ap.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    ok = 0
    for slug, url in BUSINESS_CSVS:
        out = args.out_dir / f"{slug}.csv"
        status = "cached" if out.exists() else "downloading"
        print(f"[{status}] {slug} <- {url}")
        if download(url, out):
            ok += 1
    print(f"\n{ok}/{len(BUSINESS_CSVS)} datasets available in {args.out_dir}")


if __name__ == "__main__":
    main()
