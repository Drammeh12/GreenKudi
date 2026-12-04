# GreenKudi

![GreenKudi](web/assets/greenkudi-logo.png)

**Finding the green businesses that lenders leave behind.** Hackathon entry, Finance track (SDG 12: Responsible Consumption and Production).

Lenders ask one question: *can this business repay?* GreenKudi adds a second: *does this business use resources well?* It scores economies (and, next, groups of people) on two things:

- **Finance Score**: how widely firms get formal credit.
- **Green Score**: how widely firms adopt resource-saving practices, counting only the signs that pass an **honesty check**.

Then it points lenders to the **green but excluded**.

## First results

- **Owning a generator is not a green sign.** About half of it is explained by power outages alone (cross-validated R² 0.48), so it measures the grid, not care. Energy-saving measures and CO₂ monitoring pass the check.
- **Credit and green go together.** Across 162 economies, firm credit and energy-saving are correlated (Spearman 0.42), and still 0.40 after removing power and weather conditions. A correlation, not proof of cause.
- **Nigeria is "green but excluded".** Green Score 79, Finance Score 26: 41% of Nigerian firms adopted energy-saving measures, yet only 21% have a bank loan or credit line (World Bank Enterprise Survey, Nigeria 2025).

## Demo

- **Live website: [greenkudi.apps.bashcloud.io](https://greenkudi.apps.bashcloud.io)** (sign in with "Explore with the demo account")
- Demo video (2 min 28 s, voiceover and captions): [`docs/greenkudi-demo.mp4`](docs/greenkudi-demo.mp4)
- Analysis notebook with outputs: [`notebooks/greenkudi_analysis.ipynb`](notebooks/greenkudi_analysis.ipynb)

## Data

| Source | Used for |
|---|---|
| World Bank Enterprise Surveys, Formal sector country indicators (custom query, 27 Nov 2026), latest wave 2021 to 2026, 164 economies including **Nigeria 2025** (1,043 firms) | Finance Score, Green Score, honesty check, drivers |
| IMF Financial Access Survey (latest 2015 to 2025) | Bank branches, ATMs and mobile money per adult |
| World Bank Global Findex Database 2025, report Table B.1 | Adults' accounts, saving, borrowing, phones, internet |

Raw files are in `data/raw/`; the cleaning is in `src/greenkudi/load.py`.

## The website

`web/` is the GreenKudi site, plain HTML, CSS and JavaScript with no build step:

- **Landing page** and an **intro video** (a narrated, animated walkthrough).
- **Dashboard** for lenders: Green Score, Finance Score, segment and opportunity for every economy; Africa at a glance; green against finance; Nigeria's firms, people and finance system.
- **Where to lend:** green-but-excluded markets ranked, and the drivers of credit.
- **Field screen:** a loan officer scores one trader, with the reasons shown. Gender, age, religion and ethnicity are never asked or scored.
- **Talk to every trader in her language:** the officer picks English, Pidgin, Yoruba, Igbo or Hausa and plays our recorded messages and questions. The trader taps a tick or a cross herself to give two separate permissions (record her answers; use her voice to teach the app). Her spoken answers are recorded only if she agrees, and the officer can mark what they saw with their own eyes.
- **Traders:** every screened trader with all 12 answers and both scores. Filter by market, sort by score, compare two or three side by side, mark each one Fund, Decline or Screen again later, and download everything as a CSV (opens in Excel) or a PDF report.
- **Statements:** read a trader's POS or bank statement (PDF or CSV, from OPay, Moniepoint, PalmPay or any bank, with or without column headings). GreenKudi rebuilds the transaction table, checks that the balances add up line by line (to catch edited statements), and gives a fair, explainable risk range with every reason shown: how steady her sales are, how many days she trades, POS share, spending, other loans, betting and failed payments. It also gives a monthly repayment guide. The statement is read on the officer's device and never uploaded; only the summary is kept. A human loan officer must approve, decline or ask for more documents, with a written reason, on every decision. The PDF reader is ported from ClearKobo.
- **Our voices:** office staff record the messages once per language, with their name and a version number, so we always know what a trader heard.
- **To translate:** a colleague who speaks her language listens, writes each answer in English and confirms her permission. If she said no, her recordings are deleted. Checked recordings from traders who agreed are counted as training data for our own Nigerian-language model.
- **About** and **Our data:** every source, the cleaning, the honesty check, the models and the limits.

Sign-in is a prototype (accounts and recordings are stored in the browser), with a demo account. Recording needs https (or localhost) and permission to use the microphone.

Run it locally:

```bash
python3 tools/export_web.py          # refresh web/data/greenkudi.json from the models
cd web && python3 -m http.server 8000  # then open http://localhost:8000
```

To publish, point any static host (Vercel, Netlify, GitHub Pages) at the `web` folder.

## Run the analysis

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
web/               the website
```

## Team

Built by **Team Bash Wolves** for the 10Alytics hackathon:

- Drammeh Saleem Bashir: team lead, research and data
- Ayoola Damisile: engineering
- Jennifer Madu: data analysis
