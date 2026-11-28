/* GreenKudi narrated demo: walks through the real pages, shows captions and
   reads each one aloud with the device's own voice. Start it with any element
   that has data-demo. Screen-record it with sound to make a demo video. */
(function () {
  "use strict";

  const STEPS = [
    { hash: "#/", text: "Banks ask one question: can this business repay? GreenKudi asks a second: does it use resources well? We help lenders find the green businesses that banks leave behind.", scroll: 0 },
    { hash: "#/", text: "It is built on public World Bank and IMF data, covering 164 economies, including Nigeria's 2025 Enterprise Survey.", scroll: 1400 },
    { hash: "#/dashboard", login: true, text: "This is the lender dashboard. Every economy gets a Green Score and a Finance Score.", scroll: 0 },
    { hash: "#/dashboard", text: "Nigeria scores 79 on green, but only 26 on finance. It is green, but excluded.", scroll: 600 },
    { hash: "#/dashboard", text: "41 percent of Nigerian firms save energy, yet only 21 percent have bank credit.", scroll: 700 },
    { hash: "#/where", text: "Where to lend ranks the markets that are green but excluded, and shows what drives credit, so lenders know what to look for.", scroll: 1200 },
    { hash: "#/agent", text: "The field screen is for loan officers in the market. They score one trader on a phone in a few minutes. We never ask about gender, age, religion or ethnicity.", scroll: 700 },
    { hash: "#/agent", text: "Mama Bisi, our example trader, scores 70 on green and 36 on finance. Priority: a green starter loan.", scroll: 1400 },
    { hash: "#/agent", text: "If the trader does not speak English, the officer plays our recorded questions in Pidgin, Yoruba, Igbo or Hausa. She taps yes or no herself to agree to be recorded, and a colleague in the office checks her answers in English.", scroll: -2000 },
    { hash: "#/translate", text: "Every checked recording from a trader who agreed helps us build our own model for Nigerian languages.", scroll: 300 },
    { hash: "#/method", text: "Our honesty check removes generators from the score, because power outages explain them, not good choices.", scroll: 900 },
    { hash: "#/impact", text: "The impact page shows what we measured, and a pilot scenario with every assumption visible.", scroll: 900 },
    { hash: "#/data", text: "Every source, cleaning step and limit is published on GitHub.", scroll: 700 },
    { hash: "#/", text: "GreenKudi. Green finance, found honestly. Built by Team Bash Wolves.", scroll: 0 },
  ];

  let running = false;
  let ui = null;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function scroller() {
    const main = document.querySelector("main.main");
    if (main && main.scrollHeight - main.clientHeight > 5 && getComputedStyle(main).overflowY !== "visible") return main;
    return document.scrollingElement || document.documentElement;
  }

  function pickVoice() {
    const voices = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
    const score = (v) => {
      const l = (v.lang || "").toLowerCase().replace("_", "-");
      if (!l.startsWith("en")) return -1;
      let s = 0;
      if (/en-ng/.test(l)) s += 6;
      else if (/en-gb|en-gh|en-ke|en-za/.test(l)) s += 3;
      else if (l === "en-us") s += 2;
      if (/natural|neural|online|google|premium|enhanced/i.test(v.name)) s += 4;
      return s;
    };
    return voices.filter((v) => score(v) >= 0).sort((a, b) => score(b) - score(a))[0] || null;
  }

  function speak(text) {
    return new Promise((resolve) => {
      const reading = Math.max(2500, text.split(/\s+/).length * 380);
      if (!window.speechSynthesis) return setTimeout(resolve, reading);
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-GB";
      u.rate = 1.0;
      u.onend = finish;
      u.onerror = finish;
      setTimeout(finish, reading * 2 + 3000);
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    });
  }

  async function glide(px, ms) {
    if (!px) return;
    const el = scroller();
    const steps = Math.max(1, Math.round(ms / 30));
    for (let i = 0; i < steps && running; i++) {
      el.scrollTop += px / steps;
      await wait(30);
    }
  }

  function buildUi() {
    const box = document.createElement("div");
    box.className = "gk-demo";
    box.innerHTML = '<p class="gk-demo-text"></p><button type="button" class="gk-demo-stop">Stop</button>';
    box.querySelector("button").addEventListener("click", stop);
    document.body.append(box);
    return box;
  }

  function stop() {
    running = false;
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (ui) { ui.remove(); ui = null; }
  }

  async function play() {
    if (running) return;
    running = true;
    if (window.speechSynthesis && !speechSynthesis.getVoices().length) {
      await Promise.race([new Promise((r) => speechSynthesis.addEventListener("voiceschanged", r, { once: true })), wait(800)]);
    }
    for (const step of STEPS) {
      if (!running) return;
      if (step.login) {
        try {
          if (!localStorage.getItem("gk_session")) {
            localStorage.setItem("gk_session", JSON.stringify({ email: "demo@greenkudi.ng", name: "Demo lender", org: "Demo microfinance bank" }));
          }
        } catch (e) { /* private mode: pages stay public */ }
      }
      if (location.hash !== step.hash || step === STEPS[0] || step === STEPS[STEPS.length - 1]) {
        if (location.hash !== step.hash) location.hash = step.hash;
        await wait(600);
        window.scrollTo(0, 0);
        const el = scroller();
        el.scrollTop = 0;
      }
      if (!ui) ui = buildUi();
      ui.querySelector(".gk-demo-text").textContent = step.text;
      const words = step.text.split(/\s+/).length;
      await Promise.all([speak(step.text), glide(step.scroll, words * 330)]);
      await wait(500);
    }
    stop();
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-demo]");
    if (!t) return;
    e.preventDefault();
    play();
  });

  window.GreenKudiDemo = { play, stop };
})();
