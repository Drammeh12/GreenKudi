/*
 * GreenKudi's intro video: a presenter explains, the phone shows each step.
 * Drawn in HTML and SVG, narrated by the browser's own voice, captions always on.
 * Opens from any element with data-tour.
 */
(function () {
  "use strict";

  function scenes() {
    const el = window.Guide.el;
    const bar = (title, right) => el("div", { class: "ls-bar" }, el("img", { src: "assets/icon.svg", alt: "" }), el("span", { text: title || "GreenKudi" }), right ? el("span", { class: "r", text: right }) : null);
    const body = (...kids) => el("div", { class: "ls-body" }, ...kids);
    const btn = (text, cls = "") => el("div", { class: `ls-btn ${cls}`, text });
    const hidden = (n) => { n.classList.add("g-hide"); return n; };
    const row = (dot, title, meta, tag, tagCls) => el("div", { class: "ls-row" }, el("span", { class: `ls-dot ${dot}` }), el("div", {}, el("div", { text: title }), meta ? el("div", { class: "m", text: meta }) : null), tag ? el("span", { class: `ls-tag e ${tagCls || ""}`, text: tag }) : null);
    const log = () => el("div", { class: "ls-log" });
    const line = (cls, text) => el("div", {}, el("span", { class: cls, text: { ok: "✓ ", bad: "✕ ", warn: "! ", run: "› " }[cls] || "· " }), text);
    const meter = (label, v, gold) => el("div", { class: "gk-meter" }, el("span", { text: label }), el("div", {}, el("i", { class: gold ? "gold" : "", style: `width:${v}%` })), el("b", { text: String(v) }));

    return [
      {
        title: "Welcome", pose: "wave",
        say: "Hello, and welcome to GreenKudi, Green Finance Intelligence. Kudi means money. GreenKudi helps lenders find the small businesses that use resources well but are being left out of finance, and lend to them first. Let me show you how.",
        async build(screen, api) {
          const hero = el("div", { class: "ls-hero" }, el("img", { class: "gk-word", src: "assets/greenkudi-wordmark-white.png", alt: "GreenKudi" }), el("p", { text: "Green Finance Intelligence" }), hidden(el("div", { class: "ls-toast", text: "Money that grows business, not waste" })));
          screen.append(hero); await api.wait(1500); await api.reveal(hero.lastChild);
        },
      },
      {
        title: "The problem", pose: "think",
        say: "Lenders ask one question: can this business pay me back? They never ask a second one: does it waste resources, or use them well? So careful businesses, like a trader who reuses crates or a shop that saves energy, get turned away, while wasteful ones keep getting money.",
        async build(screen, api) {
          const a = hidden(row("a", "Lender asks", "Can you repay?", "Yes", "g")), b = hidden(row("r", "Lender never asks", "Do you waste food, fuel, materials?", "Never", "r"));
          screen.append(bar("The problem"), body(el("div", { class: "ls-h", text: "One question, not two" }), a, b));
          await api.wait(700); await api.reveal(a); await api.wait(900); await api.reveal(b);
        },
      },
      {
        title: "Real data", pose: "point",
        say: "GreenKudi is built on real public data. The World Bank Enterprise Survey of Nigeria, 2025, which interviewed 1,043 Nigerian firms. The same survey in 164 countries, so Nigeria is compared fairly. The IMF Financial Access Survey, and the World Bank's Global Findex 2025.",
        async build(screen, api) {
          const items = [["g", "Enterprise Survey, Nigeria 2025", "1,043 firms"], ["g", "Enterprise Surveys, 164 economies", "2021 to 2026"], ["c", "IMF Financial Access Survey", "Branches, ATMs, mobile money"], ["c", "Global Findex 2025", "Adults' accounts and borrowing"]].map(([d, t, m]) => hidden(row(d, t, m)));
          screen.append(bar("Our data"), body(el("div", { class: "ls-h", text: "Where the numbers come from" }), ...items));
          for (const n of items) { await api.wait(550); await api.reveal(n); }
        },
      },
      {
        title: "The honesty check", pose: "think",
        say: "Before we call anything green, we test it. Owning a generator looks like a green answer, but in Nigeria firms buy generators because the grid fails. Power outages alone explain about half of it, so it measures the grid, not care. We remove it. Energy-saving measures and monitoring emissions pass the test, so we keep them.",
        async build(screen, api) {
          const l = log();
          screen.append(bar("Honesty check"), body(el("div", { class: "ls-h", text: "Is green really green?" }), l));
          await api.wait(600);
          for (const [c, t] of [["run", "Testing each green sign against power outages"], ["bad", "Owns a generator: explained by the grid. Removed"], ["ok", "Energy-saving measures: a real choice. Kept"], ["ok", "Monitors CO2: a real choice. Kept"]]) { l.append(line(c, t)); await api.wait(800); }
        },
      },
      {
        title: "Two scores", pose: "point",
        say: "Every country gets two scores. A Green Score, from the honest green signs, and a Finance Score, from how many firms get bank credit. Nigeria scores 79 on green: 41 percent of its firms adopted energy-saving measures. But only 26 on finance: just 21 percent have a bank loan. Nigeria is green, but excluded.",
        async build(screen, api) {
          const g = hidden(meter("Green Score", 79)), f = hidden(meter("Finance Score", 26, true)), t = hidden(el("div", { class: "ls-toast", text: "Nigeria: green but excluded" }));
          screen.append(bar("Nigeria", "2025"), body(el("div", { class: "ls-h", text: "Nigeria" }), g, f, t));
          await api.wait(600); await api.reveal(g); await api.wait(700); await api.reveal(f); await api.wait(700); await api.reveal(t);
        },
      },
      {
        title: "The dashboard", pose: "point",
        say: "On the dashboard, a lender sees Africa at a glance, each country coloured by its group, and a ranked list of where to lend first: green businesses that banks are leaving out. Malawi, Tanzania, Nigeria, Zimbabwe and Uganda are near the top.",
        async build(screen, api) {
          const list = [["Malawi", "84"], ["Tanzania", "79"], ["Nigeria", "76"], ["Zimbabwe", "76"], ["Uganda", "75"]].map(([c, o], i) => hidden(row("g", `${i + 1}. ${c}`, "Green but excluded", o, "g")));
          screen.append(bar("Where to lend"), body(el("div", { class: "ls-h", text: "Lend here first" }), ...list));
          for (const n of list) { await api.wait(450); await api.reveal(n); }
        },
      },
      {
        title: "One trader", pose: "point",
        say: "Then the field screen. A loan officer in the market asks Mama Bisi a few questions. Does she save energy? How much of her stock spoils? Does she keep records? She saves energy, wastes little and reuses her crates, but has no account and no loan. GreenKudi gives her a Green Score of 70, Finance readiness of 36, and a clear recommendation: a green starter loan, with help to open an account and keep records.",
        async build(screen, api) {
          const go = btn("Screen Mama Bisi");
          screen.append(bar("Field screen"), body(el("div", { class: "ls-h", text: "Mama Bisi, Mile 12" }), row("g", "Saves energy", "Efficient bulbs", "Yes", "g"), row("g", "Waste", "Under 5% of stock", "Low", "g"), row("g", "Reuses crates", "Every week", "Yes", "g"), row("a", "Bank account", "Saves in ajo instead", "No", "a"), go));
          await api.wait(900); await api.tap(go);
          const r = hidden(el("div", { class: "ls-toast", text: "Green 70, Finance 36: green starter loan" }));
          screen.querySelector(".ls-body").append(r); await api.reveal(r);
        },
      },
      {
        title: "Her language", pose: "point",
        say: "What if Mama Ngozi speaks only Igbo, and the officer speaks only English? Our own people record our questions once in each language: Pidgin, Yoruba, Igbo and Hausa. In the market, the officer taps play. Mama Ngozi taps yes or no herself, to agree to be recorded, and to help teach the app her language. Back in the office, a colleague who speaks Igbo writes her answers in English and checks her yes. If she said no, her recordings are deleted. Every checked recording helps us build our own model for Nigerian languages.",
        async build(screen, api) {
          const langs = hidden(el("div", { class: "gk-langs" }, ["English", "Pidgin", "Yorùbá", "Igbo", "Hausa"].map((l) => el("span", { class: l === "Igbo" ? "on" : "", text: l }))));
          const play = btn("▶ Play the question in Igbo");
          const taps = hidden(el("div", { class: "gk-taps" }, el("span", { class: "y", text: "✓" }), el("span", { class: "n", text: "✕" })));
          const office = hidden(row("g", "Office check, in English", "“Yes, I bought a small solar panel.”", "Yes", "g"));
          const train = hidden(el("div", { class: "ls-toast", text: "Igbo recordings for our model: +1" }));
          screen.append(bar("Her language"), body(el("div", { class: "ls-h", text: "Mama Ngozi speaks Igbo" }), langs, play, taps, office, train));
          await api.wait(600); await api.reveal(langs); await api.wait(700); await api.tap(play);
          await api.wait(600); await api.reveal(taps); await api.wait(900); await api.reveal(office); await api.wait(900); await api.reveal(train);
        },
      },
      {
        title: "Why it matters", pose: "cheer",
        say: "Where more firms get credit, more firms save energy: across 162 countries the two rise together. GreenKudi helps lenders put money where it grows businesses and cuts waste, for SDG 12, responsible consumption and production. Built by Team Bash Wolves. Thank you for watching.",
        async build(screen, api) {
          const hero = el("div", { class: "ls-hero" }, el("img", { class: "gk-word", src: "assets/greenkudi-wordmark-white.png", alt: "GreenKudi" }), el("p", { text: "Built by Team Bash Wolves" }), hidden(el("div", { class: "ls-toast", text: "Lend green. Grow business. Waste less." })));
          screen.append(hero); await api.wait(1200); await api.reveal(hero.lastChild);
        },
      },
    ];
  }

  function open(opts) {
    if (!window.Guide) return null;
    return window.Guide.open({
      title: "How GreenKudi works", scenes: scenes(),
      logo: "assets/icon.svg", logoBare: true, chestText: "GreenKudi", chestSub: "Green Finance",
      hoodie: "#1f7a12", hoodieDark: "#0b3b12", lang: "en-GB",
      looks: { female: { hairStyle: "puffs", band: "#8de06b", skin: "#8a5233", skinDark: "#6f3f24" }, male: { glasses: true, skin: "#7a4a2a", skinDark: "#5f3720" } },
      onClose: opts && opts.onClose,
    });
  }
  window.GreenKudiTour = { open };
  document.addEventListener("click", (e) => {
    const t = e.target instanceof Element ? e.target.closest("[data-tour]") : null;
    if (t) { e.preventDefault(); open(); }
  });
})();
