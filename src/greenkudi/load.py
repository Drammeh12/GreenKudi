"""Readers for the three public sources. Each returns one row per country (ISO3).

1. World Bank Enterprise Surveys, country indicators (Formal sector, custom query of
   27 Nov 2026): what formal firms report about finance, infrastructure and climate.
   Each country is its latest survey (years differ; the year is kept).
2. IMF Financial Access Survey (FAS): what the financial system supplies (branches,
   ATMs, borrowers, mobile money), per adult.
3. World Bank Global Findex 2025 report, Table B.1: what adults report (accounts,
   saving, borrowing, phones, internet). Read from the published report's annex.
"""
from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import pandas as pd

from .countries import CountryCodes

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"

# Enterprise Survey indicators we use, with short names.
WBES = {
    # finance (outcomes and conditions)
    "Percent of firms with a bank loan/line of credit": "firm_credit",
    "Percent of firms with a checking or savings account": "firm_account",
    "Percent of firms using banks to finance investments": "firm_bank_invest",
    "Percent of firms identifying access to finance as a major or very severe constraint": "finance_constraint",
    "Percent of firms that are fully or partially credit constrained": "credit_constrained",
    "Percent of firms not needing a loan": "no_loan_needed",
    "Average proportion of loans requiring collateral (%)": "collateral_required",
    # green signals (candidates for the honesty check)
    "Percent of firms adopting energy management measures to reduce emissions over last 3 years": "energy_mgmt",
    "Percent of firms monitoring own CO2 emissions over last 3 years": "co2_monitor",
    "[B-READY] Percent of firms owning or sharing a generator": "generator",
    # operating conditions (confounders: the grid, weather, the market)
    "[B-READY] Average number of electrical outages in a typical month": "outages_month",
    "Percent of firms experiencing electrical outages": "outage_share",
    "Percent of firms identifying electricity as a major or very severe constraint": "electricity_constraint",
    "Percent of firms experiencing damage of physical assets due to extreme weather": "weather_damage",
    "Percent of firms competing against unregistered or informal firms": "informal_competition",
    "Percent of firms formally registered when they started operations": "registered_at_start",
    "Bribery incidence (percent of firms experiencing at least one bribe payment request)": "bribery",
    # firm profile
    "Average number of permanent full-time equivalent workers": "firm_size",
    "Average age of the establishment (years)": "firm_age",
    "Percent of firms with women participation in ownership": "women_owned",
    "Average proportion of permanent full-time workers that are women (%)": "women_workers",
    "Percent of firms having their own web site": "website",
    "Percent of firms exporting directly at least 10% of sales": "exporter",
    "Percent of firms with at least 10% of foreign ownership": "foreign_owned",
    "Percent of firms buying fixed assets": "invests",
    "Average years of the top manager's experience working in the firm's sector": "manager_experience",
}


def _num(x) -> float:
    if pd.isna(x):
        return np.nan
    try:
        return float(str(x).strip().strip("()"))
    except ValueError:
        return np.nan  # "..." means not asked or too few answers


def load_fas_raw() -> pd.DataFrame:
    return pd.read_csv(RAW / "imf_fas.csv", low_memory=False)


def load_wbes(codes: CountryCodes) -> pd.DataFrame:
    """Enterprise Survey country table: one row per country, value columns only
    (standard errors and observation counts are skipped here; the number of firms
    asked about credit is kept as `n_firms`)."""
    d = pd.read_excel(RAW / "wbes_country_indicators_2026-11-27.xlsx", header=None)
    header = [str(c).replace("\n", " ").strip() for c in d.iloc[0]]
    cols = {}
    for j, h in enumerate(header[1:], start=1):
        m = re.match(r"(.*)\((\d{4})\)$", h)
        if m:
            cols[j] = (m.group(1).strip(), int(m.group(2)))
    out = {j: {"country": c, "survey_year": y} for j, (c, y) in cols.items()}
    current = None
    for i in range(1, len(d)):
        label = str(d.iat[i, 0]).strip()
        if label in WBES:
            current = WBES[label]
            for j in cols:
                out[j][current] = _num(d.iat[i, j])
        elif label == "Number of observations" and current == "firm_credit":
            for j in cols:
                out[j]["n_firms"] = _num(d.iat[i, j])
        elif label != "Standard error":
            current = None
    df = pd.DataFrame(out.values())
    df["iso3"] = df.country.map(codes.iso)
    missing = df[df.iso3.isna()].country.tolist()
    if missing:
        raise ValueError(f"No ISO code for: {missing}")
    return df


