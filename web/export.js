/* GreenKudi downloads: screenings as CSV (opens in Excel or Google Sheets) or as a PDF report.
 * The PDF is written here, with no outside library, so it works offline and on any phone. */
(function () {
  "use strict";

  function save(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  // ---------------------------------------------------------------- CSV
  function csv(rows) {
    const cell = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s;
    };
    // A byte-order mark so Excel reads naira signs and accents correctly.
    return new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  }

  // ---------------------------------------------------------------- PDF
  // Helvetica and Helvetica-Bold, WinAnsi text; A4 pages; simple text, rules and score bars.
  const W = 595.28, H = 841.89, M = 48;
  const WIDTHS = (() => {
    // Helvetica glyph widths (per 1000) for 32..126; close enough for wrapping.
    const w = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
    return (ch, bold) => { const c = ch.charCodeAt(0); const v = c >= 32 && c <= 126 ? w[c - 32] : 556; return bold ? v * 1.06 : v; };
  })();
  const textWidth = (s, size, bold) => [...s].reduce((t, ch) => t + WIDTHS(ch, bold), 0) * size / 1000;
  // Text the PDF can show: Latin-1 stays (Yorùbá keeps its accents), the naira sign becomes NGN.
  const clean = (s) => String(s ?? "").replace(/₦/g, "NGN ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/✓/g, "Yes").replace(/✕/g, "No").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
  const esc = (s) => {
    let out = "";
    for (const ch of clean(s)) {
      const c = ch.charCodeAt(0);
      if (ch === "(" || ch === ")" || ch === "\\") out += "\\" + ch;
      else if (c > 126) out += "\\" + c.toString(8).padStart(3, "0");
      else out += ch;
    }
    return out;
  };
  function wrap(s, size, maxW, bold) {
    const words = clean(s).split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (textWidth(t, size, bold) > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  }

  function pdfDoc() {
    const pages = [];
    let ops = null, y = 0;
    const newPage = () => { ops = []; pages.push(ops); y = H - M; };
    newPage();
    const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
    const api = {
      get y() { return y; },
      space(h) { if (y - h < M + 20) newPage(); },
      gap(h) { y -= h; },
      text(s, { size = 10, bold = false, color = "#12271a", x = M, width = W - 2 * M, lead = 1.35 } = {}) {
        for (const line of wrap(s, size, width, bold)) {
          api.space(size * lead);
          y -= size * lead;
          ops.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${esc(line)}) Tj ET`);
        }
      },
      row(cells, { size = 9.5, bold = false, color = "#12271a", widths, lead = 1.3 } = {}) {
        const lines = cells.map((c, i) => wrap(c, size, widths[i] - 6, bold));
        const hgt = Math.max(...lines.map((l) => l.length)) * size * lead + 6;
        api.space(hgt);
        let x = M;
        cells.forEach((c, i) => {
          lines[i].forEach((ln, k) => ops.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg ${(x + 3).toFixed(2)} ${(y - 3 - (k + 1) * size * lead + 2).toFixed(2)} Td (${esc(ln)}) Tj ET`));
          x += widths[i];
        });
        y -= hgt;
        ops.push(`${rgb("#dde9da")} RG 0.6 w ${M} ${y.toFixed(2)} m ${(W - M).toFixed(2)} ${y.toFixed(2)} l S`);
      },
      rule(color = "#c7dbc3") { api.space(8); y -= 6; ops.push(`${rgb(color)} RG 0.8 w ${M} ${y.toFixed(2)} m ${(W - M).toFixed(2)} ${y.toFixed(2)} l S`); y -= 6; },
      bar(label, value, color) {
        api.space(18); y -= 16;
        ops.push(`BT /F1 9.5 Tf ${rgb("#2c4334")} rg ${M} ${(y + 3).toFixed(2)} Td (${esc(label)}) Tj ET`);
        const bx = M + 120, bw = 220;
        ops.push(`${rgb("#e8f5e2")} rg ${bx} ${(y + 2).toFixed(2)} ${bw} 7 re f`);
        ops.push(`${rgb(color)} rg ${bx} ${(y + 2).toFixed(2)} ${(bw * Math.max(0, Math.min(100, value)) / 100).toFixed(2)} 7 re f`);
        ops.push(`BT /F2 10 Tf ${rgb("#12271a")} rg ${bx + bw + 10} ${(y + 2).toFixed(2)} Td (${esc(`${value} / 100`)}) Tj ET`);
      },
      newPage,
      blob(title) {
        const objs = [];
        const add = (s) => { objs.push(s); return objs.length; };
        const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
        const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
        const pagesId = objs.length + 1 + pages.length * 2;
        const kids = [];
        pages.forEach((p, i) => {
          const footer = `BT /F1 8 Tf 0.54 0.61 0.56 rg ${M} 28 Td (${esc(`GreenKudi screening report. Page ${i + 1} of ${pages.length}.`)}) Tj ET`;
          const content = [...p, footer].join("\n");
          const c = add(`<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`);
          kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`));
        });
        add(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`);
        const info = add(`<< /Title (${esc(title)}) /Producer (GreenKudi) >>`);
        const cat = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
        // Every content stream is ASCII, so string length equals byte length.
        let out = "%PDF-1.4\n";
        const offs = [];
        objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
        const xref = out.length;
        out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
        out += `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF`;
        return new Blob([out], { type: "application/pdf" });
      },
    };
    return api;
  }

  window.GKExport = { save, csv, pdfDoc };
})();
