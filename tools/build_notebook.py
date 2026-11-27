"""Builds notebooks/greenkudi_analysis.ipynb: runs every code cell here, in order, and saves
the notebook with its real outputs (text, tables and charts), so judges can read it on
GitHub without running anything, and anyone can re-run it in Jupyter.

    python3 tools/build_notebook.py
"""
from __future__ import annotations

import base64
import contextlib
import io
import json
import sys
import traceback
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
FIG = ROOT / "docs" / "figures"
FIG.mkdir(parents=True, exist_ok=True)

CELLS: list[tuple[str, str]] = []


def md(text: str) -> None:
    CELLS.append(("markdown", text.strip("\n")))


def code(text: str) -> None:
    CELLS.append(("code", text.strip("\n")))


md("""
# GreenKudi: finding the green businesses that lenders leave behind

**Hackathon track:** Finance (SDG 12, Responsible Consumption and Production)

**The question:** *How can financial technology providers expand access to financial services and support business growth while encouraging responsible consumption, resource-efficient production, and environmentally sustainable investment?*

**Our answer:** lenders only ask "can this business repay?". GreenKudi adds "does this business use resources well?". We score every country (and, with individual data, every group of people) on two things:

* **Finance Score**: how widely firms get formal credit.
* **Green Score**: how widely firms adopt resource-saving practices, using only the signs that pass an **honesty check**.

Then we point lenders to the **green but excluded**: careful businesses that banks are not reaching.

All data is public: World Bank Enterprise Surveys, IMF Financial Access Survey, World Bank Global Findex 2025.
""")

code("""
import sys, json
from pathlib import Path
ROOT = Path.cwd().parent if Path.cwd().name == "notebooks" else Path.cwd()
sys.path.insert(0, str(ROOT / "src"))

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from greenkudi import models
from greenkudi.countries import FOCUS

pd.set_option("display.width", 160); pd.set_option("display.max_columns", 30)
GREEN, GOLD, INK, GREY, RED = "#1a7f5a", "#d4a017", "#1b2430", "#b8c0ca", "#c2410c"
plt.rcParams.update({"figure.dpi": 110, "axes.spines.top": False, "axes.spines.right": False,
                     "axes.titleweight": "bold", "axes.titlesize": 12, "font.size": 10})
""")

md("""
## 1. Data collection and preparation

| Source | What it measures | Level | Coverage |
|---|---|---|---|
| World Bank **Enterprise Surveys**, Formal sector country indicators (custom query, 27 Nov 2026) | What firms report: credit, collateral, power outages, generators, **energy-saving measures**, **CO2 monitoring** | Country (latest survey) | 181 economies |
| IMF **Financial Access Survey** | What the financial system supplies: branches, ATMs, mobile money, borrowers, per adult | Country-year | 195 economies, 2004 to 2025 |
| World Bank **Global Findex 2025** report, Table B.1 | What adults report: accounts, saving, borrowing, phones, internet (survey of 2024) | Country | 141 economies |

**Cleaning steps** (code in `src/greenkudi/load.py`):
1. The Enterprise Survey table has three rows per indicator (value, standard error, number of firms). We keep the value and the number of firms; `...` (not asked) becomes missing.
2. Country names differ between sources ("Congo, Dem. Rep." vs "Congo, Democratic Republic of the"), so every source is joined on **ISO3 codes**.
3. For each IMF series we take the **latest year from 2015 to 2025**, per adult, so countries are comparable.
4. We keep the **latest survey wave (2021 to 2026)**, which asked the climate questions, so every country is compared on the same questions.
""")

code("""
t = models.build_table()
print(f"{len(t)} economies, surveys {t.survey_year.min()} to {t.survey_year.max()}, {t.ssa.sum()} in Sub-Saharan Africa")
show = ["country", "survey_year", "n_firms", "firm_credit", "firm_account", "energy_mgmt", "co2_monitor",
        "generator", "outages_month", "branches_per_100k", "adult_borrowed_formally"]
t[t.iso3.isin(FOCUS)][show].set_index("country")
""")

code("""
miss = t[["firm_credit", "energy_mgmt", "co2_monitor", "generator", "outages_month", "branches_per_100k",
          "mobile_money_per_1000", "adult_phone", "adult_borrowed_formally"]].notna().mean().mul(100).round(0)
print("Share of economies with data (%):"); miss
""")

