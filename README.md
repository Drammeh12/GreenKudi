# GreenKudi

**Finding the green businesses that lenders leave behind.** Hackathon entry, Finance track (SDG 12: Responsible Consumption and Production).

Lenders ask one question: *can this business repay?* GreenKudi adds a second: *does this business use resources well?* It scores economies (and, next, groups of people) on two things:

- **Finance Score**: how widely firms get formal credit.
- **Green Score**: how widely firms adopt resource-saving practices, counting only the signs that pass an **honesty check**.

Then it points lenders to the **green but excluded**.

## First results

- **Owning a generator is not a green sign.** About half of it is explained by power outages alone (cross-validated R² 0.48), so it measures the grid, not care. Energy-saving measures and CO₂ monitoring pass the check.
- **Credit and green go together.** Across 162 economies, firm credit and energy-saving are correlated (Spearman 0.42), and still 0.40 after removing power and weather conditions. A correlation, not proof of cause.
- **Nigeria is "green but excluded".** Green Score 79, Finance Score 26: 41% of Nigerian firms adopted energy-saving measures, yet only 21% have a bank loan or credit line (World Bank Enterprise Survey, Nigeria 2025).

## Data

| Source | Used for |
|---|---|
| World Bank Enterprise Surveys, Formal sector country indicators (custom query, 27 Nov 2026), latest wave 2021 to 2026, 164 economies including **Nigeria 2025** (1,043 firms) | Finance Score, Green Score, honesty check, drivers |
| IMF Financial Access Survey (latest 2015 to 2025) | Bank branches, ATMs and mobile money per adult |
| World Bank Global Findex Database 2025, report Table B.1 | Adults' accounts, saving, borrowing, phones, internet |

Raw files are in `data/raw/`; the cleaning is in `src/greenkudi/load.py`.

## Run it

```bash
python3 tools/build_notebook.py   # rebuilds notebooks/greenkudi_analysis.ipynb with all outputs
```

Needs Python 3 with pandas, numpy, scikit-learn, scipy, matplotlib and openpyxl.

## Layout

```
data/raw/          the public source files, unchanged
data/processed/    cleaned tables and model outputs
src/greenkudi/     loading, cleaning and models
notebooks/         the analysis, with outputs
docs/figures/      charts for the slides
```
