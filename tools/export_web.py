"""Writes web/data/greenkudi.json: everything the website shows, straight from the models.

    python3 tools/export_web.py
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from greenkudi import models  # noqa: E402

COLS = ["iso3", "country", "survey_year", "n_firms", "ssa", "finance_score", "green_score", "segment", "opportunity",
        "firm_credit", "expected_credit", "credit_gap", "firm_account", "firm_bank_invest", "finance_constraint",
        "collateral_required", "energy_mgmt", "co2_monitor", "generator", "outages_month", "electricity_constraint",
        "weather_damage", "informal_competition", "women_owned", "branches_per_100k", "atms_per_100k",
        "mobile_money_per_1000", "adult_account", "adult_saved_formally", "adult_borrowed_formally",
        "adult_phone", "adult_internet"]


def clean(v):
    if isinstance(v, float) and math.isnan(v):
        return None
    if isinstance(v, float):
        return round(v, 2)
    if hasattr(v, "item"):
        return clean(v.item())
    return v


def main() -> None:
    r = models.run(ROOT / "data" / "processed")
    seg, fm, hc, link = r["segments"], r["finance"], r["honesty"], r["link"]
    countries = [{k: clean(row[k]) for k in COLS} for _, row in seg.iterrows()]
    out = {
        "generated": "2026-11-28",
        "n_countries": len(countries),
        "survey_years": r["results"]["survey_years"],
        "countries": countries,
        "honesty": [{k: clean(v) for k, v in row.items()} for row in hc.to_dict(orient="records")],
        "drivers": [{k: clean(v) for k, v in row.items()} for row in fm.drivers.head(10).to_dict(orient="records")],
        "model": {"r2": round(fm.r2_mean, 2), "r2_sd": round(fm.r2_sd, 2), "mae": round(fm.mae, 1),
                  "mae_baseline": round(fm.mae_baseline, 1), "n": fm.n},
        "link": {k: (round(v, 2) if isinstance(v, float) and abs(v) > 1e-3 else v) for k, v in link.items()},
        # Nigeria's adults (15+), 2024: World Bank population data (SP.POP.1564.TO + SP.POP.65UP.TO).
        "nigeria_adults": 130155065 + 7093611,
        # Published in the Global Findex 2025 report (World Bank), about adults in Nigeria without an account.
        "nigeria_barriers": [
            {"reason": "The bank is too far", "share": 47},
            {"reason": "Do not trust financial institutions", "share": 25},
            {"reason": "Financial services cost too much", "share": 22},
        ],
    }
    dest = ROOT / "web" / "data" / "greenkudi.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, separators=(",", ":")))
    print(f"Wrote {dest} ({dest.stat().st_size // 1024} KB, {len(countries)} countries)")


if __name__ == "__main__":
    main()