md("""
## 2. What the data shows (exploration)

Nigeria against its neighbours. Nearly every Nigerian firm has a bank account, but few get bank credit, while many already save energy.
""")

code("""
peers = t[t.iso3.isin(["NGA", "KEN", "GHA", "ZMB"])].set_index("country").loc[["Nigeria", "Kenya", "Ghana", "Zambia"]]
cols = {"firm_account": "Have a bank account", "firm_credit": "Have a bank loan or credit line",
        "energy_mgmt": "Adopted energy-saving measures", "co2_monitor": "Monitor their CO2"}
ax = peers[list(cols)].rename(columns=cols).T.plot.barh(figsize=(8.5, 4.4), color=[GOLD, GREEN, "#5b8db8", GREY], width=0.8)
ax.set_xlabel("% of formal firms (World Bank Enterprise Surveys, latest)")
ax.set_title("Nigerian firms bank, rarely borrow, and many already save energy", loc="left", fontsize=11)
ax.invert_yaxis(); ax.legend(frameon=False, loc="lower right")
plt.tight_layout(); plt.savefig(ROOT / "docs/figures/01_peers.png", dpi=160); plt.show()
""")

code("""
fig, ax = plt.subplots(figsize=(7.5, 5))
o = t[~t.ssa]; a = t[t.ssa]
ax.scatter(o.firm_credit, o.energy_mgmt, s=18, color=GREY, label="Rest of the world")
ax.scatter(a.firm_credit, a.energy_mgmt, s=26, color=GREEN, label="Sub-Saharan Africa")
n = t[t.iso3 == "NGA"].iloc[0]
ax.scatter([n.firm_credit], [n.energy_mgmt], s=110, color=GOLD, edgecolor=INK, zorder=5, label="Nigeria")
ax.set_xlabel("Firms with a bank loan or credit line (%)"); ax.set_ylabel("Firms adopting energy-saving measures (%)")
ax.set_title("Credit and energy saving across 162 economies"); ax.legend(frameon=False)
plt.tight_layout(); plt.savefig(ROOT / "docs/figures/02_credit_vs_energy.png", dpi=160); plt.show()
""")

md("""
## 3. The honesty check: does "green" really mean green?

A survey answer like *"we own a generator"* or *"we use solar"* can look like a green choice, but it may only reflect the conditions a firm lives in. Where the grid fails, almost every firm owns a generator: careful and careless alike.

So before any sign enters the Green Score, it must pass two tests:

1. **Conditions test.** How much of the sign can be predicted from conditions alone (power outages per month, share of firms hit by outages, electricity as an obstacle, damage from extreme weather)? We use a cross-validated R²; above 0.25 means the sign mostly measures the conditions, so it is **removed**.
2. **Agreement test.** After removing the effect of conditions, does the sign still agree with the other green practices? A real green practice should (Spearman correlation of the residuals above 0.1).
""")

code("""
hc = models.honesty_check(t)
hc[["label", "r2_conditions", "r2_sd", "rho_outages", "agrees_with_others", "kept", "why"]].round(2)
""")

code("""
fig, axs = plt.subplots(1, 2, figsize=(10, 4), sharex=True)
for ax, col, title, c in [(axs[0], "generator", "Owns a generator: follows the grid (removed)", RED),
                          (axs[1], "energy_mgmt", "Energy-saving measures: a choice (kept)", GREEN)]:
    ax.scatter(t.outages_month.clip(upper=25), t[col], s=16, color=c, alpha=.75)
    ax.set_title(title); ax.set_xlabel("Power outages per month (capped at 25)"); ax.set_ylabel("% of firms")
plt.tight_layout(); plt.savefig(ROOT / "docs/figures/03_honesty_check.png", dpi=160); plt.show()
""")

md("""
**Result:** owning a generator is about half explained by power outages alone, so it measures Nigeria's grid (NEPA), not a firm's care. It is removed. Energy-saving measures and CO2 monitoring are almost unrelated to outages and agree with each other, so they are kept. The **Green Score** is the average percentile of the kept signs.
""")

