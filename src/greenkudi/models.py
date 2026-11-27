"""GreenKudi's models, at country level, on the latest Enterprise Survey wave (2021 to 2026).

1. Honesty check: which "green" signs measure real choices, and which only measure the
   conditions a firm lives in (a failing grid, extreme weather)?
2. Green Score: how widely firms adopt the green practices that passed the check.
3. Finance Score: how widely formal firms get bank credit, and a model of what drives it.
   The model's expected access, compared with actual access, shows where firms are
   under-served for their conditions.
4. Segments: green and excluded, green and served, and so on.

Small data (about 160 countries), so everything is cross-validated and reported with its
spread, and each number is labelled with where it came from.
"""
from __future__ import annotations

import json
from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression, RidgeCV
from sklearn.model_selection import KFold, RepeatedKFold, cross_val_predict, cross_validate
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .countries import CountryCodes, SSA
from .load import load_fas_features, load_fas_raw, load_findex_b1, load_wbes

SEED = 12

LABELS = {
    "outages_month": "Power outages per month", "outage_share": "Firms hit by power outages",
    "electricity_constraint": "Electricity is a major obstacle", "weather_damage": "Damage from extreme weather",
    "informal_competition": "Competing with informal firms", "registered_at_start": "Registered from the start",
    "bribery": "Bribe requests", "firm_size": "Firm size (workers)", "firm_age": "Firm age",
    "women_owned": "Women among owners", "women_workers": "Women in the workforce", "website": "Has a website",
    "exporter": "Exports", "foreign_owned": "Foreign owned", "invests": "Buys equipment or buildings",
    "manager_experience": "Manager's experience", "collateral_required": "Loans that need collateral",
    "branches_per_100k": "Bank branches per adult", "atms_per_100k": "ATMs per adult",
    "mobile_money_per_1000": "Mobile money accounts per adult", "adult_phone": "Adults who own a phone",
    "adult_internet": "Adults who use the internet", "energy_mgmt": "Energy-saving measures",
    "co2_monitor": "Monitors its CO2", "generator": "Owns a generator",
}

CONDITIONS = ["outages_month", "outage_share", "electricity_constraint", "weather_damage"]
GREEN_CANDIDATES = ["energy_mgmt", "co2_monitor", "generator"]
# Drivers of firm credit. Other finance outcomes (bank-financed investment, credit
# constraints, borrowers per adult, loans to GDP) are left out: they are the same thing
# measured differently, and would make the model look good for no reason.
FINANCE_DRIVERS = [
    "collateral_required", "informal_competition", "registered_at_start", "bribery", "firm_size",
    "firm_age", "women_owned", "women_workers", "website", "exporter", "foreign_owned", "invests",
    "manager_experience", "outages_month", "electricity_constraint", "branches_per_100k",
    "atms_per_100k", "mobile_money_per_1000", "adult_phone", "adult_internet",
]


def build_table() -> pd.DataFrame:
    fas = load_fas_raw()
    codes = CountryCodes(fas)
    t = load_wbes(codes).merge(load_fas_features(fas), on="iso3", how="left")
    t = t.merge(load_findex_b1(codes).drop(columns="findex_name"), on="iso3", how="left")
    t["ssa"] = t.iso3.isin(SSA)
    return t[t.survey_year >= 2021].reset_index(drop=True)


def _cv(n: int):
    return RepeatedKFold(n_splits=5, n_repeats=5, random_state=SEED)


def honesty_check(t: pd.DataFrame) -> pd.DataFrame:
    """Test 1: how much of each sign is explained by conditions alone (cross-validated R^2).
    Test 2: after removing conditions, does the sign still agree with the other signs?
    A real green practice is mostly a choice (low R^2) and agrees with other green
    practices (positive partial correlation)."""
    d = t.dropna(subset=GREEN_CANDIDATES)
    X = d[CONDITIONS]
    lin = make_pipeline(SimpleImputer(strategy="median"), StandardScaler(), LinearRegression())
    resid, rows = {}, []
    for s in GREEN_CANDIDATES:
        y = d[s].values
        r2 = cross_validate(lin, X, y, cv=_cv(len(d)), scoring="r2")["test_score"]
        pred = cross_val_predict(lin, X, y, cv=KFold(5, shuffle=True, random_state=SEED))
        resid[s] = y - pred
        rho_raw = spearmanr(d[s], d["outages_month"]).statistic
        rows.append({"sign": s, "label": LABELS[s], "r2_conditions": float(np.mean(r2)),
                     "r2_sd": float(np.std(r2)), "rho_outages": float(rho_raw)})
    out = pd.DataFrame(rows)
    for r in out.itertuples():
        others = [o for o in GREEN_CANDIDATES if o != r.sign and o != "generator"]
        rho = [spearmanr(resid[r.sign], resid[o]).statistic for o in others]
        out.loc[r.Index, "agrees_with_others"] = float(np.mean(rho)) if rho else np.nan
    out["kept"] = (out.r2_conditions < 0.25) & (out.agrees_with_others > 0.1)
    out["why"] = np.where(
        out.kept,
        "Mostly a choice firms make, and it agrees with other green practices once conditions are removed.",
        np.where(out.r2_conditions >= 0.25,
                 "Largely explained by the conditions firms face (power outages), so it measures the grid, not care.",
                 "Does not agree with the other green practices once conditions are removed."))
    out["n"] = len(d)
    return out


def pct_rank(s: pd.Series) -> pd.Series:
    return (s.rank(pct=True) * 100).round(0)