def latest(fas: pd.DataFrame, indicator: str, transform: str, sector: str | None, upto: int = 2025) -> pd.Series:
    """Latest available value (2015 to `upto`) per country for one FAS series, total of both sexes."""
    d = fas[(fas.INDICATOR == indicator) & (fas.TYPE_OF_TRANSFORMATION == transform) & (fas.SEX == "Total")]
    if sector:
        d = d[d.SECTOR == sector]
    years = [str(y) for y in range(2015, upto + 1)]
    d = d.assign(iso3=d.SERIES_CODE.str.split(".").str[0]).set_index("iso3")[years]
    d = d[~d.index.duplicated()]
    return d.apply(lambda r: r.dropna().iloc[-1] if r.notna().any() else np.nan, axis=1)


BANKS = "Deposit-taking corporations, except the central bank"


def load_fas_features(fas: pd.DataFrame) -> pd.DataFrame:
    """Supply side: how much finance the system offers per adult (latest year 2015 to 2025)."""
    f = pd.DataFrame({
        "bank_borrowers_per_1000": latest(fas, "Borrowers", "Per 1,000 adults", BANKS),
        "bank_depositors_per_1000": latest(fas, "Depositors", "Per 1,000 adults", BANKS),
        "branches_per_100k": latest(fas, "Branches excluding headquarters", "Per 100,000 adults", BANKS),
        "atms_per_100k": latest(fas, "Automated teller machines (ATMs)", "Per 100,000 adults", None),
        "mobile_money_per_1000": latest(fas, "Registered mobile money accounts", "Per 1,000 adults", None),
        "bank_loans_pct_gdp": latest(fas, "Outstanding loans", "Percent of GDP", BANKS),
    })
    f.index.name = "iso3"
    return f.reset_index()


def load_findex_b1(codes: CountryCodes) -> pd.DataFrame:
    """Global Findex 2025, Table B.1 (percent of adults 15+, survey of 2024), read from the
    text of the published report (pdftotext -layout). High-income economies report only
    account, phone and internet."""
    text = (RAW / "findex2025_report.txt").read_text().split("\n")
    start = next(i for i, l in enumerate(text) if "Table B.1" in l)
    end = next((i for i, l in enumerate(text) if i > start and "Table B.2" in l), start + 900)
    rows = []
    for line in text[start:end]:
        m = re.match(r"^\s*([A-Z][^\d]*?)\s{2,}([\d ]+)$", line.rstrip())
        if not m:
            continue
        name, nums = re.sub(r"\s+", " ", m.group(1)).strip(), m.group(2).split()
        if name.startswith(("Summary", "Table", "Economy", "Source", "Note")):
            continue
        if len(nums) == 6:
            rec = dict(zip(["adult_account", "adult_digital_pay", "adult_saved_formally",
                            "adult_borrowed_formally", "adult_phone", "adult_internet"], map(float, nums)))
        elif len(nums) == 3:
            name = name[:-1] if name.endswith("a") else name  # footnote "a" on high-income rows
            rec = dict(adult_account=float(nums[0]), adult_phone=float(nums[1]), adult_internet=float(nums[2]))
        else:
            continue
        rec["findex_name"] = name
        rows.append(rec)
    df = pd.DataFrame(rows)
    df["iso3"] = df.findex_name.map(codes.iso)
    return df.dropna(subset=["iso3"]).drop_duplicates("iso3")