md("""
## 4. The Finance Score model: what drives firms' access to credit?

* **Target:** % of formal firms with a bank loan or line of credit (Enterprise Surveys).
* **Features:** 20 conditions and firm characteristics (collateral demands, informality, bribery, firm size and age, women's ownership, digital presence, exports, investment, power outages, bank branches and ATMs per adult, mobile money, phone and internet use).
* **Left out on purpose:** other finance outcomes (bank-financed investment, credit constraints, borrowers per adult, loans to GDP). They are the same thing measured differently and would inflate the score.
* **Model:** gradient-boosted trees (`HistGradientBoostingRegressor`, shallow trees, regularised, handles missing values), evaluated with **5-fold cross-validation repeated 5 times**, against a baseline that always predicts the average.
""")

code("""
fm = models.finance_model(t)
print(f"Held-out R^2: {fm.r2_mean:.2f} (sd {fm.r2_sd:.2f}) on {fm.n} economies")
print(f"Mean absolute error: {fm.mae:.1f} points, against {fm.mae_baseline:.1f} for the baseline "
      f"({(1 - fm.mae / fm.mae_baseline) * 100:.0f}% better)")
fm.drivers.head(10)[["label", "importance", "importance_sd", "direction"]].round(2)
""")

code("""
top = fm.drivers.head(8).iloc[::-1]
fig, ax = plt.subplots(figsize=(7.5, 4))
ax.barh(top.label, top.importance, xerr=top.importance_sd, color=[GREEN if d == "more access" else RED for d in top.direction], ecolor=GREY)
ax.set_xlabel("Importance (points of error added when the driver is shuffled)")
ax.set_title("What goes with firms getting credit")
plt.tight_layout(); plt.savefig(ROOT / "docs/figures/04_drivers.png", dpi=160); plt.show()
""")

md("""
**Reading it carefully:** the drivers are associations across countries, not proof of cause, and the error bars are wide because there are only about 160 economies. The pattern is still useful to a lender: firms that **invest**, are **online**, have **experienced managers** and employ **women** are where credit already flows, so these are signals worth collecting in the field form.
""")

md("""
## 5. Does finance go with green?
""")

code("""
link = models.green_finance_link(t)
print(f"Across {link['n']} economies, Spearman correlation between firm credit and energy-saving: "
      f"{link['rho']:.2f} (p = {link['p']:.1e})")
print(f"After removing power and weather conditions from both: {link['rho_partial']:.2f} (p = {link['p_partial']:.1e})")
""")

md("""
Where more firms get credit, more firms save energy, and this holds after accounting for power conditions. It is a correlation, not proof that credit causes greener practice (richer economies may have more of both), but it supports the case for **green lending**: pairing credit with resource efficiency.
""")

md("""
## 6. Segments: where should a lender go first?

Each economy gets a **Finance Score** (percentile of firm credit) and a **Green Score** (average percentile of the kept green signs). Splitting both at 50 gives four groups. **Opportunity** = average of the Green Score and (100 minus the Finance Score): green and under-served scores highest.
""")

code("""
seg = models.segments(t, hc[hc.kept].sign.tolist(), fm)
print(seg.segment.value_counts().to_string())
cols = ["country", "finance_score", "green_score", "firm_credit", "energy_mgmt", "co2_monitor", "segment", "opportunity"]
seg[seg.ssa & (seg.segment == "Green but excluded")].sort_values("opportunity", ascending=False)[cols].head(10).reset_index(drop=True)
""")

code("""
fig, ax = plt.subplots(figsize=(7.5, 6))
colors = {"Green but excluded": GREEN, "Green and served": "#5b8db8", "Served, not yet green": GOLD, "Needs inclusion first": GREY}
for s, c in colors.items():
    d = seg[seg.segment == s]; ax.scatter(d.finance_score, d.green_score, s=20, color=c, label=s)
for iso in ["NGA", "KEN", "GHA", "ZMB", "MWI", "TZA", "UGA"]:
    r = seg[seg.iso3 == iso]
    off = {"TZA": (-46, -12), "NGA": (6, 4)}.get(iso, (4, 4))
    if len(r): ax.annotate(r.country.iloc[0], (r.finance_score.iloc[0], r.green_score.iloc[0]), xytext=off, textcoords="offset points",
                           fontsize=9 if iso == "NGA" else 8.5, fontweight="bold" if iso == "NGA" else "normal")
ax.axhline(50, color=GREY, lw=.8); ax.axvline(50, color=GREY, lw=.8)
ax.set_xlabel("Finance Score (firms getting credit, percentile)"); ax.set_ylabel("Green Score (honest green signs, percentile)")
ax.set_title("Green but excluded: top left"); ax.legend(frameon=False, fontsize=8, loc="lower right")
plt.tight_layout(); plt.savefig(ROOT / "docs/figures/05_segments.png", dpi=160); plt.show()
""")