@dataclass
class FinanceModel:
    r2_mean: float
    r2_sd: float
    mae: float
    mae_baseline: float
    n: int
    drivers: pd.DataFrame
    expected: pd.Series


def finance_model(t: pd.DataFrame) -> FinanceModel:
    d = t.dropna(subset=["firm_credit"]).reset_index(drop=True)
    X, y = d[FINANCE_DRIVERS], d["firm_credit"].values
    gbm = HistGradientBoostingRegressor(max_depth=3, learning_rate=0.05, max_iter=300,
                                        min_samples_leaf=8, l2_regularization=1.0, random_state=SEED)
    cv = cross_validate(gbm, X, y, cv=_cv(len(d)), scoring=["r2", "neg_mean_absolute_error"])
    base = cross_validate(DummyRegressor(), X, y, cv=_cv(len(d)), scoring="neg_mean_absolute_error")
    expected = cross_val_predict(gbm, X, y, cv=KFold(5, shuffle=True, random_state=SEED))

    # Which drivers matter: permutation importance on held-out folds.
    imps = []
    for k, (tr, te) in enumerate(KFold(5, shuffle=True, random_state=SEED).split(X)):
        m = gbm.fit(X.iloc[tr], y[tr])
        p = permutation_importance(m, X.iloc[te], y[te], n_repeats=20, random_state=SEED + k,
                                   scoring="neg_mean_absolute_error")
        imps.append(p.importances_mean)
    imp = pd.DataFrame(imps, columns=FINANCE_DRIVERS)
    # Direction of each driver: sign of a ridge regression on standardised data.
    ridge = make_pipeline(SimpleImputer(strategy="median"), StandardScaler(), RidgeCV(alphas=np.logspace(-2, 3, 30)))
    ridge.fit(X, y)
    coef = ridge[-1].coef_
    drivers = pd.DataFrame({
        "driver": FINANCE_DRIVERS, "label": [LABELS[f] for f in FINANCE_DRIVERS],
        "importance": imp.mean().values, "importance_sd": imp.std().values,
        "direction": np.where(coef > 0, "more access", "less access"),
    }).sort_values("importance", ascending=False).reset_index(drop=True)
    return FinanceModel(float(np.mean(cv["test_r2"])), float(np.std(cv["test_r2"])),
                        float(-np.mean(cv["test_neg_mean_absolute_error"])),
                        float(-np.mean(base["test_score"])), len(d), drivers,
                        pd.Series(expected, index=d.iso3))


def green_finance_link(t: pd.DataFrame) -> dict:
    """Do countries where more firms get credit also have more firms saving energy,
    once power conditions are taken into account?"""
    d = t.dropna(subset=["firm_credit", "energy_mgmt"])
    raw = spearmanr(d.firm_credit, d.energy_mgmt)
    lin = make_pipeline(SimpleImputer(strategy="median"), LinearRegression())
    rx = d.firm_credit - lin.fit(d[CONDITIONS], d.firm_credit).predict(d[CONDITIONS])
    ry = d.energy_mgmt - lin.fit(d[CONDITIONS], d.energy_mgmt).predict(d[CONDITIONS])
    part = spearmanr(rx, ry)
    return {"n": len(d), "rho": float(raw.statistic), "p": float(raw.pvalue),
            "rho_partial": float(part.statistic), "p_partial": float(part.pvalue)}


def segments(t: pd.DataFrame, kept: list[str], fm: FinanceModel) -> pd.DataFrame:
    d = t.copy()
    d["finance_score"] = pct_rank(d.firm_credit)
    d["green_score"] = pd.concat([pct_rank(d[s]) for s in kept], axis=1).mean(axis=1, skipna=False).round(0)
    d["expected_credit"] = d.iso3.map(fm.expected).round(1)
    d["credit_gap"] = (d.expected_credit - d.firm_credit).round(1)  # > 0: fewer firms served than conditions predict
    hi_g, hi_f = d.green_score >= 50, d.finance_score >= 50
    d["segment"] = np.select(
        [hi_g & ~hi_f, hi_g & hi_f, ~hi_g & hi_f, ~hi_g & ~hi_f],
        ["Green but excluded", "Green and served", "Served, not yet green", "Needs inclusion first"], default="No green data")
    d.loc[d.green_score.isna(), "segment"] = "No green data"
    # Opportunity: green and under-served. Higher is a stronger case for green lending.
    d["opportunity"] = ((d.green_score + (100 - d.finance_score)) / 2).round(0)
    return d


def run(out_dir) -> dict:
    t = build_table()
    hc = honesty_check(t)
    kept = hc[hc.kept].sign.tolist()
    fm = finance_model(t)
    link = green_finance_link(t)
    seg = segments(t, kept, fm)
    results = {
        "n_countries": int(len(t)), "survey_years": [int(t.survey_year.min()), int(t.survey_year.max())],
        "honesty_check": hc.to_dict(orient="records"), "green_signs_kept": kept,
        "finance_model": {"r2": fm.r2_mean, "r2_sd": fm.r2_sd, "mae": fm.mae, "mae_baseline": fm.mae_baseline, "n": fm.n},
        "drivers": fm.drivers.head(10).to_dict(orient="records"),
        "green_finance_link": link,
    }
    seg.to_csv(out_dir / "country_scores.csv", index=False)
    (out_dir / "results.json").write_text(json.dumps(results, indent=1))
    return {"table": t, "honesty": hc, "finance": fm, "link": link, "segments": seg, "results": results}
