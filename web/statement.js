/*
 * GreenKudi statement reader: reads a POS or bank statement (PDF or CSV) and turns it into
 * a fair, explainable risk range for a loan officer. Everything runs in this browser; the
 * statement is never uploaded anywhere, and only the summary is kept.
 *
 * The PDF table reader is ported from ClearKobo (Bash Lucent's reconciliation product):
 * a PDF has no table inside it, only pieces of text placed on a page, so the table is
 * rebuilt from where each piece sits.
 *
 * The risk range is a set of clear rules, each shown to the officer with its points.
 * It has not yet been tested against real repayment records, so it is a guide only:
 * a human loan officer signs off on every decision.
 */
(function (G) {
  "use strict";

  // ---------- dates ----------
  const MONTHS = { JAN: 1, JANUARY: 1, FEB: 2, FEBRUARY: 2, MAR: 3, MARCH: 3, APR: 4, APRIL: 4, MAY: 5, JUN: 6, JUNE: 6, JUL: 7, JULY: 7, AUG: 8, AUGUST: 8, SEP: 9, SEPT: 9, SEPTEMBER: 9, OCT: 10, OCTOBER: 10, NOV: 11, NOVEMBER: 11, DEC: 12, DECEMBER: 12 };
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  const okDay = (y, m, d) => y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
  const TIME = "(?:[,\\sT]+\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\.\\d+)?\\s*(?:AM|PM)?(?:\\s*(?:Z|[+-]\\d{2}:?\\d{2}))?)?";

  /** A date text as "YYYY-MM-DD", or null. Day comes before month, as on Nigerian statements. */
  function parseDay(input) {
    const s = String(input || "").trim();
    if (!s) return null;
    let m;
    if (/^\d{5}(\.\d+)?$/.test(s)) { // Excel serial number
      const n = parseFloat(s);
      if (n < 20000 || n > 80000) return null;
      return new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 10);
    }
    if ((m = s.match(new RegExp(`^(\\d{4})-(\\d{2})-(\\d{2})${TIME}$`, "i")))) return okDay(+m[1], +m[2], +m[3]) ? `${m[1]}-${m[2]}-${m[3]}` : null;
    if ((m = s.match(new RegExp(`^(\\d{1,2})[/\\-.](\\d{1,2})[/\\-.](\\d{2}|\\d{4})${TIME}$`, "i")))) {
      let d = +m[1], mo = +m[2]; const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      if (mo > 12 && d <= 12) [d, mo] = [mo, d];
      return okDay(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
    }
    if ((m = s.match(new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-/.]+([A-Za-z]{3,9})\\.?[\\s\\-/.,]+(\\d{2}|\\d{4})${TIME}$`, "i")))) {
      const mo = MONTHS[m[2].toUpperCase()]; const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      return mo && okDay(y, mo, +m[1]) ? `${y}-${pad(mo)}-${pad(+m[1])}` : null;
    }
    if ((m = s.match(new RegExp(`^([A-Za-z]{3,9})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})${TIME}$`, "i")))) {
      const mo = MONTHS[m[1].toUpperCase()];
      return mo && okDay(+m[3], mo, +m[2]) ? `${m[3]}-${pad(mo)}-${pad(+m[2])}` : null;
    }
    return null;
  }
  /** A cell that starts with a date ("01-Sep-2026 10:15 Transfer"). */
  function leadingDay(text) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (!/\d/.test(t)) return null;
    const whole = parseDay(t);
    if (whole) return whole;
    const parts = t.split(" ");
    for (let k = Math.min(5, parts.length); k >= 1; k--) { const d = parseDay(parts.slice(0, k).join(" ")); if (d) return d; }
    return null;
  }
  const dayNum = (d) => { const [y, m, x] = d.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, x) / 864e5); };

  // ---------- money ----------
  /** A money cell as a plain number text: currency marks removed, CR/DR kept. */
  function cleanMoney(text) {
    const t = String(text || "").trim();
    if (!/\d/.test(t)) return t;
    const side = /\b(cr|dr)\.?$/i.exec(t) || /^(cr|dr)\b/i.exec(t);
    const negative = /^\s*\(.*\)\s*$/.test(t) || /^[^\d]*-/.test(t) || /-\s*$/.test(t);
    const digits = t.replace(/\b(cr|dr)\b\.?/gi, "").replace(/[^\d.,]/g, "").replace(/,/g, "");
    if (!/^\d+(\.\d+)?$/.test(digits)) return t;
    return `${negative ? "-" : ""}${digits}${side ? ` ${side[1].toUpperCase()}` : ""}`;
  }
  /** The amount in a cell, or null. Returns { v, side } where side is "CR", "DR" or "". */
  function money(text) {
    const c = cleanMoney(text).trim();
    const m = c.match(/^(-?\d+(?:\.\d+)?)(?:\s+(CR|DR))?$/);
    return m ? { v: parseFloat(m[1]), side: m[2] || "" } : null;
  }
  const MONEYISH = /^[-(]?\s*[₦$£€]?\s*[-(]?\d{1,3}(,\d{3})*(\.\d{1,2})?\)?\s*(cr|dr)?$|^[-(]?\s*[₦$£€]?\s*\d+(\.\d{1,2})?\)?\s*(cr|dr)?$/i;
  const isMoneyText = (t) => MONEYISH.test(cleanMoney(t).replace(/\s/g, ""));

  // ---------- CSV ----------
  function parseCSV(text) {
    const t = String(text).replace(/^﻿/, "");
    const first = t.split(/\r?\n/, 1)[0] || "";
    const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? "\t" : ",";
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some((x) => x !== ""));
  }

  // ---------- PDF: rebuild the table from the text on each page ----------
  const DATE_WORD = /\b(date|time|posted|posting|trans(action)?\.?\s*date|tran\.?\s*date|booking)\b|^(date|time)/i;
  const DESC_WORD = /\b(description|narrations?|narrative|details?|remarks?|particulars|memo|to\s*\/\s*from|beneficiary|payee|transaction|purpose|comments?|desc)\b/i;
  const MONEY_WORD = /\b(debit|debits|credit|credits|withdrawals?|deposits?|lodgements?|money\s*(in|out)|amount|amt|dr|cr|paid\s*(in|out)|inflows?|outflows?|payments?|receipts?|value)\b/i;
  const BALANCE_WORD = /\bbalance\b/i;
  const HAS_DIGIT = /\d/;
  const widthOf = (i) => (i.w && i.w > 0 ? i.w : Math.max(4, i.text.length * 4.5));
  const center = (i) => i.x + widthOf(i) / 2;

  function toLines(items) {
    const sorted = [...items].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
    const lines = [];
    for (const item of sorted) {
      const last = lines[lines.length - 1];
      if (last && last.page === item.page && Math.abs(last.y - item.y) <= 2.5) last.items.push(item);
      else lines.push({ page: item.page, y: item.y, items: [item] });
    }
    for (const l of lines) l.items.sort((a, b) => a.x - b.x);
    return lines;
  }
  function cleanLabel(label) {
    return label.replace(/\(\s*[^)]{0,4}\s*\)/g, "").replace(/\((?:₦|ngn|naira|usd|\$|gbp|£|eur|€)\)/gi, "").replace(/[₦$£€]/g, "").replace(/\b(ngn|naira)\b/gi, "").replace(/[()]/g, "").replace(/\s+/g, " ").trim();
  }
  function headingScore(line) {
    const words = line.items.map((i) => i.text);
    if (line.items.length < 3) return 0;
    if (words.filter((w) => HAS_DIGIT.test(w)).length > 1) return 0;
    const text = words.join(" ");
    let s = 0;
    if (DATE_WORD.test(text)) s++;
    if (DESC_WORD.test(text)) s++;
    if (MONEY_WORD.test(text)) s++;
    if (BALANCE_WORD.test(text)) s += 0.5;
    return s;
  }
  function buildHeader(lines, at) {
    const base = lines[at];
    const near = lines.filter((l) => l.page === base.page && Math.abs(l.y - base.y) <= 14 && l.items.every((i) => !HAS_DIGIT.test(i.text) || /\(?\b(ngn|usd)\b\)?/i.test(i.text)));
    const junk = (t) => /^(n|ngn|naira|usd)?$/i.test(t.replace(/[()₦$£€\s.:]/g, ""));
    const items = near.flatMap((l) => l.items).filter((i) => !junk(i.text));
    const sorted = [...items].sort((a, b) => a.x - b.x);
    const groups = [];
    for (const it of sorted) {
      const g = groups[groups.length - 1];
      const gRight = g ? Math.max(...g.map((x) => x.x + widthOf(x))) : -Infinity;
      const sameLine = g ? g.some((x) => Math.abs(x.y - it.y) <= 2.5) : false;
      if (g && (it.x <= gRight - 1 || (sameLine && it.x - gRight <= 6 && !MONEY_WORD.test(it.text) === !MONEY_WORD.test(g.map((x) => x.text).join(" "))))) g.push(it);
      else groups.push([it]);
    }
    const columns = groups.map((g) => {
      const label = cleanLabel([...g].sort((a, b) => b.y - a.y || a.x - b.x).map((x) => x.text).join(" "));
      const kind = BALANCE_WORD.test(label) || MONEY_WORD.test(label) ? "money" : DATE_WORD.test(label) ? "date" : "text";
      return { label, left: Math.min(...g.map((x) => x.x)), right: Math.max(...g.map((x) => x.x + widthOf(x))), kind };
    }).filter((c) => c.label);
    if (columns.length < 3) return null;
    const dateCol = columns.findIndex((c) => c.kind === "date");
    if (dateCol < 0 || !columns.some((c) => c.kind === "money")) return null;
    const seen = new Map();
    for (const c of columns) { const n = (seen.get(c.label.toLowerCase()) || 0) + 1; seen.set(c.label.toLowerCase(), n); if (n > 1) c.label = `${c.label} ${n}`; }
    return { page: base.page, y: base.y, top: Math.max(...near.map((l) => l.y)), bottom: Math.min(...near.map((l) => l.y)), columns, dateCol };
  }
  function columnOf(h, item) {
    const c = center(item), cols = h.columns;
    for (let i = 0; i < cols.length; i++) {
      const L = i === 0 ? -Infinity : (cols[i - 1].right + cols[i].left) / 2;
      const R = i === cols.length - 1 ? Infinity : (cols[i].right + cols[i + 1].left) / 2;
      if (c >= L && c < R) return i;
    }
    return 0;
  }
  function leadingDate(line) {
    if (line.items.length && leadingDay(line.items[0].text)) return 1;
    for (let k = 2; k <= Math.min(3, line.items.length); k++) if (parseDay(line.items.slice(0, k).map((i) => i.text).join(" "))) return k;
    return 0;
  }
  /** No heading we can read: the gaps between the transaction lines' text show the columns. */
  function headersFromRows(lines) {
    const rows = lines.map((line) => ({ line, k: leadingDate(line) })).filter(({ line, k }) => k > 0 && line.items.length > k && line.items.slice(k).some((i) => isMoneyText(i.text)));
    if (rows.length < 3) return [];
    const spansOf = ({ line, k }) => {
      const d = line.items.slice(0, k);
      return [{ left: Math.min(...d.map((i) => i.x)), right: Math.max(...d.map((i) => i.x + widthOf(i))), text: d.map((i) => i.text).join(" "), date: true },
        ...line.items.slice(k).map((i) => ({ left: i.x, right: i.x + widthOf(i), text: i.text, date: false }))];
    };
    const all = rows.flatMap(spansOf).sort((a, b) => a.left - b.left);
    const columns = [];
    for (const sp of all) {
      const last = columns[columns.length - 1];
      if (last && sp.left <= last.right + 3) { last.right = Math.max(last.right, sp.right); last.date = last.date || sp.date; }
      else columns.push({ left: sp.left, right: sp.right, date: sp.date });
    }
    if (columns.length < 3) return [];
    const dateCol = columns.findIndex((c) => c.date);
    if (dateCol < 0) return [];
    const cellsOf = (i) => all.filter((sp) => sp.left < columns[i].right && sp.right > columns[i].left && !sp.date).map((sp) => sp.text);
    const built = columns.map((c, i) => {
      if (i === dateCol) return { label: "Date", left: c.left, right: c.right, kind: "date" };
      const cells = cellsOf(i);
      return { label: `Column ${i + 1}`, left: c.left, right: c.right, kind: cells.filter(isMoneyText).length >= cells.length * 0.6 ? "money" : "text" };
    });
    if (!built.some((c) => c.kind === "money")) return [];
    const pages = [...new Set(rows.map((r) => r.line.page))].sort((a, b) => a - b);
    return pages.map((page) => {
      const top = Math.max(...rows.filter((r) => r.line.page === page).map((r) => r.line.y)) + 1;
      return { page, y: top, top, bottom: top, columns: built.map((c) => ({ ...c })), dateCol };
    });
  }
  /** The transaction table out of the pieces of text on a PDF's pages. */
  function tableFromItems(items) {
    if (!items.length) throw new Error("This PDF has no readable text. It may be a scan or a photo of a statement. Ask for the PDF the bank or POS app sends, or a CSV/Excel export.");
    const lines = toLines(items);
    let best = 0;
    for (const l of lines) best = Math.max(best, headingScore(l));
    let headers = [];
    if (best >= 2.5) {
      lines.forEach((l, i) => {
        if (headingScore(l) < Math.min(best, 2.5)) return;
        if (headers.some((h) => h.page === l.page && Math.abs(h.y - l.y) <= 14)) return;
        const h = buildHeader(lines, i);
        if (h) headers.push(h);
      });
    }
    if (!headers.length) headers = headersFromRows(lines);
    if (!headers.length) throw new Error("We could not find a table of transactions in this PDF.");
    const main = headers[0];
    const headerFor = (l) => { let c = null; for (const h of headers) if (h.page < l.page || (h.page === l.page && h.y > l.y + 0.5)) c = h; return c; };
    const inHeading = (l) => headers.some((h) => h.page === l.page && l.y <= h.top + 0.5 && l.y >= h.bottom - 0.5);
    const placed = [];
    for (const l of lines) {
      if (inHeading(l)) continue;
      const h = headerFor(l);
      if (!h) continue;
      const cells = h.columns.map(() => []);
      for (const it of l.items) cells[columnOf(h, it)].push(it.text);
      const hasMoney = h.columns.some((c, i) => c.kind === "money" && cells[i].some(isMoneyText));
      placed.push({ line: l, h, cells, date: !!leadingDay(cells[h.dateCol].join(" ")), money: hasMoney });
    }
    const anchors = placed.filter((p) => p.date);
    if (!anchors.length) throw new Error("We could not find a table of transactions in this PDF.");
    const gaps = [];
    for (let i = 1; i < placed.length; i++) if (placed[i].line.page === placed[i - 1].line.page) gaps.push(placed[i - 1].line.y - placed[i].line.y);
    gaps.sort((a, b) => a - b);
    const lineGap = gaps.length ? Math.max(6, gaps[Math.floor(gaps.length * 0.25)]) : 12;
    const firstA = anchors[0];
    const centred = placed.some((p) => p.line.page === firstA.line.page && p.line.y > firstA.line.y && !p.date && !p.money && p.h === firstA.h && p.line.y < firstA.h.bottom && p.h.bottom - p.line.y <= lineGap * 2.5);
    const rows = new Map();
    for (const a of anchors) rows.set(a, [{ y: a.line.y, cells: a.cells }]);
    for (const p of placed) {
      if (p.date || p.money) continue;
      const same = anchors.filter((a) => a.line.page === p.line.page && a.h === p.h);
      const prev = same.filter((a) => a.line.y > p.line.y).sort((a, b) => a.line.y - b.line.y)[0];
      const next = same.filter((a) => a.line.y < p.line.y).sort((a, b) => b.line.y - a.line.y)[0];
      if (centred) {
        const dP = prev ? prev.line.y - p.line.y : Infinity, dN = next ? p.line.y - next.line.y : Infinity;
        const target = dN < dP ? next : prev;
        if (target && Math.min(dP, dN) <= lineGap * 3.2) rows.get(target).push({ y: p.line.y, cells: p.cells });
      } else if (prev) {
        const between = placed.filter((x) => x.line.page === p.line.page && x.line.y < prev.line.y && x.line.y >= p.line.y);
        const tight = between.every((x, i, arr) => i === 0 || arr[i - 1].line.y - x.line.y <= lineGap * 1.8);
        if (tight && prev.line.y - p.line.y <= lineGap * 1.8 * Math.max(1, between.length)) rows.get(prev).push({ y: p.line.y, cells: p.cells });
      }
    }
    const headersOut = main.columns.map((c) => c.label);
    const out = anchors.map((a) => {
      const parts = [...rows.get(a)].sort((x, y) => y.y - x.y);
      const values = a.h.columns.map((c, i) => {
        const text = parts.flatMap((p) => p.cells[i]).join(" ").replace(/\s+/g, " ").trim();
        return c.kind === "money" ? cleanMoney(text) : text;
      });
      const byName = new Map(a.h.columns.map((c, i) => [c.label.toLowerCase(), values[i]]));
      return a.h === main ? values : headersOut.map((n, i) => byName.get(n.toLowerCase()) ?? values[i] ?? "");
    });
    return { headers: headersOut, rows: out };
  }

  const MAX_PAGES = 120;
  let pdfjs = null;
  async function pdfItems(buffer) {
    if (!pdfjs) {
      pdfjs = await import(new URL("vendor/pdfjs/pdf.min.mjs", document.baseURI).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("vendor/pdfjs/pdf.worker.min.mjs", document.baseURI).href;
    }
    const task = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, verbosity: 0, disableFontFace: true });
    const doc = await task.promise;
    try {
      if (doc.numPages > MAX_PAGES) throw new Error(`This PDF has ${doc.numPages} pages. Ask for 3 to 6 months at a time.`);
      const items = [];
      for (let page = 1; page <= doc.numPages; page++) {
        const p = await doc.getPage(page);
        const content = await p.getTextContent();
        for (const raw of content.items) {
          if (typeof raw.str !== "string" || !raw.str.trim()) continue;
          const text = raw.str.trim(), x = raw.transform[4], y = raw.transform[5];
          const merged = text.match(/^(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}\s+\d{1,2}:\d{2}:\d{2})\s+(\S.*)$/);
          if (merged) {
            const share = merged[1].length / text.length;
            items.push({ page, x, y, text: merged[1], w: raw.width * share });
            items.push({ page, x: x + raw.width * share, y, text: merged[2], w: raw.width * (1 - share) });
          } else items.push({ page, x, y, text, w: raw.width });
        }
        p.cleanup && p.cleanup();
      }
      return { items, pages: doc.numPages };
    } finally { doc.destroy && doc.destroy(); }
  }

  // ---------- from a table to transactions ----------
  const COL = {
    date: /^(trans(action)?\.?\s*)?(date|time)|^(posted|posting|booking|value)\s*date|^date|^time/i,
    desc: /description|narration|narrative|details?|remarks?|particulars|memo|beneficiary|payee|purpose|comment/i,
    debit: /debit|withdrawal|money\s*out|paid\s*out|outflow|^dr$|^out$/i,
    credit: /credit|deposit|lodgement|money\s*in|paid\s*in|inflow|^cr$|^in$/i,
    amount: /amount|^amt|^value$/i,
    balance: /balance/i,
    type: /^(type|dr\s*\/\s*cr|cr\s*\/\s*dr|direction|debit\s*\/\s*credit|credit\s*\/\s*debit|trans(action)?\s*type)$/i,
  };
  /** Find the heading row in a CSV: the first row that names a date and some money. */
  function findHeader(rows) {
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const r = rows[i];
      if (r.some((c) => COL.date.test(c)) && r.some((c) => COL.debit.test(c) || COL.credit.test(c) || COL.amount.test(c))) return i;
    }
    return -1;
  }
  /**
   * Headings we cannot read ("Column 3"): work out the money columns from what they hold.
   * The fullest money column on the right is the balance; for two more, the order
   * (money out, money in) is the one whose balances add up line by line.
   */
  function guessMoney(H, rows, date) {
    const moneyCols = H.map((_, i) => i).filter((i) => {
      if (i === date) return false;
      const filled = rows.map((r) => String(r[i] || "").trim()).filter(Boolean);
      return filled.length >= 3 && filled.filter((t) => isMoneyText(t)).length >= filled.length * 0.8;
    });
    if (!moneyCols.length) return {};
    const full = (i) => rows.filter((r) => String(r[i] || "").trim()).length;
    const rest = [...moneyCols];
    let balance = -1;
    if (rest.length >= 2) {
      const last = rest[rest.length - 1];
      if (full(last) >= rows.length * 0.9) { balance = last; rest.pop(); }
    }
    if (rest.length === 1) return { amount: rest[0], balance };
    if (rest.length >= 2) {
      const [a, b] = rest.slice(-2);
      const score = (dr, cr) => {
        if (balance < 0) return 0;
        // Oldest first: this balance = last balance + this amount. Newest first: last balance = this balance + last amount.
        let up = 0, down = 0, prev = null, prevAmt = 0;
        for (const r of rows) {
          const bal = money(r[balance]); if (!bal) continue;
          const d = money(r[dr]), c = money(r[cr]);
          const amt = (c ? Math.abs(c.v) : 0) - (d ? Math.abs(d.v) : 0);
          if (prev !== null) {
            if (Math.abs(prev + amt - bal.v) < 1.01) up++;
            if (Math.abs(bal.v + prevAmt - prev) < 1.01) down++;
          }
          prev = bal.v; prevAmt = amt;
        }
        return Math.max(up, down);
      };
      return score(a, b) >= score(b, a) ? { debit: a, credit: b, balance } : { debit: b, credit: a, balance };
    }
    return { balance };
  }
  function mapTable(headers, rows) {
    const H = headers.map((x) => String(x || "").trim());
    const find = (re, not) => H.findIndex((x, i) => re.test(x) && !(not || []).includes(i));
    let date = find(COL.date);
    if (date < 0) date = rows.length ? rows[0].findIndex((c) => leadingDay(c)) : -1;
    let balance = find(COL.balance);
    let debit = H.findIndex((x, i) => COL.debit.test(x) && !COL.credit.test(x) && i !== balance);
    let credit = H.findIndex((x, i) => COL.credit.test(x) && !COL.debit.test(x) && i !== balance);
    let amount = H.findIndex((x, i) => COL.amount.test(x) && i !== balance && i !== debit && i !== credit);
    if (debit < 0 && credit < 0 && amount < 0) {
      const g = guessMoney(H, rows, date);
      if (g.debit !== undefined) { debit = g.debit; credit = g.credit; }
      if (g.amount !== undefined) amount = g.amount;
      if (balance < 0 && g.balance !== undefined) balance = g.balance;
    }
    const type = find(COL.type);
    let desc = find(COL.desc);
    if (desc < 0) {
      // The widest text column.
      let best = -1, len = 0;
      H.forEach((_, i) => { if ([date, balance, debit, credit, amount, type].includes(i)) return; const L = rows.reduce((s, r) => s + String(r[i] || "").length, 0); if (L > len) { len = L; best = i; } });
      desc = best;
    }
    if (date < 0 || (debit < 0 && credit < 0 && amount < 0)) throw new Error("We could not tell which columns hold the date and the amounts.");
    const used = { date: H[date] || "Date", desc: desc >= 0 ? H[desc] : null, debit: debit >= 0 ? H[debit] : null, credit: credit >= 0 ? H[credit] : null, amount: amount >= 0 ? H[amount] : null, balance: balance >= 0 ? H[balance] : null };
    const txns = [];
    for (const r of rows) {
      const day = leadingDay(r[date]);
      if (!day) continue;
      let amt = null;
      const d = debit >= 0 ? money(r[debit]) : null, c = credit >= 0 ? money(r[credit]) : null;
      if ((d && d.v) || (c && c.v)) amt = (c ? Math.abs(c.v) : 0) - (d ? Math.abs(d.v) : 0);
      else if (amount >= 0) {
        const a = money(r[amount]);
        if (a) {
          const t = type >= 0 ? String(r[type] || "") : "";
          if (a.side === "DR" || /^(d|dr|debit|out|withdrawal)/i.test(t)) amt = -Math.abs(a.v);
          else if (a.side === "CR" || /^(c|cr|credit|in|deposit)/i.test(t)) amt = Math.abs(a.v);
          else amt = a.v;
        }
      }
      if (amt === null || amt === 0) continue;
      const b = balance >= 0 ? money(r[balance]) : null;
      txns.push({ day, desc: desc >= 0 ? String(r[desc] || "") : "", amount: Math.round(amt * 100) / 100, balance: b ? (b.side === "DR" ? -Math.abs(b.v) : b.v) : null });
    }
    if (!txns.length) throw new Error("We found the table, but no transactions with a date and an amount.");
    return { txns, used };
  }

  /** Read a File the officer chose: PDF or CSV. Returns { txns, used, source, pages }. */
  async function readFile(file) {
    const name = (file.name || "").toLowerCase();
    if (file.size > 15 * 1024 * 1024) throw new Error("This file is over 15 MB. Ask for a shorter period.");
    if (name.endsWith(".pdf") || file.type === "application/pdf") {
      const { items, pages } = await pdfItems(await file.arrayBuffer());
      const t = tableFromItems(items);
      return Object.assign(mapTable(t.headers, t.rows), { source: "PDF", pages });
    }
    if (/\.(xlsx|xls)$/.test(name)) throw new Error("Excel files are not read yet. In Excel, choose File, Save as, CSV, and add that file instead.");
    return readCSVText(await file.text());
  }
  function readCSVText(text) {
    const rows = parseCSV(text);
    const hi = findHeader(rows);
    if (hi < 0) throw new Error("We could not find the heading row (with a date and an amount) in this file.");
    return Object.assign(mapTable(rows[hi], rows.slice(hi + 1)), { source: "CSV" });
  }

  // ---------- what the statement says about the business ----------
  const KIND = {
    pos: /\b(pos|settlement|settle|terminal|moniepoint|opay\s*pos|palmpay\s*pos|card\s*payment|purchase\s*(from|by)|merchant)\b/i,
    loan: /\b(loan|repay(ment)?|instal(l)?ment|carbon|fairmoney|renmoney|palmcredit|branch\s*(int|loan)|quickcheck|easemoni|okash|aella|lcredit|kiakia|page\s*financials|credit\s*direct|lidya|migo|specta)\b/i,
    bet: /\b(bet9ja|sportybet|betking|nairabet|1xbet|merrybet|betway|bangbet|msport|naijabet|livescorebet|parimatch|bet\s*naija|betting|lotto|baba\s*ijebu|premierbet)\b/i,
    bounce: /\b(reversal|reversed|failed|insufficient|returned|unpaid|bounced|dishonou?red)\b/i,
    charge: /\b(sms\s*(alert|charge)|stamp\s*duty|vat|maintenance\s*fee|commission|charges?|fee|levy)\b/i,
    self: /\b(own\s*account|self\s*transfer|to\s*savings|from\s*savings|sweep|target\s*savings|owealth|spend\s*&?\s*save)\b/i,
  };
  const naira = (v) => `₦${Math.round(v).toLocaleString("en-NG")}`;
  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /** Balance arithmetic: does each balance equal the one before plus the money in or out? */
  function balanceCheck(txns) {
    const withB = txns.filter((t) => t.balance !== null);
    if (withB.length < 5) return null;
    const test = (list) => { let ok = 0, n = 0; for (let i = 1; i < list.length; i++) { n++; if (Math.abs(list[i - 1].balance + list[i].amount - list[i].balance) < 1.01) ok++; } return n ? ok / n : 0; };
    const forward = test(withB), backward = test([...withB].reverse());
    return Math.max(forward, backward);
  }

  /**
   * The summary and the risk range. Each rule adds or takes points and says why.
   * Points start at 50; the range widens when the statement is short.
   */
  function analyse(txns, opts) {
    const o = opts || {};
    const list = [...txns].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
    const first = list[0].day, last = list[list.length - 1].day;
    const spanDays = dayNum(last) - dayNum(first) + 1;
    const months = Math.max(spanDays / 30.44, 1 / 30.44);
    const isSelf = (t) => KIND.self.test(t.desc);
    const ins = list.filter((t) => t.amount > 0 && !isSelf(t) && !KIND.bounce.test(t.desc));
    const outs = list.filter((t) => t.amount < 0 && !isSelf(t));
    const sum = (a) => a.reduce((s, t) => s + Math.abs(t.amount), 0);
    const inflow = sum(ins), outflow = sum(outs);
    const monthly = {};
    for (const t of ins) { const k = t.day.slice(0, 7); monthly[k] = (monthly[k] || 0) + t.amount; }
    // Full calendar months only, so a half month at either end does not look like a bad month.
    const fullMonths = Object.keys(monthly).filter((k) => k > first.slice(0, 7) && k < last.slice(0, 7));
    const mVals = (fullMonths.length >= 2 ? fullMonths : Object.keys(monthly)).map((k) => monthly[k]);
    const mean = mVals.reduce((s, v) => s + v, 0) / (mVals.length || 1);
    const cv = mVals.length >= 2 ? Math.sqrt(mVals.reduce((s, v) => s + (v - mean) ** 2, 0) / mVals.length) / (mean || 1) : null;
    const inDays = new Set(ins.map((t) => t.day)).size;
    const activeShare = inDays / spanDays;
    const posIn = sum(ins.filter((t) => KIND.pos.test(t.desc)));
    const loanOut = sum(outs.filter((t) => KIND.loan.test(t.desc)));
    const loanIn = sum(ins.filter((t) => KIND.loan.test(t.desc)));
    const betOut = sum(outs.filter((t) => KIND.bet.test(t.desc)));
    const bounces = list.filter((t) => KIND.bounce.test(t.desc)).length;
    const biggest = ins.length ? Math.max(...ins.map((t) => t.amount)) : 0;
    const top = inflow ? biggest / inflow : 0;
    const balances = list.filter((t) => t.balance !== null).map((t) => t.balance);
    const lowBal = balances.length ? balances.filter((b) => b < 1000).length / balances.length : null;
    const medBal = balances.length ? median(balances) : null;
    const monthlyIn = inflow / months, monthlyOut = outflow / months, monthlyLoan = loanOut / months;
    const trust = balanceCheck(txns); // in the order the statement prints them

    const factors = [];
    let pts = 50;
    const add = (p, why, kind) => { pts += p; factors.push({ p, why, kind: kind || (p >= 0 ? "good" : "bad") }); };

    // How long the statement covers.
    if (months >= 6) add(8, `Covers ${Math.round(months)} months, enough to see a pattern`);
    else if (months >= 3) add(4, `Covers ${months.toFixed(1)} months`);
    else add(-6, `Covers only ${Math.max(1, Math.round(spanDays))} days. Ask for 3 to 6 months`, "warn");
    // Money coming in, and how steady it is.
    if (cv !== null) {
      if (cv < 0.25) add(12, "Money in is steady from month to month");
      else if (cv < 0.5) add(5, "Money in changes a little from month to month");
      else add(-8, "Money in jumps up and down between months");
    }
    if (activeShare >= 0.5) add(10, `Money comes in on ${Math.round(activeShare * 100)}% of days: she trades almost every day`);
    else if (activeShare >= 0.25) add(5, `Money comes in on ${Math.round(activeShare * 100)}% of days`);
    else add(-4, `Money comes in on only ${Math.round(activeShare * 100)}% of days`);
    if (inflow && posIn / inflow >= 0.3) add(6, `${Math.round((posIn / inflow) * 100)}% of money in is POS or card sales: real customer payments`);
    if (top > 0.35 && ins.length >= 5) add(-6, `One payment is ${Math.round(top * 100)}% of all money in. Ask what it was`, "warn");
    // Money going out.
    const spend = monthlyIn ? monthlyOut / monthlyIn : 0;
    if (monthlyIn && spend <= 0.9) add(8, `Spends ${Math.round(spend * 100)}% of what comes in, so some is left over`);
    else if (monthlyIn && spend <= 1.05) add(0, `Spends about what comes in (${Math.round(spend * 100)}%)`, "info");
    else if (monthlyIn) add(-10, `Spends more than comes in (${Math.round(spend * 100)}%)`);
    // Other loans, betting and failed payments.
    if (monthlyLoan > 0) {
      const share = monthlyIn ? monthlyLoan / monthlyIn : 1;
      if (share > 0.3) add(-12, `Already repays other loans: about ${naira(monthlyLoan)} a month (${Math.round(share * 100)}% of money in)`);
      else add(2, `Repays other loans on time each month (about ${naira(monthlyLoan)}): a repayment habit`, "good");
    }
    if (loanIn > 0) factors.push({ p: 0, why: `Received ${naira(loanIn)} from lenders in this period. Ask about these loans`, kind: "info" });
    if (betOut > 0) {
      const share = outflow ? betOut / outflow : 0;
      add(share > 0.05 ? -12 : -4, `${naira(betOut)} paid to betting (${(share * 100).toFixed(1)}% of money out)`);
    }
    if (bounces >= 3) add(-8, `${bounces} failed, reversed or returned payments`);
    else if (bounces > 0) add(-2, `${bounces} failed or reversed payment${bounces === 1 ? "" : "s"}`, "warn");
    // The balance.
    if (lowBal !== null) {
      if (lowBal > 0.5) add(-6, "The balance is under ₦1,000 most of the time");
      else if (medBal !== null && medBal >= monthlyOut * 0.25) add(6, `Usually keeps a cushion (middle balance ${naira(medBal)})`);
    }
    // Is the statement what it says it is?
    if (trust !== null) {
      if (trust >= 0.95) factors.push({ p: 0, why: "Balances add up line by line: no sign the statement was edited", kind: "info" });
      else if (trust < 0.8) add(-15, `Balances do not add up on ${Math.round((1 - trust) * 100)}% of lines. Get the statement straight from the bank or POS app`, "warn");
    }

    const score = Math.max(0, Math.min(100, Math.round(pts)));
    const enough = months >= 1 && list.length >= 15;
    const spread = months >= 6 ? 6 : months >= 3 ? 9 : 14;
    const low = Math.max(0, score - spread), high = Math.min(100, score + spread);
    // Balances that do not add up may mean an edited statement: no range until the officer gets a genuine one.
    const doubtful = trust !== null && trust < 0.8;
    const band = doubtful ? "Check the statement first" : !enough ? "Not enough to judge" : score >= 70 ? "Lower risk" : score >= 50 ? "Medium risk" : "Higher risk";
    // A guide to what she could repay: a share of money in, less what she already repays.
    const repayLow = Math.max(0, monthlyIn * 0.08 - monthlyLoan), repayHigh = Math.max(0, monthlyIn * 0.15 - monthlyLoan);
    return {
      from: first, to: last, days: spanDays, months: Math.round(months * 10) / 10, count: list.length,
      inflow: Math.round(inflow), outflow: Math.round(outflow), monthlyIn: Math.round(monthlyIn), monthlyOut: Math.round(monthlyOut),
      posShare: inflow ? Math.round((posIn / inflow) * 100) : 0, activeDays: Math.round(activeShare * 100), steadiness: cv === null ? null : Math.round(cv * 100),
      monthlyLoan: Math.round(monthlyLoan), betting: Math.round(betOut), bounces, medianBalance: medBal === null ? null : Math.round(medBal),
      balancesAddUp: trust === null ? null : Math.round(trust * 100),
      score, low, high, band, enough: enough && !doubtful, doubtful, repayLow: Math.round(repayLow), repayHigh: Math.round(repayHigh),
      factors, source: o.source || "", pages: o.pages || null, at: new Date().toISOString(),
    };
  }

  // A made-up statement for the demo: a food trader paid mostly through a POS, six months.
  function exampleCSV() {
    const lines = ["Transaction Date,Description,Debit,Credit,Balance"];
    let bal = 18500, seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const start = Date.UTC(2026, 5, 1);
    for (let d = 0; d < 183; d++) {
      const day = new Date(start + d * 864e5);
      const ds = `${pad(day.getUTCDate())}/${pad(day.getUTCMonth() + 1)}/${day.getUTCFullYear()}`;
      const sunday = day.getUTCDay() === 0;
      const ev = [];
      // Sales are slower in the rainy months (July to September).
      const slow = day.getUTCMonth() >= 6 && day.getUTCMonth() <= 8 ? 0.8 : 1;
      if (!sunday) {
        const n = 1 + Math.floor(rnd() * 4);
        for (let i = 0; i < n; i++) ev.push(["POS SETTLEMENT MONIEPOINT TERMINAL 2207", 0, Math.round((3000 + rnd() * 9000) * slow)]);
        if (rnd() < 0.3) ev.push(["TRF FROM CUSTOMER ADEBAYO K", 0, Math.round(5000 + rnd() * 15000)]);
      }
      if (day.getUTCDay() === 2 || day.getUTCDay() === 5) ev.push(["TRF TO MILE 12 WHOLESALE TOMATOES", Math.round((38000 + rnd() * 16000) * slow), 0]);
      if (day.getUTCDay() === 6) ev.push(["TRF TO BOLA TRANSPORT DELIVERY", 4500, 0]);
      if (day.getUTCDate() === 17 && day.getUTCMonth() === 7) ev.push(["SPORTYBET WALLET TOPUP", 2000, 0]);
      if (day.getUTCDate() === 5) ev.push(["CARBON LOAN REPAYMENT", 9500, 0]);
      if (day.getUTCDate() === 28) ev.push(["TRF TO LANDLORD SHOP RENT", 15000, 0]);
      if (rnd() < 0.15) ev.push(["AIRTIME PURCHASE", 500 + Math.round(rnd() * 1000), 0]);
      if (day.getUTCDate() === 1) ev.push(["SMS ALERT CHARGES", 80, 0]);
      for (const [desc, dr, cr] of ev) { bal = Math.round((bal + cr - dr) * 100) / 100; lines.push(`${ds},${desc},${dr ? dr.toFixed(2) : ""},${cr ? cr.toFixed(2) : ""},${bal.toFixed(2)}`); }
    }
    return lines.join("\n");
  }

  G.GKStatement = { parseDay, cleanMoney, parseCSV, tableFromItems, mapTable, readFile, readCSVText, analyse, exampleCSV, naira };
})(typeof window !== "undefined" ? window : globalThis);