code("""
seg[seg.iso3.isin(FOCUS)][["country", "finance_score", "green_score", "firm_credit", "expected_credit", "segment", "opportunity"]].set_index("country")
""")

md("""
## 7. Findings, limits and next steps

**Findings**
1. Owning a generator is not a green sign; it follows the grid. Energy-saving measures and CO2 monitoring are.
2. Credit and energy-saving go together across 162 economies (0.42, and 0.40 after removing power conditions).
3. **Nigeria is "green but excluded"**: Green Score 79, Finance Score 26. Its firms already save energy more than most of the world, but only about 1 in 5 has bank credit, and about 1 in 20 uses banks to finance investment.

**Limits, stated plainly**
* The Enterprise Surveys cover **formal** firms (registered, usually 5+ workers). Informal traders are not in them; the Findex data on adults and the field form cover them.
* These are country-level patterns from about 160 economies: useful for deciding **where** to go, not yet **which** business to lend to.
* Correlations are not causes.

**Next:** the individual-level model on Global Findex 2025 microdata (who, within Nigeria, is excluded), and the field form that scores one trader.
""")


def run() -> None:
    ns: dict = {"__name__": "__main__"}
    cells = []
    for count, (kind, src) in enumerate(CELLS, start=1):
        if kind == "markdown":
            cells.append({"cell_type": "markdown", "metadata": {}, "source": src.splitlines(keepends=True)})
            continue
        outputs, stdout = [], io.StringIO()
        plt.close("all")
        shown: list = []
        plt.show = lambda *a, **k: shown.append(plt.gcf())  # capture figures
        try:
            with contextlib.redirect_stdout(stdout):
                body = src.rsplit("\n", 1)
                exec(compile(src, f"<cell {count}>", "exec"), ns)
                last = body[-1].strip()
                value = None
                if last and not last.startswith(("plt.", "ax.", "for ", "print(", "fig", "#")) and "=" not in last.split("(")[0]:
                    try:
                        value = eval(compile(last, f"<cell {count}>", "eval"), ns)
                    except SyntaxError:
                        value = None
        except Exception:
            traceback.print_exc()
            sys.exit(f"Cell {count} failed:\n{src}")
        if stdout.getvalue():
            outputs.append({"output_type": "stream", "name": "stdout", "text": stdout.getvalue().splitlines(keepends=True)})
        for fig in shown:
            buf = io.BytesIO(); fig.savefig(buf, format="png", dpi=110, bbox_inches="tight")
            outputs.append({"output_type": "display_data", "metadata": {},
                            "data": {"image/png": base64.b64encode(buf.getvalue()).decode(), "text/plain": ["<Figure>"]}})
        if value is not None:
            data = {"text/plain": repr(value).splitlines(keepends=True)}
            if hasattr(value, "to_html"):
                data["text/html"] = value.to_html(float_format=lambda x: f"{x:,.2f}").splitlines(keepends=True)
            outputs.append({"output_type": "execute_result", "execution_count": count, "metadata": {}, "data": data})
        cells.append({"cell_type": "code", "execution_count": count, "metadata": {}, "outputs": outputs,
                      "source": src.splitlines(keepends=True)})
    nb = {"nbformat": 4, "nbformat_minor": 5, "cells": cells,
          "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
                       "language_info": {"name": "python"}}}
    out = ROOT / "notebooks" / "greenkudi_analysis.ipynb"
    out.write_text(json.dumps(nb, indent=1))
    print(f"Wrote {out} ({len(cells)} cells)")


if __name__ == "__main__":
    import os
    os.chdir(ROOT / "notebooks")
    run()
