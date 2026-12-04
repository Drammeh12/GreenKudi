/*
 * GreenKudi: the lender dashboard, the field-agent screen, and the public pages.
 * Plain JavaScript, no outside code. Everything shown comes from data/greenkudi.json,
 * which tools/export_web.py writes from the trained models.
 */
(() => {
  "use strict";
  const root = document.getElementById("root");
  let D = null;

  // ---------- helpers ----------
  function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "html") n.innerHTML = v; // only ever our own static markup
      else if (k === "style") n.setAttribute("style", v);
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) n.append(kid instanceof Node ? kid : String(kid));
    return n;
  }
  const NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs, ...kids) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) n.setAttribute(k, v);
    for (const kid of kids.flat()) if (kid) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return n;
  }
  const fmt = (v, d = 0) => (v === null || v === undefined ? "n/a" : Number(v).toFixed(d));
  const pct = (v) => (v === null || v === undefined ? "n/a" : `${Math.round(v)}%`);
  const store = {
    get(k, f) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const tip = h("div", { class: "tip", role: "tooltip" });
  document.body.append(tip);
  function showTip(e, html) { tip.innerHTML = html; tip.style.display = "block"; tip.style.left = `${Math.min(e.clientX + 14, innerWidth - 260)}px`; tip.style.top = `${e.clientY + 14}px`; }
  const hideTip = () => { tip.style.display = "none"; };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const SEG = {
    "Green but excluded": { cls: "seg-gbe", color: "#23a201", short: "Green, excluded" },
    "Green and served": { cls: "seg-gs", color: "#2f7fa8", short: "Green, served" },
    "Served, not yet green": { cls: "seg-sng", color: "#c99a2e", short: "Served, not green" },
    "Needs inclusion first": { cls: "seg-nif", color: "#a4b0a8", short: "Inclusion first" },
    "No green data": { cls: "seg-nif", color: "#d7ded9", short: "No data" },
  };
  const segPill = (sname) => h("span", { class: `pill ${SEG[sname]?.cls || "seg-nif"}`, text: sname });
  const byIso = (iso) => D.countries.find((c) => c.iso3 === iso);

  // ---------- the leaves (our own drawings) ----------
  const LEAF = "M0 0C-18-22-20-58 0-86C20-58 18-22 0 0Z";
  function plantArt() {
    return `<svg viewBox="0 0 420 400" aria-hidden="true">
      <ellipse cx="215" cy="372" rx="150" ry="16" fill="#e2efdc"/>
      <path d="M150 300h130l-14 70a12 12 0 0 1-12 10h-78a12 12 0 0 1-12-10Z" fill="#0b3b12"/>
      <rect x="140" y="288" width="150" height="22" rx="8" fill="#12501a"/>
      <g class="sway"><path d="M215 292C212 220 206 160 214 92" stroke="#2b7a1a" stroke-width="6" fill="none" stroke-linecap="round"/>
        <g transform="translate(214 96) rotate(6)"><path d="${LEAF}" fill="#23a201"/><path d="M0 0V-80" stroke="#bfe6ae" stroke-width="2.5"/></g></g>
      <g class="sway s2"><path d="M212 262C190 230 160 214 130 206" stroke="#2b7a1a" stroke-width="5" fill="none" stroke-linecap="round"/>
        <g transform="translate(132 206) rotate(-62)"><path d="${LEAF}" fill="#3fc21a"/><path d="M0 0V-78" stroke="#d3f0c4" stroke-width="2.5"/></g></g>
      <g class="sway s3"><path d="M216 240C240 206 274 190 304 184" stroke="#2b7a1a" stroke-width="5" fill="none" stroke-linecap="round"/>
        <g transform="translate(302 184) rotate(64)"><path d="${LEAF}" fill="#1a8a01"/><path d="M0 0V-80" stroke="#bfe6ae" stroke-width="2.5"/></g></g>
      <g class="sway s2"><path d="M214 200C196 170 178 158 160 150" stroke="#2b7a1a" stroke-width="4" fill="none" stroke-linecap="round"/>
        <g transform="translate(162 150) rotate(-40) scale(.7)"><path d="${LEAF}" fill="#23a201"/></g></g>
      <g class="sway"><path d="M215 170C232 146 250 136 268 132" stroke="#2b7a1a" stroke-width="4" fill="none" stroke-linecap="round"/>
        <g transform="translate(266 132) rotate(48) scale(.7)"><path d="${LEAF}" fill="#3fc21a"/></g></g>
      <g transform="translate(330 70)"><circle r="30" fill="#f7efdc"/><text x="0" y="10" text-anchor="middle" font-family="Georgia,serif" font-size="30" font-weight="700" fill="#b8872a">₦</text></g>
      <g class="drift" transform="translate(70 110) rotate(-30) scale(.42)"><path d="${LEAF}" fill="#8de06b"/></g>
      <g class="drift" transform="translate(360 250) rotate(40) scale(.34)"><path d="${LEAF}" fill="#3fc21a"/></g>
    </svg>`;
  }
  const leafDeco = () => `<svg viewBox="-100 -200 200 220" aria-hidden="true"><g transform="rotate(-20)"><path d="${LEAF}" transform="scale(2.2)" fill="#8de06b"/></g><g transform="translate(60 -20) rotate(30) scale(1.3)"><path d="${LEAF}" fill="#8de06b"/></g></svg>`;

  // ---------- accounts (prototype: stored in this browser only) ----------
  const users = () => store.get("gk_users", {});
  const session = () => store.get("gk_session", null);
  async function hashPw(email, pw) {
    const data = new TextEncoder().encode(`greenkudi:${email}:${pw}`);
    if (crypto?.subtle) {
      const b = await crypto.subtle.digest("SHA-256", data);
      return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
    }
    return btoa(String.fromCharCode(...data));
  }
  function signOut() { store.set("gk_session", null); location.hash = "#/"; }

  // ---------- public pages ----------
  const topbar = (on) => h("header", { class: "top" }, h("div", { class: "wrap" },
    h("a", { class: "logo", href: "#/", "aria-label": "GreenKudi home" }, h("img", { src: "assets/greenkudi-wordmark.png", alt: "GreenKudi" })),
    h("nav", { "aria-label": "Main" },
      [["#/about", "About"], ["#/data", "Our data"], ["#/impact", "Impact"], ["#/dashboard", "Dashboard"], ["#/agent", "Field screen"]].map(([href, t]) => h("a", { href, class: on === href ? "on" : null, text: t })),
      session() ? h("a", { href: "#/dashboard", class: "btn small", style: "color:#fff", text: "Open dashboard" }) : h("a", { href: "#/signin", class: "btn small", style: "color:#fff", text: "Sign in" }))));
  const footer = () => h("footer", { class: "foot" }, h("div", { class: "wrap" },
    h("img", { src: "assets/greenkudi-wordmark.png", alt: "GreenKudi" }),
    h("span", { text: "Green Finance Intelligence. Built by Team Bash Wolves." }), h("span", { class: "sp" }),
    h("a", { href: "#/about", text: "About" }), h("a", { href: "#/data", text: "Our data" }), h("a", { href: "#/impact", text: "Impact" }),
    h("a", { href: "#", "data-tour": "", text: "Watch the video" })));

  function landing() {
    const n = byIso("NGA");
    root.replaceChildren(topbar("#/"),
      h("section", { class: "hero" }, h("div", { class: "wrap" },
        h("div", {},
          h("p", { class: "pill seg-gbe", text: "Green finance for Nigeria" }),
          h("h1", { class: "mt", style: "margin-top:16px", text: "Find the green businesses that lenders leave behind." }),
          h("p", { class: "lead", text: "Banks ask one question: can this business repay? GreenKudi asks a second: does it use resources well? Our models, trained on World Bank and IMF data, show lenders where careful, low-waste businesses are being left out, and help them lend there first." }),
          h("div", { class: "btns" },
            h("a", { class: "btn leaf", href: session() ? "#/dashboard" : "#/signin", text: "Open the dashboard" }),
            h("button", { class: "btn ghost", type: "button", "data-tour": "" }, "▶ Watch how it works"),
            h("button", { class: "btn ghost", type: "button", "data-demo": "" }, "🔊 Play the demo with voice"))),
        h("div", { class: "art", html: plantArt() }))),
      h("section", { class: "band" }, h("div", { class: "wrap" },
        h("h2", { text: "Nigerian firms bank, rarely borrow, and already save energy." }),
        h("p", { class: "sub", text: `From the World Bank Enterprise Survey of Nigeria, ${n.survey_year}: ${(1043).toLocaleString()} formal firms interviewed.` }),
        h("div", { class: "stats" },
          h("div", { class: "stat" }, h("b", { text: pct(n.firm_account) }), h("span", { text: "have a bank account" })),
          h("div", { class: "stat" }, h("b", { text: pct(n.firm_credit) }), h("span", { text: "have a bank loan or credit line" })),
          h("div", { class: "stat hi" }, h("b", { text: pct(n.energy_mgmt) }), h("span", { text: "adopted energy-saving measures, more than in Kenya, Ghana or Zambia" }))),
        h("p", { class: "src", text: "Source: World Bank Enterprise Surveys, Nigeria 2025 (formal firms with 5 or more workers)." }))),
      h("section", { class: "section" }, h("div", { class: "wrap" },
        h("h2", { class: "big", text: "How GreenKudi works" }),
        h("p", { class: "intro", text: "Three parts: a model that learns from real data, a dashboard that tells lenders where to go, and a short screen that turns the findings into a decision about one trader." }),
        h("div", { class: "steps" },
          h("div", { class: "step" }, h("div", { class: "n", text: "1" }), h("h3", { text: "The model" }), h("p", { text: `Trained on ${D.n_countries} economies (World Bank Enterprise Surveys ${D.survey_years[0]} to ${D.survey_years[1]}), with Nigeria 2025 at the centre. It scores finance access and green practice, and an honesty check throws out "green" signs that only reflect the grid.` })),
          h("div", { class: "step" }, h("div", { class: "n", text: "2" }), h("h3", { text: "The dashboard" }), h("p", { text: "Where exclusion is worst, what drives it, and a ranked list of green-but-excluded markets for lenders to enter first." })),
          h("div", { class: "step" }, h("div", { class: "n", text: "3" }), h("h3", { text: "The field screen" }), h("p", { text: "A loan officer asks a trader a few questions and gets two scores and a recommendation, such as a green loan for crates or a solar freezer." }))))),
      footer());
  }

  function aboutPage() {
    root.replaceChildren(topbar("#/about"), h("main", { class: "page" },
      h("h1", { text: "About GreenKudi" }),
      h("p", { class: "lead", text: "Kudi means money in Hausa. GreenKudi is money that grows a business without wasting what the business, and the country, depend on." }),
      h("h2", { text: "The problem" }),
      h("p", { text: "Millions of small businesses in Nigeria cannot get formal credit. When lenders do lend, they ask only whether a business can repay. They never ask whether it wastes food, fuel and materials, or uses them well. So careful businesses, the trader who reuses crates, the shop that saves energy, look small on paper and are turned away, while wasteful ones keep receiving money." }),
      h("p", { text: "This is the question the hackathon's Finance track asks under SDG 12, Responsible Consumption and Production: how can financial technology expand access to finance and support business growth while encouraging resource-efficient production and sustainable investment?" }),
      h("h2", { text: "What we found" }),
      h("ul", {},
        h("li", { text: "Nearly every formal Nigerian firm has a bank account (94%), but only 21% have a bank loan or credit line, and about 5% use banks to finance investment." }),
        h("li", { text: "41% of Nigerian firms adopted energy-saving measures in the last three years, more than in Kenya (31%), Zambia (24%) or Ghana (12%)." }),
        h("li", { text: `Across ${D.link.n} economies, where more firms get credit, more firms save energy (Spearman ${D.link.rho}), even after removing power and weather conditions (${D.link.rho_partial}). That is a correlation, not proof of cause, but it is the case for green lending.` }),
        h("li", { text: "Owning a generator is not a green sign: about half of it is explained by power outages alone. Our honesty check removes it." }),
        h("li", { text: "So Nigeria is \"green but excluded\": Green Score 79, Finance Score 26." })),
      h("h2", { text: "How it works" }),
      h("p", { text: "The model scores each economy on finance access and on green practice, using only the green signs that pass the honesty check. The dashboard shows lenders where the green-but-excluded are and what holds them back. The field screen lets a loan officer score one trader in a few minutes, with rules built from what the model found." }),
      h("p", {}, "The full method, every source and every limit are on ", h("a", { href: "#/data", text: "Our data" }), "."),
      h("h2", { text: "Reading POS and bank statements" }),
      h("p", { text: "Many traders are turned down because they have no collateral and no credit history. But their POS and bank statements show how their business really runs. A loan officer can add a trader's statement, as a PDF or CSV from OPay, Moniepoint, PalmPay or any bank, and GreenKudi turns it into a fair, explainable risk range." }),
      h("ul", {},
        h("li", { text: "Every reason is shown with its points: how steady her sales are, how many days she trades, how much comes from POS or card payments, whether she spends less than she earns, other loans, betting and failed payments." }),
        h("li", { text: "It gives a guide to how much she could repay each month, after what she already pays other lenders." }),
        h("li", { text: "It checks that the balances add up line by line. If they do not, the statement may have been edited, so GreenKudi gives no range and asks for the statement straight from the bank or POS app." }),
        h("li", { text: "The statement is read on the officer's phone or computer and never uploaded. Only the summary is kept." }),
        h("li", { text: "A human loan officer signs off on every decision: approve, decline or ask for more documents, with a written reason and their name." }),
        h("li", { text: "The statement result sits next to the trader's Green Score and Finance readiness, so a lender sees both how she runs her business and how carefully she uses what she buys." })),
      h("p", { class: "small muted", text: "Honest limit: the statement rules are clear and shown in full, but they have not yet been tested against real repayment records. A pilot with a lender will let us check and tune them. Until then, the range is a guide for the officer, not a credit decision." }),
      h("h2", { text: "What comes next" }),
      h("ul", {},
        h("li", { text: "A model of individual people, trained on the World Bank's Global Findex 2025 survey of Nigerian adults, to show which groups are excluded within Nigeria." }),
        h("li", { text: "Business-level Enterprise Survey data, to score individual firms, not only countries." }),
        h("li", { text: "A trader app that records sales and spoilage, forecasts demand, and builds a green credit history." }),
        h("li", { text: "Green asset loans with partner lenders: solar freezers, reusable crates, efficient stoves." })),
      h("h2", { text: "The team" }),
      h("p", { text: "GreenKudi was built by Team Bash Wolves for the 10Alytics hackathon." }),
      h("div", { class: "team" }, TEAM.map((m) => h("div", {}, h("b", { text: m.name }), h("span", { class: "muted small", text: m.role })))),
      h("p", { class: "mt", style: "margin-top:24px" }, h("button", { class: "btn ghost", type: "button", "data-tour": "" }, "▶ Watch the video"))), footer());
  }
  const TEAM = [
    { name: "Drammeh Saleem Bashir", role: "Team lead, research and data" },
    { name: "Ayoola Damisile", role: "Engineering" },
    { name: "Jennifer Madu", role: "Data analysis" },
  ];

  function dataPage() {
    const kept = D.honesty.filter((x) => x.kept), dropped = D.honesty.filter((x) => !x.kept);
    root.replaceChildren(topbar("#/data"), h("main", { class: "page" },
      h("h1", { text: "How we got our data" }),
      h("p", { class: "lead", text: "Everything in GreenKudi comes from public data published by the World Bank and the IMF. Nothing is made up. This page lists every source, how we cleaned it, what we trained, and what we do not claim." }),
      h("h2", { text: "1. The sources" }),
      h("div", { class: "scroll" }, h("table", { class: "t" },
        h("thead", {}, h("tr", {}, h("th", { text: "Source" }), h("th", { text: "What it measures" }), h("th", { text: "How we use it" }))),
        h("tbody", {},
          h("tr", {}, h("td", {}, h("b", { text: "World Bank Enterprise Survey, Nigeria 2025" }), h("div", { class: "tiny muted", text: "1,043 formal Nigerian firms" })), h("td", { text: "Bank accounts, loans and credit lines, collateral, power outages, generators, energy-saving measures, CO2 monitoring" }), h("td", { text: "The centre of the Nigeria story: Nigeria's Finance Score and Green Score." })),
          h("tr", {}, h("td", {}, h("b", { text: "World Bank Enterprise Surveys, all economies" }), h("div", { class: "tiny muted", text: `${D.n_countries} economies, surveys ${D.survey_years[0]} to ${D.survey_years[1]}` })), h("td", { text: "The same questions, asked the same way in every country" }), h("td", { text: "What the models learn from, so Nigeria is compared fairly with the world." })),
          h("tr", {}, h("td", {}, h("b", { text: "IMF Financial Access Survey" }), h("div", { class: "tiny muted", text: "195 economies, latest year 2015 to 2025" })), h("td", { text: "Bank branches, ATMs, mobile money accounts and borrowers per adult" }), h("td", { text: "How much finance each country's system supplies; inputs to the Finance model." })),
          h("tr", {}, h("td", {}, h("b", { text: "World Bank Global Findex 2025" }), h("div", { class: "tiny muted", text: "Report, Table B.1; 1,000 Nigerian adults interviewed in 2024" })), h("td", { text: "Adults with an account, who saved, borrowed formally, own a phone, use the internet" }), h("td", { text: "The people side: 63% of Nigerian adults have an account, only 9% borrowed formally. Also why the unbanked stay out." }))))),
      h("p", { class: "small muted", text: "The Enterprise Survey data was downloaded from enterprisesurveys.org (Formal sector indicators, custom query, 27 November 2026); the IMF data from data.imf.org; the Findex report from the World Bank. The raw files are in the project's GitHub repository, unchanged." }),
      h("h2", { text: "2. How we cleaned it" }),
      h("ol", {},
        h("li", { text: "The Enterprise Survey table gives each indicator three rows (value, standard error, number of firms). We kept the value and the number of firms; answers marked \"...\" (not asked) became missing." }),
        h("li", { text: "Country names differ between sources, so every source was joined on ISO country codes." }),
        h("li", { text: "For each IMF series we took the latest year from 2015 to 2025, measured per adult, so countries compare fairly." }),
        h("li", { text: `We kept the latest survey wave (${D.survey_years[0]} to ${D.survey_years[1]}), the one that asked about energy and emissions, so every country answers the same questions.` })),
      h("h2", { text: "3. The honesty check" }),
      h("p", { text: "A survey answer can look green while only measuring the conditions a firm lives in. Where the grid fails, almost every firm owns a generator, careful or not. So every green sign had to pass two tests: conditions alone (power outages, electricity problems, weather damage) must not explain it, and it must agree with the other green practices once conditions are removed." }),
      h("div", { class: "scroll" }, h("table", { class: "t" },
        h("thead", {}, h("tr", {}, h("th", { text: "Sign" }), h("th", { text: "Explained by conditions" }), h("th", { text: "Agrees with other green signs" }), h("th", { text: "Decision" }))),
        h("tbody", {}, D.honesty.map((x) => h("tr", {}, h("td", { text: x.label }), h("td", { class: "num", text: `R² ${fmt(Math.max(0, x.r2_conditions), 2)}` }), h("td", { class: "num", text: fmt(x.agrees_with_others, 2) }), h("td", {}, h("span", { class: x.kept ? "ok" : "no", text: x.kept ? "Kept" : "Removed" }), h("div", { class: "tiny muted", text: x.why }))))))),
      h("p", { text: `Kept: ${kept.map((x) => x.label).join(", ")}. Removed: ${dropped.map((x) => x.label).join(", ")}.` }),
      h("h2", { text: "4. The models" }),
      h("ul", {},
        h("li", {}, h("b", { text: "Green Score: " }), "for each economy, the average percentile of the green signs that passed the honesty check (energy-saving measures, CO2 monitoring)."),
        h("li", {}, h("b", { text: "Finance Score: " }), "the percentile of firms with a bank loan or credit line."),
        h("li", {}, h("b", { text: "Finance model: " }), `gradient-boosted trees learning what goes with firms getting credit, from 20 conditions and firm characteristics. Tested on economies it had not seen (5-fold cross-validation, repeated 5 times): R² ${D.model.r2} (spread ${D.model.r2_sd}), average error ${D.model.mae} points against ${D.model.mae_baseline} for always guessing the average, ${Math.round((1 - D.model.mae / D.model.mae_baseline) * 100)}% better. Other measures of credit were left out on purpose, so the model cannot score well by repeating its answer.`),
        h("li", {}, h("b", { text: "Segments: " }), "both scores split at 50 give four groups. Opportunity is the average of the Green Score and 100 minus the Finance Score.")),
      h("h2", { text: "5. What we do not claim" }),
      h("ul", {},
        h("li", { text: "The Enterprise Surveys cover formal firms with 5 or more workers. Informal traders are not in them; the Findex survey of adults and the field screen are how GreenKudi reaches them." }),
        h("li", { text: "Our scores rank economies. They tell lenders where to look; the field screen, not the country score, is for one business, and it is a first screen, not a credit decision." }),
        h("li", { text: "Patterns across countries are correlations, not proof of cause." }),
        h("li", { text: "The field screen's rules follow the model's findings; they have not yet been tested against real loan repayments." })),
      h("p", {}, "The code, the raw data and the analysis notebook with every chart are in the project's GitHub repository.")), footer());
  }

  // ---------- impact ----------
  function impactPage() {
    const n = byIso("NGA"), A = D.nigeria_adults;
    const gbe = D.countries.filter((c) => c.segment === "Green but excluded");
    const m = (v) => `${(v / 1e6).toFixed(1)} million`;
    const ngn = (v) => `₦${Math.round(v).toLocaleString("en-NG")}`;
    const inputs = [
      ["traders", "Traders reached by field agents", 1000, 1, "A pilot with one lender in one city."],
      ["stock", "Perishable stock each trader buys per week (₦)", 100000, 1000, "Assumption: change it to what you see in your market."],
      ["waste", "Share of that stock wasted today (%)", 20, 1, "NIHORT (HortiNigeria): about 30% of vegetables spoil after harvest; market and retail losses of tomato 10 to 30%."],
      ["cut", "Waste cut by crates, cold storage and buying to demand (%)", 25, 1, "Assumption: a quarter less waste, so 20% becomes 15%."],
      ["litres", "Petrol each trader burns in a generator per day (litres)", 3, 0.5, "Assumption."],
      ["solar", "Share of generator use replaced by solar (%)", 50, 5, "Assumption: a solar loan covers half the hours."],
      ["price", "Petrol price (₦ per litre)", 1000, 10, "Kept low on purpose: the NBS average was ₦1,035 in January 2026 and ₦1,596 in May 2026."],
    ];
    const vals = Object.fromEntries(inputs.map(([k, , v]) => [k, v]));
    const out = h("div", { class: "grid g2" });
    const draw = () => {
      const v = vals;
      const foodNaira = v.traders * v.stock * 52 * (v.waste / 100) * (v.cut / 100);
      const litres = v.traders * v.litres * 365 * (v.solar / 100);
      const co2 = litres * 2.348 / 1000; // tonnes; EPA: 8,887 g CO2 per US gallon of gasoline
      out.replaceChildren(
        h("div", { class: "score" }, h("div", { class: "lab", text: "Food no longer wasted, per year" }), h("b", { style: "font-size:30px", text: ngn(foodNaira) }), h("div", { class: "note", text: `${ngn(foodNaira / v.traders)} kept by each trader` })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Fuel saved, per year" }), h("b", { style: "font-size:30px", text: ngn(litres * v.price) }), h("div", { class: "note", text: `${Math.round(litres).toLocaleString()} litres of petrol` })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "CO2 avoided, per year" }), h("b", { style: "font-size:30px", text: `${Math.round(co2).toLocaleString()} t` }), h("div", { class: "note", text: "At 2.35 kg of CO2 per litre of petrol (US EPA)" })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Money freed for each trader" }), h("b", { style: "font-size:30px", text: ngn((foodNaira + litres * v.price) / v.traders) }), h("div", { class: "note", text: "Per year: the room to repay a green loan" })));
    };
    const form = h("div", { class: "grid g2", style: "gap:12px" }, inputs.map(([k, label, v, step, note]) => {
      const inp = h("input", { class: "in", type: "number", min: 0, step, value: v, name: k });
      inp.addEventListener("input", () => { vals[k] = Math.max(0, Number(inp.value) || 0); draw(); });
      return h("label", { class: "f" }, label, inp, h("small", { text: note }));
    }));
    draw();
    root.replaceChildren(topbar("#/impact"), h("main", { class: "page", style: "max-width:1000px" },
      h("h1", { text: "Impact" }),
      h("p", { class: "lead", text: "What changes if lenders use GreenKudi. First what the data measures today, then a scenario you can adjust, with every assumption shown." }),
      h("h2", { text: "Measured today" }),
      h("div", { class: "grid g2" },
        h("div", { class: "score" }, h("div", { class: "lab", text: "Nigerian adults who did not borrow from a formal lender" }), h("b", { style: "font-size:32px", text: `${m(A * (1 - n.adult_borrowed_formally / 100))}` }), h("div", { class: "note", text: `${100 - n.adult_borrowed_formally}% of ${m(A)} adults. Findex 2025 and World Bank population data, 2024.` })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Nigerian adults without an account" }), h("b", { style: "font-size:32px", text: `${m(A * (1 - n.adult_account / 100))}` }), h("div", { class: "note", text: `${100 - n.adult_account}% of adults. Findex 2025.` })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Out of every 100 formal Nigerian firms" }), h("b", { style: "font-size:32px", text: `${Math.round(n.energy_mgmt)} save energy` }), h("div", { class: "note", text: `but only ${Math.round(n.firm_credit)} have bank credit and ${Math.round(n.firm_bank_invest)} use banks to invest. Enterprise Survey 2025.` })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Economies that are green but excluded" }), h("b", { style: "font-size:32px", text: `${gbe.length}` }), h("div", { class: "note", text: `${gbe.filter((c) => c.ssa).length} of them in Sub-Saharan Africa, including Nigeria.` }))),
      h("p", { class: "small muted", style: "margin-top:12px", text: `If Nigerian firms got credit as often as Kenyan firms (${Math.round(byIso("KEN").firm_credit)}%), ${Math.round(byIso("KEN").firm_credit - n.firm_credit)} more firms in every 100 would have a bank loan or credit line.` }),
      h("h2", { text: "Why this matters now" }),
      h("p", { text: "Beyond our model data, public research shows how big the gap is, and that money for green power is already moving." }),
      h("div", { class: "grid g2" },
        h("div", { class: "score" }, h("div", { class: "lab", text: "Small businesses in Nigeria" }), h("b", { style: "font-size:32px", text: "39.7 million" }), h("div", { class: "note", text: "MSMEs at December 2020, producing 46% of GDP. SMEDAN and NBS MSME Survey." })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Credit small businesses want but cannot get" }), h("b", { style: "font-size:32px", text: "₦13 trillion" }), h("div", { class: "note", text: "About $32.2 billion of unmet demand for MSME credit. IFC, 2022." })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Petrol price, national average" }), h("b", { style: "font-size:32px", text: "₦1,596 a litre" }), h("div", { class: "note", text: "May 2026, up 55% in a year. NBS Petrol Price Watch. Every litre a trader saves is worth more each month." })),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Clean power money ready to lend" }), h("b", { style: "font-size:32px", text: "$750 million" }), h("div", { class: "note", text: "World Bank DARES: clean power for up to 237,000 small businesses and 280,000 generators replaced. Lenders need a way to find the right borrowers." }))),
      h("p", { class: "small muted", style: "margin-top:12px", text: "Policy points the same way: the CBN’s Sustainable Banking Principles (2012) ask banks to weigh environmental and social effects in every loan, Nigeria issued Africa’s first sovereign green bond in 2017, and its 2025 climate plan (NDC 3.0) targets a 32% cut in emissions by 2035." }),
      h("h2", { text: "A pilot, as a scenario" }),
      h("p", { text: "A lender uses the field screen to give green starter loans for crates, cold storage and solar to market traders. Change any number; the results update." }),
      h("div", { class: "card" }, form), h("div", { style: "margin-top:16px" }, out),
      h("div", { class: "callout gold", style: "margin-top:16px" }, h("b", { text: "Read this as a scenario, not a result. " }), "The measured figures above come from the World Bank and IMF data. The pilot figures depend on the assumptions in the boxes, which a real pilot would replace with recorded numbers. The impact metrics a pilot should track: traders screened and financed, loan repayment, share of stock wasted, litres of fuel used, and CO2 avoided."),
      h("h2", { text: "Sources" }),
      h("ul", { class: "small" },
        h("li", { text: "World Bank Global Findex Database 2025 (Table B.1); World Bank population data, Nigeria 2024 (ages 15 to 64 and 65+)." }),
        h("li", { text: "World Bank Enterprise Survey, Nigeria 2025, and Enterprise Surveys of other economies, 2021 to 2026." }),
        h("li", { text: "NIHORT for HortiNigeria (IFDC): Scoping and Mapping of Postharvest Losses in Nigeria." }),
        h("li", { text: "SMEDAN and National Bureau of Statistics, MSME Survey (data for December 2020)." }),
        h("li", { text: "IFC, Market Bite Nigeria: MSME finance (2022): unmet MSME credit demand of about ₦13 trillion ($32.2 billion)." }),
        h("li", { text: "National Bureau of Statistics, Petrol Price Watch, January to May 2026 (as reported by Nairametrics and Gazette Nigeria)." }),
        h("li", { text: "World Bank, Nigeria Distributed Access through Renewable Energy Scale-up (DARES), press release, December 2023." }),
        h("li", { text: "CBN Nigerian Sustainable Banking Principles (2012); Nigeria sovereign green bond (2017, ₦10.69 billion); Nigeria NDC 3.0 (2025), as reported by Enerdata." }),
        h("li", { text: "US EPA, Greenhouse Gas Emissions from a Typical Passenger Vehicle: 8,887 g of CO2 per gallon of gasoline (2.35 kg per litre)." }))), footer());
  }

  // ---------- sign in ----------
  function authPage(mode) {
    const err = h("p", { class: "err", role: "alert" });
    const f = h("form", { class: "form" },
      mode === "up" ? h("label", { class: "f" }, "Your name", h("input", { class: "in", name: "name", required: true, autocomplete: "name" })) : null,
      mode === "up" ? h("label", { class: "f" }, "Organisation", h("input", { class: "in", name: "org", placeholder: "Bank, fintech, cooperative or NGO", autocomplete: "organization" })) : null,
      h("label", { class: "f" }, "Work email", h("input", { class: "in", name: "email", type: "email", required: true, autocomplete: "email" })),
      h("label", { class: "f" }, "Password", h("input", { class: "in", name: "password", type: "password", required: true, minlength: 8, autocomplete: mode === "up" ? "new-password" : "current-password" }), mode === "up" ? h("small", { text: "At least 8 characters." }) : null),
      err, h("button", { class: "btn leaf", type: "submit" }, mode === "up" ? "Create account" : "Sign in"));
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); err.textContent = "";
      const d = Object.fromEntries(new FormData(f)); const email = d.email.trim().toLowerCase();
      const all = users(); const hash = await hashPw(email, d.password);
      if (mode === "up") {
        if (all[email]) { err.textContent = "An account with this email already exists. Sign in instead."; return; }
        all[email] = { name: d.name.trim(), org: (d.org || "").trim(), hash }; store.set("gk_users", all);
      } else if (!all[email] || all[email].hash !== hash) { err.textContent = "Email or password is not right."; return; }
      store.set("gk_session", { email, name: all[email].name, org: all[email].org });
      location.hash = "#/dashboard";
    });
    root.replaceChildren(h("div", { class: "auth" },
      h("div", { class: "side-art" },
        h("a", { href: "#/" }, h("img", { src: "assets/greenkudi-wordmark-white.png", alt: "GreenKudi", style: "height:38px" })),
        h("div", {}, h("h2", { text: "Lend to the businesses that waste less." }), h("p", { text: "The dashboard shows where green businesses are being left out of finance, and what holds them back." })),
        h("div", { html: plantArt() })),
      h("div", { class: "pane" }, h("div", { class: "box" },
        h("a", { href: "#/" }, h("img", { src: "assets/greenkudi-wordmark.png", alt: "GreenKudi" })),
        h("h1", { text: mode === "up" ? "Create your account" : "Sign in" }),
        h("p", { class: "muted", text: mode === "up" ? "For lenders, fintechs, cooperatives and NGOs." : "Welcome back." }),
        f,
        h("p", { class: "small", style: "margin-top:14px" }, mode === "up" ? "Already have an account? " : "New here? ", h("a", { href: mode === "up" ? "#/signin" : "#/signup", text: mode === "up" ? "Sign in" : "Create an account" })),
        h("div", { class: "demo" }, h("button", { class: "btn ghost", type: "button", onclick: () => { store.set("gk_session", { email: "demo@greenkudi.ng", name: "Demo lender", org: "Demo microfinance bank" }); location.hash = "#/dashboard"; } }, "Explore with the demo account"),
          h("p", { class: "tiny muted", style: "margin-top:10px", text: "Prototype: accounts are kept in this browser only. Do not use a real password you use elsewhere." }))))));
  }

  // ---------- the app shell ----------
  function shell(active, content, title, sub, extra) {
    const me = session();
    const nav = [["#/dashboard", "Dashboard"], ["#/where", "Where to lend"], ["#/agent", "Field screen"], ["#/traders", "Traders"], ["#/statements", "Statements"], ["#/translate", "To translate"], ["#/voices", "Our voices"], ["#/method", "Method"]];
    // On phones the menu scrolls sideways: keep where it was, so the button just tapped stays in view.
    const oldSide = root.querySelector(".side");
    const keepX = oldSide ? oldSide.scrollLeft : 0;
    root.replaceChildren(h("div", { class: "app" },
      h("aside", { class: "side" },
        h("a", { class: "logo", href: "#/" }, h("img", { src: "assets/greenkudi-wordmark-white.png", alt: "GreenKudi" })),
        nav.map(([href, t]) => h("a", { class: `nav${active === href ? " on" : ""}`, href, text: t })),
        h("a", { class: "nav", href: "#", "data-tour": "", text: "▶ Video" }),
        h("a", { class: "nav", href: "#", "data-demo": "", text: "🔊 Demo with voice" }),
        h("a", { class: "nav", href: "#/impact", text: "Impact" }),
        h("a", { class: "nav", href: "#/about", text: "About" }),
        h("div", { class: "leafdeco", html: leafDeco() }),
        h("div", { class: "me" }, h("b", { text: me.name }), me.org || me.email, h("br"), h("button", { type: "button", onclick: signOut }, "Sign out"))),
      h("main", { class: "main" }, h("div", { class: "pagehead" }, h("div", {}, h("h1", { text: title }), sub ? h("p", { text: sub }) : null), extra || null), content)));
    const side = root.querySelector(".side");
    if (side && side.scrollWidth > side.clientWidth) {
      side.scrollLeft = keepX;
      const on = side.querySelector(".nav.on");
      if (on) {
        const l = on.offsetLeft - side.offsetLeft, r = l + on.offsetWidth;
        if (l < side.scrollLeft + 8 || r > side.scrollLeft + side.clientWidth - 8) side.scrollLeft = Math.max(0, l - (side.clientWidth - on.offsetWidth) / 2);
      }
    }
  }

  let SEL = "NGA", REGION = "ssa";
  function countrySelect(onchange) {
    const sel = h("select", { class: "in", "aria-label": "Country" }, [...D.countries].sort((a, b) => a.country.localeCompare(b.country)).map((c) => h("option", { value: c.iso3, selected: c.iso3 === SEL ? true : null, text: `${c.country} (${c.survey_year})` })));
    sel.addEventListener("change", () => { SEL = sel.value; onchange(); });
    return sel;
  }

  function scoreCard(label, value, cls, note) {
    return h("div", { class: `score ${cls || ""}` }, h("div", { class: "lab", text: label }), h("b", {}, value === null ? "n/a" : String(Math.round(value)), h("small", { text: " /100" })),
      h("div", { class: "bar" }, h("i", { style: `width:${value || 0}%` })), note ? h("div", { class: "note", text: note }) : null);
  }

  function dashboard() {
    const c = byIso(SEL);
    const content = h("div", { class: "grid" },
      h("div", { class: "toolbar" }, countrySelect(dashboard),
        h("span", { class: "muted small", text: `World Bank Enterprise Survey ${c.survey_year}, ${fmt(c.n_firms)} firms answered about credit` })),
      h("div", { class: "grid g4" },
        scoreCard("Green Score", c.green_score, "", "Energy-saving measures and CO2 monitoring, as a percentile"),
        scoreCard("Finance Score", c.finance_score, "fin", "Firms with a bank loan or credit line, as a percentile"),
        h("div", { class: "score" }, h("div", { class: "lab", text: "Segment" }), h("div", { style: "margin:10px 0 8px" }, segPill(c.segment)), h("div", { class: "note", text: segNote(c.segment) })),
        scoreCard("Opportunity", c.opportunity, "", "Green and under-served: higher means a stronger case for green lending")),
      h("div", { class: "grid g2" },
        h("div", { class: "card" }, h("h2", { text: "Africa at a glance" }), h("p", { class: "sub", text: "Each square is a country, coloured by its segment. Tap one to open it." }), tileMap(), legend()),
        h("div", { class: "card" }, h("h2", { text: "Green against finance" }), h("p", { class: "sub", text: `${D.n_countries} economies. Top left: green but excluded.` }), regionTabs(dashboard), scatter(), legend())),
      h("div", { class: "grid g2" },
        h("div", { class: "card" }, h("h2", { text: `${c.country}: firms` }), h("p", { class: "sub", text: "Share of formal firms (World Bank Enterprise Surveys)." }),
          h("div", { class: "hbars" },
            hbar("Have a bank account", c.firm_account, "blue"), hbar("Have a bank loan or credit line", c.firm_credit, "gold"), hbar("Use banks to finance investment", c.firm_bank_invest, "gold"),
            hbar("Say finance is a major obstacle", c.finance_constraint, "grey"), hbar("Adopted energy-saving measures", c.energy_mgmt), hbar("Monitor their CO2", c.co2_monitor),
            hbar("Own a generator (not counted as green)", c.generator, "grey"))),
        h("div", { class: "card" }, h("h2", { text: `${c.country}: people and the system` }), h("p", { class: "sub", text: "Adults 15+ (World Bank Global Findex 2025) and the finance system (IMF)." }),
          h("div", { class: "hbars" },
            hbar("Adults with an account", c.adult_account, "blue"), hbar("Adults who borrowed formally", c.adult_borrowed_formally, "gold"), hbar("Adults who saved formally", c.adult_saved_formally),
            hbar("Adults who own a phone", c.adult_phone, "grey"), hbar("Adults who use the internet", c.adult_internet, "grey")),
          h("p", { class: "small muted", style: "margin-top:14px", text: `Bank branches per 100,000 adults: ${fmt(c.branches_per_100k, 1)}. ATMs: ${fmt(c.atms_per_100k, 1)}. Power outages per month: ${fmt(c.outages_month, 1)}.` }),
          c.iso3 === "NGA" ? h("div", { class: "callout gold" }, h("b", { text: "Why Nigerian adults without an account stay out: " }), D.nigeria_barriers.map((b) => `${b.reason.toLowerCase()} (${b.share}%)`).join(", "), h("div", { class: "tiny muted", text: "Global Findex 2025 report, World Bank" })) : null)));
    shell("#/dashboard", content, "Dashboard", "Where green businesses are being left out of finance, and why.");
  }
  function segNote(sg) {
    return { "Green but excluded": "Firms here save resources but rarely get credit. Lend here first.", "Green and served": "Green and already reached by lenders.", "Served, not yet green": "Firms get credit; lenders can reward greener practice.", "Needs inclusion first": "Basic access to finance comes first." }[sg] || "";
  }
  function hbar(label, v, cls) {
    return h("div", { class: `hbar ${cls || ""}` }, h("span", { text: label }), h("div", { class: "t" }, h("i", { style: `width:${v || 0}%` })), h("span", { class: "v", text: pct(v) }));
  }
  function legend() {
    return h("div", { class: "legend" }, Object.entries(SEG).slice(0, 4).map(([k, v]) => h("span", {}, h("i", { style: `background:${v.color}` }), k)));
  }
  function regionTabs(redraw) {
    return h("div", { class: "seg-tabs", role: "tablist", style: "margin-bottom:8px" }, [["ssa", "Sub-Saharan Africa"], ["all", "All economies"]].map(([k, t]) =>
      h("button", { type: "button", class: REGION === k ? "on" : null, onclick: () => { REGION = k; redraw(); } }, t)));
  }

  // Africa as a grid of squares (approximate positions).
  const TILES = { MAR: [0, 2], DZA: [0, 3], TUN: [0, 4], LBY: [0, 5], EGY: [0, 6], CPV: [1, 0], MRT: [1, 1], MLI: [1, 2], NER: [1, 3], TCD: [1, 4], SDN: [1, 5], ERI: [1, 6], DJI: [1, 7],
    SEN: [2, 0], GMB: [2, 1], BFA: [2, 2], BEN: [2, 3], NGA: [2, 4], CAF: [2, 5], SSD: [2, 6], ETH: [2, 7], SOM: [2, 8],
    GNB: [3, 0], GIN: [3, 1], CIV: [3, 2], TGO: [3, 3], CMR: [3, 4], COD: [3, 5], UGA: [3, 6], KEN: [3, 7],
    SLE: [4, 0], LBR: [4, 1], GHA: [4, 2], GNQ: [4, 3], GAB: [4, 4], COG: [4, 5], RWA: [4, 6], TZA: [4, 7], SYC: [4, 9],
    STP: [5, 3], AGO: [5, 4], ZMB: [5, 5], BDI: [5, 6], MWI: [5, 7], COM: [5, 8],
    NAM: [6, 4], BWA: [6, 5], ZWE: [6, 6], MOZ: [6, 7], MDG: [6, 8], MUS: [6, 9], ZAF: [7, 5], LSO: [7, 6], SWZ: [7, 7] };
  function tileMap() {
    const g = h("div", { class: "tiles" });
    for (let r = 0; r < 8; r++) for (let col = 0; col < 12; col++) {
      const iso = Object.keys(TILES).find((k) => TILES[k][0] === r && TILES[k][1] === col);
      if (!iso) { g.append(h("div")); continue; }
      const c = byIso(iso);
      const t = h("div", { class: `tile${c ? "" : " none"}${iso === SEL ? " sel" : ""}`, style: c ? `background:${SEG[c.segment].color}` : null, text: iso, tabindex: c ? "0" : null, role: c ? "button" : null, "aria-label": c ? `${c.country}: ${c.segment}` : `${iso}: no survey in this wave` });
      if (c) {
        t.addEventListener("click", () => { SEL = iso; dashboard(); });
        t.addEventListener("keydown", (e) => { if (e.key === "Enter") { SEL = iso; dashboard(); } });
        t.addEventListener("mousemove", (e) => showTip(e, `<b>${esc(c.country)}</b>${esc(c.segment)}<br>Green ${fmt(c.green_score)}, Finance ${fmt(c.finance_score)}`));
        t.addEventListener("mouseleave", hideTip);
      }
      g.append(t);
    }
    return g;
  }
  function scatter() {
    const W = 520, H = 360, P = { l: 44, r: 12, t: 10, b: 40 };
    const x = (v) => P.l + (v / 100) * (W - P.l - P.r), y = (v) => H - P.b - (v / 100) * (H - P.t - P.b);
    const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Green Score against Finance Score for each economy" });
    svg.append(s("rect", { x: x(0), y: y(100), width: x(50) - x(0), height: y(50) - y(100), fill: "#e8f5e2", rx: 6 }));
    svg.append(s("text", { x: x(2), y: y(97), "font-size": 11, fill: "#167000", "font-weight": 700 }, "Green but excluded"));
    for (const v of [0, 25, 50, 75, 100]) {
      svg.append(s("line", { x1: x(v), x2: x(v), y1: y(0), y2: y(100), stroke: v === 50 ? "#c7dbc3" : "#eef3ec" }));
      svg.append(s("line", { x1: x(0), x2: x(100), y1: y(v), y2: y(v), stroke: v === 50 ? "#c7dbc3" : "#eef3ec" }));
      svg.append(s("text", { x: x(v), y: H - P.b + 16, "text-anchor": "middle", "font-size": 11, fill: "#5b6f62" }, v));
      svg.append(s("text", { x: P.l - 8, y: y(v) + 4, "text-anchor": "end", "font-size": 11, fill: "#5b6f62" }, v));
    }
    svg.append(s("text", { x: (W + P.l) / 2, y: H - 4, "text-anchor": "middle", "font-size": 12, fill: "#2c4334" }, "Finance Score"));
    svg.append(s("text", { x: 12, y: H / 2, "text-anchor": "middle", "font-size": 12, fill: "#2c4334", transform: `rotate(-90 12 ${H / 2})` }, "Green Score"));
    const pts = D.countries.filter((c) => c.green_score !== null && (REGION === "all" || c.ssa));
    for (const c of pts.sort((a, b) => (a.iso3 === SEL) - (b.iso3 === SEL))) {
      const sel = c.iso3 === SEL;
      const dot = s("circle", { cx: x(c.finance_score), cy: y(c.green_score), r: sel ? 8 : 5.5, fill: SEG[c.segment].color, stroke: sel ? "#12271a" : "#fff", "stroke-width": sel ? 2.5 : 1.5, style: "cursor:pointer" });
      dot.addEventListener("mousemove", (e) => showTip(e, `<b>${esc(c.country)}</b>Green ${fmt(c.green_score)}, Finance ${fmt(c.finance_score)}<br>${esc(c.segment)}`));
      dot.addEventListener("mouseleave", hideTip);
      dot.addEventListener("click", () => { SEL = c.iso3; hideTip(); dashboard(); });
      svg.append(dot);
      if (sel) svg.append(s("text", { x: x(c.finance_score) + 11, y: y(c.green_score) + 4, "font-size": 13, "font-weight": 700, fill: "#12271a" }, c.country));
    }
    return svg;
  }

  function wherePage() {
    const list = D.countries.filter((c) => c.segment === "Green but excluded" && (REGION === "all" || c.ssa)).sort((a, b) => b.opportunity - a.opportunity);
    const content = h("div", { class: "grid g2" },
      h("div", { class: "card" }, h("h2", { text: "Where to lend first" }), h("p", { class: "sub", text: "Green but excluded, ranked by opportunity: firms that save resources but rarely get credit." }), regionTabs(wherePage),
        h("div", { class: "rank" }, list.map((c, i) => h("div", { class: "row", tabindex: "0", role: "button", onclick: () => { SEL = c.iso3; location.hash = "#/dashboard"; } },
          h("span", { class: "i", text: String(i + 1) }),
          h("div", {}, h("b", { text: c.country }), h("div", { class: "m", text: `${pct(c.energy_mgmt)} of firms save energy, ${pct(c.firm_credit)} have bank credit (${c.survey_year})` })),
          h("span", { class: "o", text: fmt(c.opportunity) }))))),
      h("div", { class: "grid" },
        h("div", { class: "card" }, h("h2", { text: "What goes with firms getting credit" }), h("p", { class: "sub", text: `The drivers our Finance model relies on most, across ${D.model.n} economies.` }),
          h("div", { class: "hbars" }, D.drivers.slice(0, 8).map((d) => { const max = D.drivers[0].importance; return h("div", { class: `hbar ${d.direction === "more access" ? "" : "gold"}` }, h("span", { text: d.label }), h("div", { class: "t" }, h("i", { style: `width:${(d.importance / max) * 100}%` })), h("span", { class: "v tiny", text: d.direction === "more access" ? "↑ credit" : "↓ credit" })); })),
          h("p", { class: "tiny muted", style: "margin-top:12px", text: "Associations across countries, not proof of cause. Bars show relative importance." })),
        h("div", { class: "card" }, h("h2", { text: "What this means for a lender" }),
          h("ul", { class: "why" },
            h("li", { text: "Firms that invest, are online and have experienced managers already attract credit: ask for these in the field screen." }),
            h("li", { text: "Where branches are few, reach traders through agents and phones, not new branches." }),
            h("li", { text: "Pair credit with green assets: in Nigeria, 86% of firms run generators because the grid fails, so solar and efficient equipment save money and fuel." })))));
    shell("#/where", content, "Where to lend", "The markets where green businesses are being left out, ranked.");
  }

  function methodPage() {
    const content = h("div", { class: "grid g2" },
      h("div", { class: "card" }, h("h2", { text: "The honesty check" }), h("p", { class: "sub", text: "Does a green sign measure a choice, or only the conditions a firm lives in?" }),
        h("div", { class: "scroll" }, h("table", { class: "t" }, h("thead", {}, h("tr", {}, h("th", { text: "Sign" }), h("th", { text: "Conditions explain" }), h("th", { text: "Decision" }))),
          h("tbody", {}, D.honesty.map((x) => h("tr", {}, h("td", { text: x.label }), h("td", { class: "num", text: `R² ${fmt(Math.max(0, x.r2_conditions), 2)}` }), h("td", {}, h("span", { class: x.kept ? "ok" : "no", text: x.kept ? "Kept" : "Removed" }))))))),
        h("p", { class: "small muted", style: "margin-top:12px", text: "Owning a generator is about half explained by power outages, so it measures the grid, not care." })),
      h("div", { class: "card" }, h("h2", { text: "The Finance model" }), h("p", { class: "sub", text: "Gradient-boosted trees, tested on economies it had not seen." }),
        h("div", { class: "grid g2" }, scoreCard("Accuracy gain over guessing", Math.round((1 - D.model.mae / D.model.mae_baseline) * 100), "", `Error ${D.model.mae} points vs ${D.model.mae_baseline}`),
          h("div", { class: "score" }, h("div", { class: "lab", text: "Held-out R²" }), h("b", { text: D.model.r2 }), h("div", { class: "note", text: `Spread ${D.model.r2_sd}, ${D.model.n} economies` }))),
        h("p", { class: "small", style: "margin-top:12px" }, "Finance and green go together: Spearman ", h("b", { text: D.link.rho }), " across ", D.link.n, " economies, ", h("b", { text: D.link.rho_partial }), " after removing power and weather conditions."),
        h("p", { class: "small" }, h("a", { href: "#/data", text: "Every source and every limit" }))),
      h("div", { class: "card span2" }, h("h2", { text: "Reading a POS or bank statement" }), h("p", { class: "sub", text: "For traders with no collateral and no credit history: what their own sales records show." }),
        h("ul", { class: "why" },
          h("li", { text: "The statement is read on the officer's device. It is never uploaded; only the summary is kept." }),
          h("li", { text: "We rebuild the transaction table from the PDF, with or without column headings, and check that the balances add up line by line. If they do not, the statement may have been edited." }),
          h("li", { text: "Clear rules give points: how long the statement covers, how steady money in is, how many days she trades, how much comes from POS or card sales, whether she spends less than she earns, other loans, betting, failed payments and the usual balance." }),
          h("li", { text: "The result is a range, not one number. It is wider when the statement is short. The repayment guide is 8% to 15% of her monthly money in, less what she already repays other lenders." }),
          h("li", { text: "A human officer must approve, decline or ask for more, with a written reason. Their name is saved with the decision." })),
        h("p", { class: "small muted", style: "margin-top:10px", text: "Limit: the rules are not yet tested against real repayment records. A pilot with a lender would let us check and tune them. Until then, treat the range as a guide." })));
    shell("#/method", content, "Method", "How the scores are made, and how far to trust them.");
  }

  // ---------- the field screen ----------
  const QS = [
    { k: "account", q: "Does the business have a bank or mobile money account?", o: [["yes", "Yes"], ["no", "No"]] },
    { k: "phone", q: "Phone", o: [["smart", "Smartphone"], ["basic", "Basic phone"], ["none", "No phone"]] },
    { k: "records", q: "Does the business keep records of sales (book or phone)?", o: [["yes", "Yes"], ["no", "No"]] },
    { k: "invested", q: "Bought equipment or tools in the last year?", o: [["yes", "Yes"], ["no", "No"]] },
    { k: "years", q: "Years in business", o: [["0", "Under 2"], ["2", "2 to 4"], ["5", "5 or more"]] },
    { k: "saves", q: "Saves regularly (bank, mobile money, ajo or esusu)?", o: [["yes", "Yes"], ["no", "No"]] },
    { k: "registered", q: "Registered (CAC or market association)?", o: [["yes", "Yes"], ["no", "No"]] },
    { k: "energy", q: "Took steps to save energy in the last 3 years (efficient bulbs, solar, efficient stove)?", o: [["yes", "Yes"], ["no", "No"]] },
    { k: "tracks", q: "Tracks how much stock spoils or is wasted?", o: [["yes", "Yes"], ["no", "No"]] },
    { k: "waste", q: "How much of what is bought is wasted in a typical month?", o: [["5", "Under 5%"], ["15", "5 to 15%"], ["30", "15 to 30%"], ["31", "Over 30%"]] },
    { k: "reuse", q: "Reuses crates or packaging, or sells or gives away leftovers?", o: [["yes", "Yes"], ["no", "No"]] },
    { k: "generator", q: "Runs a generator?", o: [["yes", "Yes"], ["no", "No"]], note: "Asked for context only. Not scored: our honesty check found it reflects the grid, not care." },
  ];
  function scoreTrader(a) {
    const fin = [], grn = [];
    let F = 0, G = 0;
    const add = (arr, cond, pts, why) => { if (cond) { arr.push([pts, why]); return pts; } return 0; };
    F += add(fin, a.account === "yes", 20, "Has an account");
    F += add(fin, a.phone === "smart", 10, "Smartphone, can be reached and pay digitally");
    F += add(fin, a.phone === "basic", 6, "Has a phone");
    F += add(fin, a.records === "yes", 15, "Keeps sales records");
    F += add(fin, a.invested === "yes", 15, "Invested in equipment (the model's top driver of credit)");
    F += add(fin, a.years === "2", 8, "2 to 4 years in business");
    F += add(fin, a.years === "5", 15, "5 or more years in business");
    F += add(fin, a.saves === "yes", 15, "Saves regularly");
    F += add(fin, a.registered === "yes", 10, "Registered");
    G += add(grn, a.energy === "yes", 30, "Took steps to save energy (a sign that passed the honesty check)");
    G += add(grn, a.tracks === "yes", 20, "Tracks waste (like monitoring emissions, which passed the check)");
    G += add(grn, a.waste === "5", 25, "Wastes under 5% of stock");
    G += add(grn, a.waste === "15", 15, "Wastes 5 to 15% of stock");
    G += add(grn, a.waste === "30", 5, "Wastes 15 to 30% of stock");
    G += add(grn, a.reuse === "yes", 15, "Reuses crates or passes on leftovers");
    if (a.energy === "yes" && a.tracks === "yes") G += add(grn, true, 10, "Saves energy and tracks waste together");
    return { F: Math.min(100, F), G: Math.min(100, G), fin, grn };
  }
  function recommend(r, a) {
    const hiG = r.G >= 50, hiF = r.F >= 50;
    const asset = a.waste === "30" || a.waste === "31" ? "crates and cold storage (a shared cold room or solar freezer)" : a.generator === "yes" ? "a solar system to cut generator fuel" : "efficient equipment";
    if (hiG && !hiF) return ["Priority: green starter loan", `A careful business that lenders usually miss. Offer a small first loan for ${asset}, and help it open an account and keep records so its credit history grows.`];
    if (hiG && hiF) return ["Approve for a green asset loan", `Bankable and already careful. Finance ${asset} at a better rate as a reward for low waste.`];
    if (!hiG && hiF) return ["Lend, with a green condition", `Bankable but wasteful. Lend for ${asset}, tied to cutting waste, and screen again in 6 months.`];
    return ["Inclusion first", "Start with an account, a savings plan and simple records. Screen again in 3 months."];
  }
  // Mama Bisi, the trader in the video: careful with stock, but no account yet.
  const BISI = { account: "no", phone: "basic", records: "no", invested: "no", years: "5", saves: "yes", registered: "no", energy: "yes", tracks: "no", waste: "5", reuse: "yes", generator: "no" };
  // What the officer asks, as said out loud: the script for each language's recording.
  const SAY = {
    account: "Do you have a bank account, or a mobile money account?",
    phone: "Do you have a phone? Is it a smartphone, or a small phone?",
    records: "Do you write down your sales, in a book or on your phone?",
    invested: "In the last year, did you buy any equipment or tools for your business?",
    years: "How many years have you been doing this business?",
    saves: "Do you save money regularly, in a bank, mobile money, ajo or esusu?",
    registered: "Is your business registered, with CAC or with your market association?",
    energy: "In the last three years, did you do anything to save power or fuel, like better bulbs, solar, or a better stove?",
    tracks: "Do you keep track of how much of your goods spoil or get wasted?",
    waste: "In a normal month, how much of what you buy gets wasted? Almost nothing, a little, a good part, or a lot?",
    reuse: "Do you use your crates or bags again, or sell or give away what is left over?",
    generator: "Do you run a generator?",
  };
  // Things an officer can check with their own eyes at the stall.
  const SEEN = { energy: "Energy saving (bulbs, solar, stove)", waste: "Spoiled stock", reuse: "Crates or packaging reused", generator: "Generator" };
  const PROMPTS = () => [...window.GKVoice.CONSENT, ...QS.map((q) => ({ id: `q_${q.k}`, label: q.q, say: SAY[q.k] }))];

  // A small note beside a voice button, gone after a few seconds.
  function flash(after, text) {
    const old = after.parentNode && after.parentNode.querySelector(".vnote");
    if (old) old.remove();
    const n = h("span", { class: "vnote", text });
    after.after(n);
    setTimeout(() => n.remove(), 6000);
  }
  function playButton(promptId, getLang, label) {
    const V = window.GKVoice;
    const b = h("button", { class: "vbtn", type: "button" }, label || "▶ Play");
    b.addEventListener("click", async () => {
      if (b.classList.contains("on")) { V.stopPlaying(); return; }
      const lang = getLang();
      const v = await V.findVoice(lang, promptId);
      if (!v) { flash(b, lang === "en" ? "No recording yet: read it out yourself." : `No ${V.langName(lang)} recording yet. Add it on Our voices.`); return; }
      b.classList.add("on"); b.textContent = "■ Playing";
      await V.play(v.src);
      b.classList.remove("on"); b.textContent = label || "▶ Play";
    });
    return b;
  }
  function recordButton(label, onBlob) {
    const V = window.GKVoice;
    const b = h("button", { class: "vbtn rec", type: "button" }, `● ${label}`);
    let r = null;
    b.addEventListener("click", async () => {
      if (b.disabled) return;
      if (!r) {
        try { r = await V.startRecording(); b.classList.add("on"); b.textContent = "■ Stop recording"; }
        catch (e) { r = null; flash(b, e && e.name === "NotAllowedError" ? "Allow the microphone to record." : (e.message || "Could not record.")); }
        return;
      }
      const blob = await r.stop(); r = null;
      b.classList.remove("on"); b.textContent = "● Record again";
      await onBlob(blob);
      flash(b, `Saved (${blob.seconds || 1} s).`);
    });
    return b;
  }

  function agentPage() {
    const V = window.GKVoice;
    let traderId = V.uid();
    const st = { lang: store.get("gk_lang", "en"), A: null, B: null, seen: {}, n: 0 };
    const lang = () => st.lang;
    const me = session();
    const recCount = h("span", { class: "chip" });
    const showCount = () => { recCount.textContent = st.n ? `${st.n} recording${st.n === 1 ? "" : "s"} saved for the office` : "No recordings yet"; };

    // 1. Her language and her permission.
    const langSel = h("select", { class: "in" }, V.LANGS.map((l) => h("option", { value: l.id, text: l.name, selected: l.id === st.lang ? true : null })));
    langSel.addEventListener("change", () => { st.lang = langSel.value; store.set("gk_lang", st.lang); });
    const saveRec = async (blob, extra) => {
      await V.addRecording(Object.assign({ traderId, lang: st.lang, blob, seconds: blob.seconds || 1, training: st.B === "yes", officer: me.name }, extra));
      st.n++; showCount();
    };
    const consentRow = (key, promptId, title) => {
      const state = h("span", { class: "chip" }, "Waiting for her answer");
      const yes = h("button", { class: "tap yes", type: "button", "aria-label": "Yes, tapped by her" }, "✓");
      const no = h("button", { class: "tap no", type: "button", "aria-label": "No, tapped by her" }, "✕");
      const rec = recordButton("Record her spoken answer", (blob) => saveRec(blob, { kind: promptId, tap: st[key] }));
      rec.hidden = true;
      const set = (v) => {
        st[key] = v;
        yes.classList.toggle("on", v === "yes"); no.classList.toggle("on", v === "no");
        state.textContent = v === "yes" ? "She tapped yes" : "She tapped no";
        state.className = `chip ${v === "yes" ? "ok" : "bad"}`;
        rec.hidden = !(st.A === "yes");
        if (key === "B") V.forTrader(traderId).then((rs) => rs.forEach((r) => V.updateRecording(r.id, { training: v === "yes" })));
        sync();
      };
      yes.addEventListener("click", () => set("yes")); no.addEventListener("click", () => set("no"));
      return h("div", { class: "consent-row" },
        h("div", { class: "ct" }, h("b", { text: title }), playButton(promptId, lang)),
        h("div", { class: "taps" }, yes, no, state), rec);
    };
    const rowA = consentRow("A", "consent_a", "May we record her answers?");
    const rowB = consentRow("B", "consent_b", "May we use her voice to teach the app her language?");
    const consent = h("div", { class: "card consent" },
      h("h2", { text: "1. Her language and permission" }),
      h("p", { class: "sub", text: "Choose the language she understands. Play each message, then let her tap the tick or the cross herself. If she agrees to recording, record what she says so the office can confirm it." }),
      h("label", { class: "f" }, "Her language", langSel),
      h("div", { class: "consent-row" }, h("div", { class: "ct" }, h("b", { text: "Greeting" }), playButton("consent_intro", lang))),
      rowA, rowB);

    // 2. The questions, each with play, record and (where it can be seen) "I saw it".
    const qRec = [];
    const form = h("form", { class: "grid", style: "gap:10px" },
      h("label", { class: "f" }, "Trader's name", h("input", { class: "in", name: "name", value: "Mama Bisi", required: true })),
      h("div", { class: "grid g2", style: "gap:10px" },
        h("label", { class: "f" }, "Business", h("select", { class: "in", name: "type" }, ["Food trader", "Farmer", "Food processor", "Tailor", "Shop owner", "Artisan", "Other"].map((t) => h("option", { text: t })))),
        h("label", { class: "f" }, "Market or LGA", h("input", { class: "in", name: "place", value: "Mile 12, Lagos" }))),
      QS.map((q) => {
        const rec = recordButton("Record her answer", (blob) => saveRec(blob, { kind: "answer", q: q.k }));
        qRec.push(rec);
        const seen = SEEN[q.k] ? h("label", { class: "seen" }, h("input", { type: "checkbox", onchange: (e) => { st.seen[q.k] = e.target.checked; draw(); } }), "I saw this myself") : null;
        return h("fieldset", { class: "q" }, h("legend", { text: q.q }),
          h("div", { class: "vbtns" }, playButton(`q_${q.k}`, lang), rec, seen),
          h("div", { class: "opts" }, q.o.map(([v, t]) => h("label", {}, h("input", { type: "radio", name: q.k, value: v, checked: BISI[q.k] === v ? true : null }), t))),
          q.note ? h("div", { class: "tiny muted", style: "margin-top:6px", text: q.note }) : null);
      }),
      h("div", { class: "vbtns", style: "margin-top:4px" }, playButton("thanks", lang, "▶ Play the thank-you"), recCount));
    const recNote = h("p", { class: "tiny muted" });
    function sync() {
      const ok = st.A === "yes";
      qRec.forEach((b) => { b.disabled = !ok; b.title = ok ? "" : "Only after she taps yes to recording"; });
      rowA.lastChild.hidden = !ok; rowB.lastChild.hidden = !ok;
      recNote.textContent = st.A === "no" ? "She said no to recording: tap her answers only. Nothing she says is recorded." : st.A === "yes" ? (st.B === "yes" ? "Recording on. She agreed to help teach the app her language." : "Recording on, for her loan only. Her voice will not be used to teach the app.") : "Recording starts only after she taps yes to the first permission.";
    }
    form.prepend(recNote);

    const out = h("div", {});
    const draw = () => {
      const a = Object.fromEntries(new FormData(form)); const r = scoreTrader(a); const [title, text] = recommend(r, a);
      const seen = Object.keys(st.seen).filter((k) => st.seen[k]).map((k) => SEEN[k]);
      out.replaceChildren(h("h2", { text: a.name ? `${a.name}${a.place ? `, ${a.place}` : ""}` : "The trader" }), h("p", { class: "sub", text: `${a.type}. Spoke ${V.langName(st.lang)}.` }),
        h("div", { class: "scores" }, scoreCard("Green Score", r.G), scoreCard("Finance readiness", r.F, "fin")),
        h("div", { class: "reco" }, h("b", { text: title }), text),
        h("h3", { style: "margin-top:16px", text: "Why" }),
        h("ul", { class: "why" }, [...r.grn, ...r.fin].map(([p, w]) => h("li", { text: `+${p}: ${w}` }))),
        h("p", { class: "small", style: "margin-top:10px" }, h("b", { text: "Seen by the officer: " }), seen.length ? seen.join(", ") : "nothing checked yet (her word only)"),
        h("p", { class: "tiny muted", style: "margin-top:12px", text: "A first screen for a loan officer, built from the model's findings. Not a credit decision. Gender, age, religion and ethnicity are never asked or scored." }));
    };
    // The save button lives outside the redrawn part, so a tap right after typing is never lost.
    const saveBtn = h("button", { class: "btn leaf small", type: "button", onclick: () => {
      const a = Object.fromEntries(new FormData(form)); const r = scoreTrader(a); const [title] = recommend(r, a);
      save(a, r, title, Object.keys(st.seen).filter((k) => st.seen[k]).map((k) => SEEN[k]));
    } }, "Save screening");
    // Every saved screening goes into one list; these download everyone screened so far, as one file.
    const stamp = () => new Date().toISOString().slice(0, 10);
    const dlNote = h("p", { class: "tiny muted", style: "margin-top:8px" });
    const dl = (kind) => {
      const l = store.get("gk_screens", []);
      if (!l.length) { dlNote.textContent = "Save a screening first. Every saved trader is added to the download."; return; }
      if (kind === "csv") window.GKExport.save(`greenkudi-traders-${stamp()}.csv`, tradersCSV(l));
      else window.GKExport.save(`greenkudi-traders-${stamp()}.pdf`, tradersPDF(l));
      dlNote.textContent = `Downloaded ${l.length} trader${l.length === 1 ? "" : "s"} in one file. Each new screening you save is added; download again for the updated file.`;
    };
    const result = h("div", { class: "card result" }, out,
      h("div", { class: "btns", style: "margin-top:12px" }, saveBtn,
        h("button", { class: "btn ghost small", type: "button", onclick: () => dl("csv") }, "Download all (CSV)"),
        h("button", { class: "btn ghost small", type: "button", onclick: () => dl("pdf") }, "Download all (PDF)")),
      dlNote);
    const saved = h("div", {});
    const save = async (a, r, title, seen) => {
      const l = store.get("gk_screens", []);
      const answers = Object.fromEntries(QS.map((q) => [q.k, a[q.k] || ""]));
      l.unshift({ id: traderId, name: a.name || "Trader", place: a.place, type: a.type, G: r.G, F: r.F, title, lang: st.lang, consentA: st.A, consentB: st.B, seen, recordings: st.n, officer: me.name, at: new Date().toISOString(), answers });
      store.set("gk_screens", l.slice(0, 500));
      (await V.forTrader(traderId)).forEach((x) => V.updateRecording(x.id, { traderName: a.name || "Trader" }));
      sessionStorage.setItem("gk_stmt_next", traderId);
      agentPage();
    };
    const listSaved = () => { const l = store.get("gk_screens", []); saved.replaceChildren(l.length ? h("div", { class: "card", style: "margin-top:16px" }, h("h2", { text: "Recent screenings" }), h("p", { class: "sub" }, "Kept in this browser. Compare, decide and download them on the ", h("a", { href: "#/traders", text: "Traders page" }), ". Recordings wait on the To translate page."),
      h("div", { class: "btns", style: "margin:6px 0 10px" },
        h("button", { class: "btn leaf small", type: "button", onclick: () => window.GKExport.save(`greenkudi-traders-${new Date().toISOString().slice(0, 10)}.csv`, tradersCSV(store.get("gk_screens", []))) }, "Download all (CSV)"),
        h("button", { class: "btn ghost small", type: "button", onclick: () => window.GKExport.save(`greenkudi-traders-${new Date().toISOString().slice(0, 10)}.pdf`, tradersPDF(store.get("gk_screens", []))) }, "Download all (PDF)")),
      h("div", { class: "scroll" }, h("table", { class: "t" }, h("thead", {}, h("tr", {}, ["Trader", "Language", "Green", "Finance", "Recordings", "Recommendation"].map((t) => h("th", { text: t })))),
        h("tbody", {}, l.map((x) => h("tr", {}, h("td", { text: `${x.name}${x.place ? `, ${x.place}` : ""}` }), h("td", { text: x.lang ? V.langName(x.lang) : "English" }), h("td", { class: "num", text: x.G }), h("td", { class: "num", text: x.F }), h("td", { class: "num", text: x.recordings || 0 }), h("td", { text: x.title }))))))) : ""); };
    form.addEventListener("input", draw); form.addEventListener("change", draw);
    const content = h("div", {}, consent, h("div", { class: "agent", style: "margin-top:16px" }, h("div", { class: "card" }, h("h2", { text: "2. Ask the questions" }), h("p", { class: "sub", text: "Play each question in her language, or ask it yourself. Tap her answers; she can point at them. The scores update as you go." }), form), result), saved);
    const nextId = sessionStorage.getItem("gk_stmt_next");
    if (nextId) {
      sessionStorage.removeItem("gk_stmt_next");
      const who = store.get("gk_screens", []).find((t) => t.id === nextId);
      if (who) content.prepend(h("div", { class: "card nextstep", style: "margin-bottom:16px" }, h("b", { text: `${who.name} is saved.` }), " Does she have a POS or bank statement? ",
        h("a", { href: "#/statements", onclick: () => sessionStorage.setItem("gk_stmt_for", who.id), text: "Read her statement" }), " to add a risk range from her real sales."));
    }
    shell("#/agent", content, "Field screen", "For loan officers and field agents: talk to a trader in her language and score her in a few minutes.");
    sync(); showCount(); draw(); listSaved();
  }

  // ---------- statements: read a POS or bank statement, give a fair risk range, the officer signs off ----------
  function statementsPage() {
    const S = window.GKStatement, me = session();
    const N = S.naira;
    const st = { file: null, result: null, used: null, error: "", busy: false, decision: null };
    const screens = () => store.get("gk_screens", []);
    const pick = h("select", { class: "in" },
      h("option", { value: "", text: "Someone not screened yet" }),
      screens().map((x) => h("option", { value: x.id, text: `${x.name}${x.place ? `, ${x.place}` : ""}` })));
    const want = sessionStorage.getItem("gk_stmt_for");
    if (want) { pick.value = want; sessionStorage.removeItem("gk_stmt_for"); }
    const newName = h("input", { class: "in", placeholder: "Trader's name", value: "" });
    const nameRow = h("label", { class: "f" }, "Trader's name", newName);
    const syncPick = () => { nameRow.hidden = !!pick.value; };
    pick.addEventListener("change", () => { syncPick(); draw(); });
    const fileIn = h("input", { type: "file", accept: ".pdf,.csv,application/pdf,text/csv", class: "in" });
    const status = h("p", { class: "small muted", style: "margin-top:8px" });
    const out = h("div", {});

    async function run(getData, label) {
      st.busy = true; st.error = ""; st.result = null; st.decision = null; status.textContent = `Reading ${label}…`; draw();
      try {
        const r = await getData();
        st.result = S.analyse(r.txns, { source: r.source, pages: r.pages });
        st.used = r.used; st.file = label;
        status.textContent = `Read ${st.result.count} transactions from ${label}${r.pages ? ` (${r.pages} page${r.pages === 1 ? "" : "s"})` : ""}.`;
      } catch (e) {
        st.error = (e && e.message) || "We could not read this file.";
        status.textContent = "";
      }
      st.busy = false; draw();
    }
    fileIn.addEventListener("change", () => { const f = fileIn.files && fileIn.files[0]; if (f) run(() => S.readFile(f), f.name); });
    const example = () => run(async () => S.readCSVText(S.exampleCSV()), "the example statement (made up: a food trader with a POS, 6 months)");

    const who = () => { const x = screens().find((t) => t.id === pick.value); return x || null; };
    const box = (label, value, note) => h("div", { class: "score" }, h("div", { class: "lab", text: label }), h("b", { class: "stv", text: value }), note ? h("div", { class: "note", text: note }) : null);
    const bandCls = (b) => (b === "Lower risk" ? "ok" : b === "Higher risk" || b === "Check the statement first" ? "bad" : b === "Medium risk" ? "gold" : "");

    function draw() {
      const r = st.result, x = who();
      if (st.error) { out.replaceChildren(h("div", { class: "card" }, h("h2", { text: "We could not read this statement" }), h("p", { text: st.error }), h("p", { class: "small muted", text: "Best: the PDF the bank or POS app sends by email, or a CSV export. Photos and scans cannot be read yet." }))); return; }
      if (!r) { out.replaceChildren(); return; }
      const signOff = h("div", { class: "card", style: "margin-top:14px" });
      const note = h("textarea", { class: "in", rows: "3", placeholder: "Your reason, in a sentence or two. Required." });
      const msg = h("p", { class: "small", style: "margin-top:8px" });
      const decide = (status) => {
        if (!note.value.trim()) { msg.textContent = "Write your reason first. Every decision needs a human reason."; msg.className = "small bad"; return; }
        const name = x ? x.name : (newName.value.trim() || "Trader");
        const rec = { id: `st-${Date.now().toString(36)}`, traderId: x ? x.id : null, name, place: x ? x.place : "", file: st.file,
          summary: Object.assign({}, r, { factors: r.factors }),
          decision: { status, note: note.value.trim(), by: me.name || "Officer", org: me.org || "", at: new Date().toISOString() } };
        const all = store.get("gk_statements", []); all.unshift(rec); store.set("gk_statements", all.slice(0, 300));
        if (x) { const l = screens(); const t = l.find((y) => y.id === x.id); if (t) { t.statement = { band: r.band, low: r.low, high: r.high, score: r.score, enough: r.enough, monthlyIn: r.monthlyIn, repayLow: r.repayLow, repayHigh: r.repayHigh, from: r.from, to: r.to, decision: rec.decision }; store.set("gk_screens", l); } }
        st.decision = rec.decision; draw(); listRecent();
      };
      if (st.decision) {
        signOff.append(h("h2", { text: "Signed off" }), h("p", {}, h("span", { class: `chip ${st.decision.status === "approve" ? "ok" : st.decision.status === "decline" ? "bad" : "gold"}`, text: SIGN[st.decision.status] }), ` by ${st.decision.by}, ${new Date(st.decision.at).toLocaleString("en-GB")}.`), h("p", { class: "small", text: `Reason: ${st.decision.note}` }),
          x ? h("p", { class: "small" }, "Saved on her record. See it on the ", h("a", { href: "#/traders", text: "Traders page" }), ".") : null);
      } else {
        signOff.append(h("h2", { text: "Your decision" }), h("p", { class: "sub", text: "GreenKudi only gives a range. You decide, and your name and reason are saved with it." }),
          h("label", { class: "f" }, "Reason", note),
          h("div", { class: "btns", style: "margin-top:10px" },
            h("button", { class: "btn leaf small", type: "button", onclick: () => decide("approve") }, "Approve"),
            h("button", { class: "btn ghost small", type: "button", onclick: () => decide("more") }, "Ask for more documents"),
            h("button", { class: "btn ghost small", type: "button", onclick: () => decide("decline") }, "Decline")), msg);
      }
      out.replaceChildren(
        h("div", { class: "card result stresult" },
          h("div", { class: "trhead" }, h("h2", { text: x ? x.name : (newName.value.trim() || "This trader") }), h("span", { class: `chip ${bandCls(r.band)}`, text: r.band })),
          h("p", { class: "sub", text: `${r.from} to ${r.to} (${r.months} months, ${r.count} transactions). Read from ${r.source}.` }),
          h("div", { class: "reco" }, h("b", { text: r.enough ? `Risk score ${r.low} to ${r.high} out of 100` : r.doubtful ? "Check the statement first" : "Not enough to judge yet" }),
            r.enough ? `Higher is safer. The range is wider when the statement is short. She could likely repay about ${N(r.repayLow)} to ${N(r.repayHigh)} a month${r.monthlyLoan ? ", after what she already pays other lenders" : ""}.` : r.doubtful ? "The balances on this statement do not add up, so it may have been edited. Get the statement straight from the bank or POS app (for example, sent to your email) and read it again." : "Ask for at least one full month, and ideally 3 to 6 months, of statements."),
          h("div", { class: "grid g3 stboxes", style: "gap:10px;margin-top:12px" },
            box("Money in, a month", N(r.monthlyIn)), box("Money out, a month", N(r.monthlyOut)),
            box("Days with sales", `${r.activeDays}%`),
            box("From POS or card", `${r.posShare}%`),
            box("Other loans, a month", r.monthlyLoan ? N(r.monthlyLoan) : "None seen"),
            box("Balances add up", r.balancesAddUp === null ? "No balances" : `${r.balancesAddUp}% of lines`, r.balancesAddUp !== null && r.balancesAddUp < 80 ? "Check the statement is real" : null)),
          h("h3", { style: "margin-top:16px", text: "Why" }),
          h("ul", { class: "why stwhy" }, r.factors.map((f) => h("li", { class: f.kind }, h("b", { text: f.p > 0 ? `+${f.p}` : f.p < 0 ? `${f.p}` : "note" }), ` ${f.why}`))),
          x ? h("div", { class: "stalso" }, h("h3", { text: "With her field screen" }),
            h("div", { class: "scores" }, scoreCard("Green Score", x.G), scoreCard("Finance readiness", x.F, "fin")),
            h("p", { class: "small", text: `Field screen: ${x.title}.` })) : null,
          h("p", { class: "tiny muted", style: "margin-top:12px", text: "Read on this device: the statement was not uploaded anywhere, and only this summary is kept. These are clear rules, not yet tested against real repayment records, so this is a guide for the officer, not a credit decision. Gender, age, religion and ethnicity are never used." })),
        signOff);
    }

    const recent = h("div", {});
    function listRecent() {
      const l = store.get("gk_statements", []);
      recent.replaceChildren(l.length ? h("div", { class: "card", style: "margin-top:16px" }, h("h2", { text: "Recent statement checks" }),
        h("div", { class: "scroll" }, h("table", { class: "t" }, h("thead", {}, h("tr", {}, ["Trader", "Period", "Range", "Money in, a month", "Decision", "By"].map((t) => h("th", { text: t })))),
          h("tbody", {}, l.map((s) => h("tr", {}, h("td", { text: s.name }), h("td", { text: `${s.summary.from} to ${s.summary.to}` }), h("td", { text: s.summary.enough ? `${s.summary.band}, ${s.summary.low} to ${s.summary.high}` : s.summary.band }),
            h("td", { class: "num", text: N(s.summary.monthlyIn) }), h("td", { text: SIGN[s.decision.status] }), h("td", { text: s.decision.by }))))))) : "");
    }

    const intro = h("div", { class: "card" },
      h("h2", { text: "Read her POS or bank statement" }),
      h("p", { class: "sub", text: "Many traders have no collateral and no credit history, but their POS and bank statements show how their business really runs. Add one and GreenKudi turns it into a fair risk range, with every reason shown." }),
      h("div", { class: "grid g2", style: "gap:10px;align-items:end" }, h("label", { class: "f" }, "Whose statement", pick), nameRow),
      h("label", { class: "f", style: "margin-top:10px" }, "Statement (PDF or CSV, ideally 3 to 6 months)", fileIn),
      h("div", { class: "btns", style: "margin-top:10px" }, h("button", { class: "btn ghost small", type: "button", onclick: example }, "Try the example statement")),
      status,
      h("p", { class: "tiny muted", text: "Works with most Nigerian bank and POS statements (OPay, Moniepoint, PalmPay and the banks), with or without column headings. The file stays on this device." }));
    shell("#/statements", h("div", {}, intro, h("div", { style: "margin-top:16px" }, out), recent), "Statements", "Turn a trader's POS or bank statement into a fair, explainable risk range. A human officer signs off every decision.");
    syncPick(); listRecent();
  }
  const SIGN = { approve: "Approved", decline: "Declined", more: "Asked for more documents" };

  // ---------- traders: every respondent, their answers and scores; compare, decide, download ----------
  const ansLabel = (k, v) => { const q = QS.find((x) => x.k === k); const o = q && q.o.find(([val]) => val === v); return o ? o[1] : v ? v : "Not recorded"; };
  const DECISIONS = { fund: "Fund", decline: "Decline", later: "Screen again later" };
  const statementText = (x) => { const t = x.statement; if (!t) return "Not read"; const r = t.enough ? `${t.band}, ${t.low} to ${t.high}` : t.band || "Not enough to judge"; return t.decision ? `${r}; ${SIGN[t.decision.status]} by ${t.decision.by}` : r; };
  const decisionText = (x) => x.decision ? `${DECISIONS[x.decision.status]} (${x.decision.by}, ${new Date(x.decision.at).toLocaleDateString("en-GB")})` : "Not decided";
  const EXAMPLES = [
    { name: "Mama Bisi (example)", place: "Mile 12, Lagos", type: "Food trader", lang: "yo", answers: BISI },
    { name: "Mama Ngozi (example)", place: "Mile 12, Lagos", type: "Food trader", lang: "ig", answers: { account: "yes", phone: "smart", records: "yes", invested: "yes", years: "5", saves: "yes", registered: "yes", energy: "yes", tracks: "yes", waste: "15", reuse: "yes", generator: "yes" } },
    { name: "Baba Musa (example)", place: "Mile 12, Lagos", type: "Food trader", lang: "ha", answers: { account: "no", phone: "basic", records: "no", invested: "no", years: "2", saves: "no", registered: "no", energy: "no", tracks: "no", waste: "31", reuse: "no", generator: "yes" } },
  ];
  function tradersCSV(list) {
    const head = ["Screened on", "Trader", "Business", "Market or LGA", "Language", "Officer", "Green Score", "Finance readiness", "Recommendation", "Decision", "Permission to record", "Permission to teach the app", "Seen by the officer", "Recordings", "Statement risk range", "Statement money in a month", "Statement repayment guide a month", ...QS.map((q) => q.q)];
    const rows = list.map((x) => [new Date(x.at).toLocaleString("en-GB"), x.name, x.type, x.place, window.GKVoice.langName(x.lang || "en"), x.officer || "", x.G, x.F, x.title, decisionText(x),
      x.consentA || "not asked", x.consentB || "not asked", (x.seen || []).join("; "), x.recordings || 0, statementText(x), x.statement ? x.statement.monthlyIn : "", x.statement && x.statement.enough ? `${x.statement.repayLow} to ${x.statement.repayHigh}` : "", ...QS.map((q) => x.answers ? ansLabel(q.k, x.answers[q.k]) : "Not recorded")]);
    return window.GKExport.csv([head, ...rows]);
  }
  function tradersPDF(list) {
    const P = window.GKExport.pdfDoc();
    P.text("GreenKudi screening report", { size: 20, bold: true, color: "#0b3b12" });
    P.text(`${list.length} trader${list.length === 1 ? "" : "s"}. Made ${new Date().toLocaleString("en-GB")} by ${session().name || "GreenKudi"}.`, { size: 10, color: "#5b6f62" });
    P.gap(6);
    P.row(["Trader", "Market", "Green", "Finance", "Recommendation", "Decision"], { bold: true, widths: [110, 85, 45, 50, 120, 89.28] });
    list.forEach((x) => P.row([x.name, x.place || "", String(x.G), String(x.F), x.title, decisionText(x)], { widths: [110, 85, 45, 50, 120, 89.28] }));
    list.forEach((x) => {
      P.newPage();
      P.text(x.name, { size: 16, bold: true, color: "#0b3b12" });
      P.text(`${x.type || ""}, ${x.place || ""}. Spoke ${window.GKVoice.langName(x.lang || "en")}. Screened ${new Date(x.at).toLocaleString("en-GB")}${x.officer ? ` by ${x.officer}` : ""}.`, { size: 10, color: "#5b6f62" });
      P.gap(4);
      P.bar("Green Score", x.G, "#23a201");
      P.bar("Finance readiness", x.F, "#b8872a");
      P.gap(6);
      P.text(x.title, { size: 11.5, bold: true });
      P.text(`Decision: ${decisionText(x)}`, { size: 10 });
      if (x.statement) P.text(`Statement (${x.statement.from} to ${x.statement.to}): ${statementText(x)}. Money in about N${Number(x.statement.monthlyIn).toLocaleString("en-NG")} a month.${x.statement.enough ? ` Could likely repay N${Number(x.statement.repayLow).toLocaleString("en-NG")} to N${Number(x.statement.repayHigh).toLocaleString("en-NG")} a month.` : ""}`, { size: 10 });
      P.text(`Permissions: record her answers: ${x.consentA || "not asked"}; teach the app her language: ${x.consentB || "not asked"}. Recordings: ${x.recordings || 0}.`, { size: 10 });
      P.text(`Seen by the officer: ${(x.seen || []).length ? x.seen.join(", ") : "nothing checked (her word only)"}`, { size: 10 });
      P.rule();
      P.row(["Question", "Her answer"], { bold: true, widths: [330, 169.28] });
      QS.forEach((q) => P.row([q.q, x.answers ? ansLabel(q.k, x.answers[q.k]) : "Not recorded"], { widths: [330, 169.28] }));
      P.gap(10);
      P.text("A first screen for a loan officer, built from the model's findings. Not a credit decision. Gender, age, religion and ethnicity are never asked or scored.", { size: 8.5, color: "#5b6f62" });
    });
    return P.blob("GreenKudi screening report");
  }

  function tradersPage() {
    const V = window.GKVoice, X = window.GKExport, me = session();
    let sort = store.get("gk_tsort", "G"), market = "all", picked = new Set(), open = null;
    const content = h("div", {});
    const stamp = () => new Date().toISOString().slice(0, 10);
    function list() { return store.get("gk_screens", []); }
    function setList(l) { store.set("gk_screens", l); }
    function decide(id, status) { const l = list(); const x = l.find((t) => t.id === id); if (x) { x.decision = { status, by: me.name || "Lender", at: new Date().toISOString() }; setList(l); } draw(); }
    function addExamples() {
      const l = list();
      EXAMPLES.forEach((e, i) => {
        if (l.some((x) => x.name === e.name)) return;
        const r = scoreTrader(e.answers); const [title] = recommend(r, e.answers);
        l.push({ id: `example-${i}`, name: e.name, place: e.place, type: e.type, lang: e.lang, G: r.G, F: r.F, title, answers: e.answers, consentA: null, consentB: null, seen: [], recordings: 0, officer: "Example data", at: new Date(Date.now() - (i + 1) * 3600e3).toISOString() });
      });
      setList(l); draw();
    }
    function card(x) {
      const isOpen = open === x.id;
      const pick = h("input", { type: "checkbox", "aria-label": `Compare ${x.name}`, checked: picked.has(x.id) ? true : null, onchange: (e) => { e.target.checked ? picked.add(x.id) : picked.delete(x.id); draw(); } });
      return h("div", { class: "card trader" },
        h("div", { class: "trtop" },
          h("label", { class: "pick" }, pick),
          h("button", { class: "trname", type: "button", "aria-expanded": isOpen ? "true" : "false", onclick: () => { open = isOpen ? null : x.id; draw(); } },
            h("b", { text: x.name }), h("span", { class: "muted small", text: `${x.type || ""}${x.place ? `, ${x.place}` : ""}. ${V.langName(x.lang || "en")}.` })),
          h("div", { class: "trscores" }, h("span", { class: "chip ok", text: `Green ${x.G}` }), h("span", { class: "chip gold", text: `Finance ${x.F}` }))),
        h("p", { class: "small", style: "margin:8px 0 0" }, h("b", { text: x.title }), x.decision ? h("span", { class: `chip ${x.decision.status === "fund" ? "ok" : x.decision.status === "decline" ? "bad" : ""}`, style: "margin-left:8px", text: decisionText(x) }) : null),
        x.statement ? h("p", { class: "small", style: "margin:6px 0 0" }, h("span", { class: `chip ${x.statement.band === "Lower risk" ? "ok" : x.statement.band === "Higher risk" ? "bad" : "gold"}`, text: `Statement: ${statementText(x)}` })) : null,
        isOpen ? h("div", { class: "trdetail" },
          h("table", { class: "t" }, h("tbody", {}, QS.map((q) => h("tr", {}, h("td", { text: q.q }), h("td", { class: "ans", text: x.answers ? ansLabel(q.k, x.answers[q.k]) : "Not recorded" }))))),
          h("p", { class: "tiny muted", style: "margin-top:8px", text: `Permissions: record ${x.consentA || "not asked"}, teach the app ${x.consentB || "not asked"}. Recordings: ${x.recordings || 0}. Seen by the officer: ${(x.seen || []).length ? x.seen.join(", ") : "nothing checked"}. Screened ${new Date(x.at).toLocaleString("en-GB")}${x.officer ? ` by ${x.officer}` : ""}.` }),
          h("div", { class: "btns", style: "margin-top:10px" },
            h("button", { class: "btn leaf small", type: "button", onclick: () => decide(x.id, "fund") }, "Fund"),
            h("button", { class: "btn ghost small", type: "button", onclick: () => decide(x.id, "later") }, "Screen again later"),
            h("button", { class: "btn ghost small", type: "button", onclick: () => decide(x.id, "decline") }, "Decline"),
            h("button", { class: "btn ghost small", type: "button", onclick: () => { sessionStorage.setItem("gk_stmt_for", x.id); location.hash = "#/statements"; } }, x.statement ? "Read a new statement" : "Read her statement"),
            h("button", { class: "btn ghost small", type: "button", onclick: () => X.save(`greenkudi-${x.name.replace(/[^A-Za-z0-9]+/g, "-")}-${stamp()}.pdf`, tradersPDF([x])) }, "Download PDF"))) : null);
    }
    function compare(sel) {
      if (sel.length < 2) return null;
      return h("div", { class: "card", style: "margin-bottom:14px" }, h("h2", { text: "Side by side" }),
        h("div", { class: "scroll" }, h("table", { class: "t cmp" },
          h("thead", {}, h("tr", {}, h("th", { text: "" }), sel.map((x) => h("th", { text: x.name })))),
          h("tbody", {},
            h("tr", { class: "hl" }, h("td", { text: "Green Score" }), sel.map((x) => h("td", { class: "num", text: x.G }))),
            h("tr", { class: "hl" }, h("td", { text: "Finance readiness" }), sel.map((x) => h("td", { class: "num", text: x.F }))),
            h("tr", {}, h("td", { text: "Recommendation" }), sel.map((x) => h("td", { text: x.title }))),
            QS.map((q) => h("tr", {}, h("td", { text: q.q }), sel.map((x) => h("td", { text: x.answers ? ansLabel(q.k, x.answers[q.k]) : "Not recorded" })))),
            h("tr", {}, h("td", { text: "Seen by the officer" }), sel.map((x) => h("td", { text: (x.seen || []).join(", ") || "Nothing checked" })))))),
        h("div", { class: "btns", style: "margin-top:10px" },
          h("button", { class: "btn ghost small", type: "button", onclick: () => X.save(`greenkudi-compare-${stamp()}.pdf`, tradersPDF(sel)) }, "Download these as PDF"),
          h("button", { class: "btn ghost small", type: "button", onclick: () => { picked.clear(); draw(); } }, "Clear")));
    }
    function draw() {
      const all = list();
      const markets = [...new Set(all.map((x) => x.place).filter(Boolean))].sort();
      let shown = all.filter((x) => market === "all" || x.place === market);
      const by = { G: (a, b) => b.G - a.G || b.F - a.F, F: (a, b) => b.F - a.F || b.G - a.G, date: (a, b) => (a.at < b.at ? 1 : -1), name: (a, b) => a.name.localeCompare(b.name) };
      shown = shown.slice().sort(by[sort] || by.G);
      const sel = all.filter((x) => picked.has(x.id));
      const counts = { all: shown.length, fund: shown.filter((x) => x.decision && x.decision.status === "fund").length, prio: shown.filter((x) => /Priority/.test(x.title)).length };
      const sortSel = h("select", { class: "in" }, [["G", "Green Score, highest first"], ["F", "Finance readiness, highest first"], ["date", "Newest first"], ["name", "Name, A to Z"]].map(([v, t]) => h("option", { value: v, text: t, selected: v === sort ? true : null })));
      sortSel.addEventListener("change", () => { sort = sortSel.value; store.set("gk_tsort", sort); draw(); });
      const mkSel = h("select", { class: "in" }, h("option", { value: "all", text: "All markets" }), markets.map((m) => h("option", { value: m, text: m, selected: m === market ? true : null })));
      mkSel.addEventListener("change", () => { market = mkSel.value; draw(); });
      content.replaceChildren(
        h("div", { class: "card", style: "margin-bottom:14px" },
          h("div", { class: "grid g3", style: "gap:10px;align-items:end" }, h("label", { class: "f" }, "Market", mkSel), h("label", { class: "f" }, "Sort by", sortSel),
            h("div", { class: "btns" },
              h("button", { class: "btn leaf small", type: "button", disabled: shown.length ? null : true, onclick: () => X.save(`greenkudi-traders-${stamp()}.csv`, tradersCSV(shown)) }, "Download CSV"),
              h("button", { class: "btn ghost small", type: "button", disabled: shown.length ? null : true, onclick: () => X.save(`greenkudi-traders-${stamp()}.pdf`, tradersPDF(shown)) }, "Download PDF"))),
          h("p", { class: "small muted", style: "margin-top:10px", text: `${counts.all} trader${counts.all === 1 ? "" : "s"} screened, ${counts.prio} marked priority, ${counts.fund} funded. Tick two or three to compare them side by side.` })),
        compare(sel) || "",
        shown.length ? h("div", { class: "grid", style: "gap:10px" }, shown.map(card))
          : h("div", { class: "card" }, h("p", { text: "No traders yet. Screen traders on the Field screen and they appear here." }),
            h("div", { class: "btns" }, h("a", { class: "btn leaf small", href: "#/agent", text: "Open the field screen" }), h("button", { class: "btn ghost small", type: "button", onclick: addExamples }, "Add three example traders"))),
        h("p", { class: "tiny muted", style: "margin-top:12px", text: "Prototype: screenings are kept in this browser. A shared, encrypted database for every officer is the next step. The score is a first screen, not a credit decision." }));
    }
    shell("#/traders", content, "Traders", "Everyone you have screened, with their answers and scores. Compare them, decide, and download.");
    draw();
  }

  // ---------- our voices: record the messages once per language ----------
  function voicesPage() {
    const V = window.GKVoice;
    let lang = store.get("gk_vlang", "yo");
    const me = session();
    const speaker = h("input", { class: "in", value: store.get("gk_speaker", me.name || ""), placeholder: "Your name" });
    const langSel = h("select", { class: "in" }, V.LANGS.map((l) => h("option", { value: l.id, text: l.name, selected: l.id === lang ? true : null })));
    const progress = h("span", { class: "chip" });
    const list = h("div", { class: "grid", style: "gap:10px;margin-top:12px" });
    const ext = (t) => (/mp4|aac|m4a/.test(t) ? "m4a" : /ogg/.test(t) ? "ogg" : "webm");
    langSel.addEventListener("change", () => { lang = langSel.value; store.set("gk_vlang", lang); draw(); });
    async function row(p) {
      const v = await V.findVoice(lang, p.id);
      const status = h("div", { class: "tiny muted", text: v ? `Recorded by ${v.speaker}, version ${v.version}${v.shipped ? ", in the app for every officer" : ", on this device"}` : "Not recorded yet" });
      const rec = h("button", { class: "vbtn rec", type: "button" }, v ? "● Record again" : "● Record");
      let r = null;
      rec.addEventListener("click", async () => {
        if (!r) {
          if (!speaker.value.trim()) { speaker.focus(); status.textContent = "Write your name first, so we know who recorded it."; return; }
          try { r = await V.startRecording(); rec.classList.add("on"); rec.textContent = "■ Stop"; } catch (e) { r = null; status.textContent = e && e.name === "NotAllowedError" ? "Allow the microphone to record." : (e.message || "Could not record."); }
          return;
        }
        const blob = await r.stop(); r = null;
        store.set("gk_speaker", speaker.value.trim());
        await V.saveVoice(lang, p.id, blob, speaker.value.trim());
        draw();
      });
      const play = v ? h("button", { class: "vbtn", type: "button", onclick: () => V.play(v.src) }, "▶ Play") : null;
      const dl = v && v.blob ? h("a", { class: "vbtn", href: v.src, download: `greenkudi-${lang}-${p.id}-v${v.version}.${ext(v.blob.type)}` }, "Download") : null;
      return h("div", { class: "card vrow" }, h("b", { text: p.label }),
        h("p", { class: "say", text: lang === "en" ? `Say: “${p.say}”` : `Say this in ${V.langName(lang)}: “${p.say}”` }), status, h("div", { class: "vbtns" }, rec, play, dl));
    }
    async function draw() {
      const rows = await Promise.all(PROMPTS().map(row));
      list.replaceChildren(...rows);
      const done = rows.filter((n) => !/Not recorded/.test(n.querySelector(".tiny").textContent)).length;
      progress.textContent = `${done} of ${rows.length} recorded in ${V.langName(lang)}`;
    }
    const content = h("div", {},
      h("div", { class: "card" },
        h("h2", { text: "Record our messages, once per language" }),
        h("p", { class: "sub", text: "A colleague who speaks the language (for example Amara for Igbo) records the greeting, the two permissions, the thank-you and the 12 questions. Officers then play them to traders in the market, so every trader hears the same clear words." }),
        h("div", { class: "grid g2", style: "gap:10px" }, h("label", { class: "f" }, "Language", langSel), h("label", { class: "f" }, "Your name", speaker)),
        h("div", { class: "vbtns", style: "margin-top:10px" }, progress),
        h("p", { class: "tiny muted", style: "margin-top:10px", text: "Speak slowly and clearly, in a quiet room. Say the meaning naturally, not word for word. Each new recording gets a new version number, so we always know what a trader heard. In this prototype, recordings stay on this device: download them and send them to the GreenKudi team to put them in the app for every officer." })),
      list);
    shell("#/voices", content, "Our voices", "Our own people, recording our messages in Nigeria's languages.");
    draw();
  }

  // ---------- to translate: the office listens, writes it in English, confirms permission ----------
  async function translatePage() {
    const V = window.GKVoice;
    const me = session();
    let filter = store.get("gk_tfilter", "pending");
    const content = h("div", {}, h("p", { class: "muted", text: "Loading recordings..." }));
    shell("#/translate", content, "To translate", "For office staff who speak the trader's language: listen, write it in English, and confirm her permission.");
    const screens = store.get("gk_screens", []);
    const nameOf = (r) => r.traderName || (screens.find((x) => x.id === r.traderId) || {}).name || "Screening not saved yet";
    const what = (r) => r.kind === "consent_a" ? "Her answer to permission 1: may we record her answers?" : r.kind === "consent_b" ? "Her answer to permission 2: may we use her voice to teach the app?" : `Her answer to: ${(QS.find((q) => q.k === r.q) || { q: r.q }).q}`;
    const fmt = (sec) => sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec} s`;

    async function draw() {
      const recs = (await V.recordings()).sort((a, b) => (a.at < b.at ? 1 : -1));
      const counters = h("div", { class: "grid g4" }, V.LANGS.map((l) => {
        const rs = recs.filter((r) => r.lang === l.id);
        const ok = rs.filter((r) => r.status === "checked" && r.training && r.blob);
        return h("div", { class: "score" }, h("div", { class: "lab", text: l.name }), h("b", { style: "font-size:28px", text: String(ok.length) }),
          h("div", { class: "note", text: `checked recordings for training (${fmt(ok.reduce((t, r) => t + (r.seconds || 0), 0))}). ${rs.filter((r) => r.status === "pending").length} waiting.` }));
      }));
      const tabs = h("div", { class: "seg-tabs", style: "margin:16px 0 10px" }, [["pending", "Waiting"], ["checked", "Checked"], ["all", "All"]].map(([k, t]) =>
        h("button", { type: "button", class: filter === k ? "on" : null, onclick: () => { filter = k; store.set("gk_tfilter", k); draw(); } }, t)));
      const shown = recs.filter((r) => filter === "all" || r.status === filter || (filter === "checked" && r.status === "unclear"));
      const items = shown.length ? shown.map(item) : [h("div", { class: "card" }, h("p", { class: "muted", text: filter === "pending" ? "Nothing waiting. New recordings from the field screen appear here." : "Nothing here yet." }))];
      content.replaceChildren(
        h("div", { class: "card" }, h("h2", { text: "Recordings that can teach our model" }),
          h("p", { class: "sub", text: "Only recordings checked by a person, from traders who agreed, count. This is the start of our own model for Nigerian languages." }), counters),
        tabs, h("div", { class: "grid", style: "gap:12px" }, items));
    }

    function item(r) {
      const isConsent = r.kind === "consent_a" || r.kind === "consent_b";
      const audio = r.blob ? h("audio", { controls: true, preload: "none", src: URL.createObjectURL(r.blob) }) : h("p", { class: "tiny muted", text: "Recording deleted." });
      const english = h("textarea", { class: "in", rows: 2, placeholder: "What she said, in English" }, r.english || "");
      const heard = h("div", { class: "opts" }, [["yes", "She said yes"], ["no", "She said no"]].map(([v, t]) => h("label", {}, h("input", { type: "radio", name: `heard-${r.id}`, value: v, checked: r.heard === v ? true : null }), t)));
      const msg = h("p", { class: "tiny", style: "margin-top:6px" });
      const check = async () => {
        const hv = (heard.querySelector("input:checked") || {}).value;
        if (isConsent && !hv) { msg.textContent = "Choose what she said."; return; }
        if (!isConsent && !english.value.trim()) { msg.textContent = "Write what she said in English first."; return; }
        await V.updateRecording(r.id, { status: "checked", english: english.value.trim(), heard: hv || null, checkedBy: me.name, checkedAt: new Date().toISOString() });
        if (hv === "no" && r.kind === "consent_a") {
          // She did not agree to recording: delete everything recorded from her, keep only the fact of her "no".
          for (const x of await V.forTrader(r.traderId)) {
            if (x.id === r.id) await V.updateRecording(x.id, { blob: null, training: false });
            else await V.deleteRecording(x.id);
          }
        } else if (hv === "no" && r.kind === "consent_b") {
          for (const x of await V.forTrader(r.traderId)) await V.updateRecording(x.id, { training: false });
        }
        draw();
      };
      const unclear = async () => { await V.updateRecording(r.id, { status: "unclear", checkedBy: me.name, checkedAt: new Date().toISOString() }); draw(); };
      const done = r.status !== "pending";
      return h("div", { class: "card trow" },
        h("div", { class: "trhead" }, h("b", { text: nameOf(r) }), h("span", { class: "chip", text: V.langName(r.lang) }),
          r.status === "checked" ? h("span", { class: "chip ok", text: `Checked by ${r.checkedBy || "the office"}` }) : r.status === "unclear" ? h("span", { class: "chip bad", text: "Unclear: ask again" }) : h("span", { class: "chip", text: "Waiting" })),
        h("p", { class: "small", style: "margin:6px 0", text: what(r) }),
        r.tap ? h("p", { class: "tiny muted", text: `On the screen she tapped: ${r.tap}.` }) : null,
        audio,
        isConsent ? heard : english,
        h("p", { class: "tiny muted", style: "margin-top:6px", text: `${r.training ? "She agreed: can teach the model once checked." : "Not for training: her loan only."} Recorded by ${r.officer || "an officer"}, ${new Date(r.at).toLocaleString()}.` }),
        done ? null : h("div", { class: "btns", style: "margin-top:8px" }, h("button", { class: "btn leaf small", type: "button", onclick: check }, "Save as checked"), h("button", { class: "btn ghost small", type: "button", onclick: unclear }, "Unclear: ask again")),
        msg);
    }
    draw();
  }

  // ---------- router ----------
  const PRIVATE = { "#/dashboard": dashboard, "#/where": wherePage, "#/agent": agentPage, "#/traders": tradersPage, "#/statements": statementsPage, "#/voices": voicesPage, "#/translate": translatePage, "#/method": methodPage };
  const PUBLIC = { "#/": landing, "": landing, "#/about": aboutPage, "#/data": dataPage, "#/impact": impactPage, "#/signin": () => authPage("in"), "#/signup": () => authPage("up") };
  function route() {
    hideTip();
    const k = location.hash || "#/";
    if (PRIVATE[k]) { if (!session()) { location.hash = "#/signin"; return; } PRIVATE[k](); }
    else (PUBLIC[k] || landing)();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  fetch("data/greenkudi.json").then((r) => r.json()).then((d) => { D = d; route(); })
    .catch(() => { root.replaceChildren(h("p", { class: "boot", text: "Could not load the data. Open the site through a web server (for example: python3 -m http.server)." })); });
})();
