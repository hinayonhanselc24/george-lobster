import { Fragment, useEffect, useMemo, useState } from "react";

  // Prices are editable in the app. Double-check them against your real menu.
  const DEFAULT_ITEMS = [
    { id: "lm-r", cat: "Classic Rolls", name: "Lobster Roll Maine (Regular)", price: 65 },
    { id: "lm-l", cat: "Classic Rolls", name: "Lobster Roll Maine (Large)", price: 95 },
    { id: "lc-r", cat: "Classic Rolls", name: "Lobster Roll Connecticut (Regular)", price: 65 },
    { id: "lc-l", cat: "Classic Rolls", name: "Lobster Roll Connecticut (Large)", price: 95 },
    { id: "sm-r", cat: "Classic Rolls", name: "Shrimp Roll Maine (Regular)", price: 40 },
    { id: "sm-l", cat: "Classic Rolls", name: "Shrimp Roll Maine (Large)", price: 65 },
    { id: "sc-r", cat: "Classic Rolls", name: "Shrimp Roll Connecticut (Regular)", price: 40 },
    { id: "sc-l", cat: "Classic Rolls", name: "Shrimp Roll Connecticut (Large)", price: 65 },
    { id: "lit-r", cat: "Special Rolls", name: "Little Italy Roll (Regular)", price: 65 },
    { id: "lit-l", cat: "Special Rolls", name: "Little Italy Roll (Large)", price: 95 },
    { id: "spy-r", cat: "Special Rolls", name: "Spicy Hot Roll (Regular)", price: 65 },
    { id: "spy-l", cat: "Special Rolls", name: "Spicy Hot Roll (Large)", price: 95 },
    { id: "gch", cat: "Snacks", name: "Grilled Cheese", price: 25 },
    { id: "cod", cat: "Snacks", name: "Cod Bites", price: 45 },
    { id: "gfr", cat: "Sides", name: "Golden Fries", price: 30 },
    { id: "spf", cat: "Sides", name: "Sweet Potato Fries", price: 35 },
    { id: "swb", cat: "Dessert", name: "Sweet Buns", price: 15 },
  ];

  // id -> category, used by the exports
  const CAT_OF = Object.fromEntries(DEFAULT_ITEMS.map((i) => [i.id, i.cat]));

  // ---- Lobster stock monitor ----
  // One pack of lobster is 996 g (almost 1 kg). A Large roll uses 65 g, a Regular roll uses 32 g.
  const PACK_GRAMS = 996;
  const LARGE_GRAMS = 65;
  const REGULAR_GRAMS = 32;
  // Which menu items use lobster from the pack. Add "lit-r", "lit-l", "spy-r", "spy-l" here
  // if the Little Italy and Spicy Hot rolls also use this lobster.
  const LOBSTER_LARGE_IDS = ["lm-l", "lc-l"];
  const LOBSTER_REGULAR_IDS = ["lm-r", "lc-r"];

  // How many whole Large or Regular portions a weight in grams can make
  const portionsFrom = (g) => ({
    large: Math.floor(Math.max(0, g) / LARGE_GRAMS),
    regular: Math.floor(Math.max(0, g) / REGULAR_GRAMS),
  });
  const grams = (n) => `${Math.round(n).toLocaleString("en-US")} g`;

  // Local date (not UTC), so a sale after midnight in Dubai is saved under the right day
  const todayKey = () => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  }

  // Always build the menu from DEFAULT_ITEMS, keeping any prices saved earlier.
  // This also repairs older saved menus that had duplicate ids.
  function loadItems() {
    const stored = load("gl_items", []);
    const saved = {};
    if (Array.isArray(stored)) {
      for (const s of stored) {
        if (s && s.id && Number.isFinite(Number(s.price))) saved[s.id] = Number(s.price);
      }
    }
    return DEFAULT_ITEMS.map((i) => ({
      ...i,
      price: saved[i.id] !== undefined ? saved[i.id] : i.price,
    }));
  }

  const num = (v) => Number(v) || 0;
  const aed = (n) => `AED ${Number(n).toLocaleString("en-US")}`;
  const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

  function downloadFile(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Lobster and shrimp rolls, Maine + Connecticut combined, by size
  const SUMMARY_GROUPS = [
    { label: "Lobster Roll (Regular)", ids: ["lm-r", "lc-r"] },
    { label: "Lobster Roll (Large)", ids: ["lm-l", "lc-l"] },
    { label: "Shrimp Roll (Regular)", ids: ["sm-r", "sc-r"] },
    { label: "Shrimp Roll (Large)", ids: ["sm-l", "sc-l"] },
  ];

  function summarize(items) {
    return SUMMARY_GROUPS.map((g) => {
      const rows = (items || []).filter((it) => g.ids.includes(it.id));
      return {
        label: g.label,
        qty: rows.reduce((s, it) => s + it.qty, 0),
        sales: rows.reduce((s, it) => s + it.qty * it.price, 0),
      };
    });
  }

  // ---- Days of the week and weekly peak day ----
  const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // "2026-12-17" -> a local date (no UTC shift)
  function parseDate(s) {
    const [y, m, d] = String(s).split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }

  // "2026-12-17" -> a UTC-midnight date, so Excel shows the same calendar day in every timezone
  function utcDate(s) {
    const [y, m, d] = String(s).split("-").map(Number);
    return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  }

  function dateKey(d) {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  const dayName = (s) => DAY_NAMES[parseDate(s).getDay()];

  // "2026-12-17" -> "17 Dec" and "17 Dec 2026"
  const fmtShort = (s) => {
    const d = parseDate(s);
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  };
  const fmtLong = (s) => `${fmtShort(s)} ${parseDate(s).getFullYear()}`;

  // Weeks run Monday to Sunday
  function weekStart(s) {
    const d = parseDate(s);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return dateKey(d);
  }

  function weekEnd(startKey) {
    const d = parseDate(startKey);
    d.setDate(d.getDate() + 6);
    return dateKey(d);
  }

  function weeklyStats(history) {
    const map = {};
    for (const h of history) {
      const k = weekStart(h.date);
      if (!map[k]) map[k] = [];
      map[k].push(h);
    }
    return Object.keys(map)
      .sort()
      .reverse() // newest week first
      .map((k) => {
        const days = [...map[k]].sort((a, b) => (a.date < b.date ? -1 : 1));
        const total = days.reduce((s, d) => s + d.total, 0);
        const peak = days.reduce((best, d) => (d.total > best.total ? d : best), days[0]);
        return { start: k, end: weekEnd(k), days, total, peak };
      });
  }

  // Every item across all saved days, best sellers first
  function topSellersOf(history) {
    const map = {};
    for (const h of history) {
      for (const it of h.items || []) {
        if (!map[it.id]) map[it.id] = { id: it.id, name: it.name, qty: 0, sales: 0 };
        map[it.id].qty += it.qty;
        map[it.id].sales += it.qty * it.price;
      }
    }
    return Object.values(map).sort((a, b) => b.qty - a.qty || b.sales - a.sales);
  }

  function WeeklyTable({ history }) {
    if (history.length === 0) return null;
    const weeks = weeklyStats(history);

    // Which weekday is the peak most often?
    const tally = {};
    for (const w of weeks) {
      const n = dayName(w.peak.date);
      tally[n] = (tally[n] || 0) + 1;
    }
    const common = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];

    return (
      <div className="weekly">
        <h2>Weekly peak days</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Week (Mon to Sun)</th>
                <th>Peak day</th>
                <th>Peak sales</th>
                <th>Week total</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <Fragment key={w.start}>
                  <tr>
                    <td>
                      {w.start} to {w.end}
                    </td>
                    <td>
                      <strong>{dayName(w.peak.date)}</strong> {w.peak.date}
                    </td>
                    <td>{aed(w.peak.total)}</td>
                    <td>{aed(w.total)}</td>
                  </tr>
                  <tr className="week-days">
                    <td colSpan={4}>
                      {w.days.map((d) => `${dayName(d.date)} ${aed(d.total)}`).join(" · ")}
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {weeks.length >= 2 && common && (
          <p className="muted hint">
            Most common peak day: <strong>{common[0]}</strong> ({common[1]} of {weeks.length}{" "}
            weeks).
          </p>
        )}
        <p className="muted hint">Only saved days are counted, so a week with missing days may look lower.</p>
      </div>
    );
  }

  // Best-selling items across all saved days
  function TopSellers({ history }) {
    const list = topSellersOf(history).slice(0, 5);
    if (list.length === 0) return null;
    return (
      <div className="weekly">
        <h2>Top sellers</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Item</th>
                <th>Qty</th>
                <th>Sales</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r, i) => (
                <tr key={r.id}>
                  <td>{i + 1}</td>
                  <td>{r.name}</td>
                  <td>{r.qty}</td>
                  <td>{aed(r.sales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // A saved day is marked as slow when lobster roll sales are this much (AED) or less
  const SLOW_LOBSTER_AED = 800;

  function lobsterSalesOf(items) {
    const s = summarize(items);
    return s[0].sales + s[1].sales;
  }

  function SummaryTable({ items, title = "Lobster & shrimp summary", hide = false }) {
    if (hide) return null;
    const s = summarize(items);
    const sumOf = (a, b) => ({
      qty: a.qty + b.qty,
      sales: a.sales + b.sales,
    });
    const lobster = sumOf(s[0], s[1]);
    const shrimp = sumOf(s[2], s[3]);
    return (
      <table className="detail summary">
        <thead>
          <tr>
            <th>{title}</th>
            <th>Qty</th>
            <th>Sales</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{s[0].label}</td>
            <td>{s[0].qty}</td>
            <td>{aed(s[0].sales)}</td>
          </tr>
          <tr>
            <td>{s[1].label}</td>
            <td>{s[1].qty}</td>
            <td>{aed(s[1].sales)}</td>
          </tr>
          <tr className="sum-total">
            <td>Total lobster</td>
            <td>{lobster.qty}</td>
            <td>{aed(lobster.sales)}</td>
          </tr>
          <tr>
            <td>{s[2].label}</td>
            <td>{s[2].qty}</td>
            <td>{aed(s[2].sales)}</td>
          </tr>
          <tr>
            <td>{s[3].label}</td>
            <td>{s[3].qty}</td>
            <td>{aed(s[3].sales)}</td>
          </tr>
          <tr className="sum-total">
            <td>Total shrimp</td>
            <td>{shrimp.qty}</td>
            <td>{aed(shrimp.sales)}</td>
          </tr>
        </tbody>
      </table>
    );
  }

  // ======================================================================
  // EXCEL EXPORT (.xlsx): 4 designed sheets
  //   1. Summary      dashboard cards, roll breakdown, weekly peaks, weekdays, top sellers
  //   2. Daily Sales  one row per saved day with lobster / shrimp / other split
  //   3. Sales Detail every item sold on every day (filterable)
  //   4. Menu Prices  the price list used for this export
  // ======================================================================
  const XL = {
    red: "FFB91C1C",
    dark: "FF7F1D1D",
    ink: "FF111827",
    slate: "FF374151",
    gray: "FF6B7280",
    soft: "FFFEF2F2",
    softEdge: "FFFECACA",
    band: "FFF9FAFB",
    line: "FFE5E7EB",
    white: "FFFFFFFF",
    gold: "FFF59E0B",
    goldSoft: "FFFDE68A",
    amber: "FFFEF3C7",
    amberText: "FF92400E",
    green: "FFDCFCE7",
    greenText: "FF166534",
    mute: "FFF3F4F6",
  };
  const XL_FONT = "Calibri";
  const AED_FMT = '"AED" #,##0';

  const solid = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
  const hair = { style: "thin", color: { argb: XL.line } };

  // Write a value into a cell (or a merged range c1..c2 on one row) and style every cell in it
  function put(ws, r, c1, c2, value, st = {}) {
    if (c2 > c1) ws.mergeCells(r, c1, r, c2);
    ws.getCell(r, c1).value = value;
    for (let c = c1; c <= c2; c++) {
      const x = ws.getCell(r, c);
      x.font = { name: XL_FONT, size: 11, color: { argb: XL.ink }, ...(st.font || {}) };
      if (st.fill) x.fill = solid(st.fill);
      x.alignment = { vertical: "middle", ...(st.align || {}) };
      if (st.border) x.border = st.border;
      if (st.numFmt) x.numFmt = st.numFmt;
    }
  }

  // Red title block with a gold stripe under it
  function banner(ws, lastCol, title, subtitle) {
    put(ws, 1, 1, lastCol, title, {
      fill: XL.dark,
      font: { size: 22, bold: true, color: { argb: XL.white } },
      align: { horizontal: "center" },
    });
    ws.getRow(1).height = 40;
    put(ws, 2, 1, lastCol, subtitle, {
      fill: XL.dark,
      font: { size: 11, color: { argb: XL.softEdge } },
      align: { horizontal: "center" },
    });
    ws.getRow(2).height = 22;
    put(ws, 3, 1, lastCol, "", { fill: XL.gold });
    ws.getRow(3).height = 4;
    ws.getRow(4).height = 10;
  }

  // Dark table header. spans: [fromCol, toCol, text, horizontalAlign?]
  function tHead(ws, r, spans) {
    for (const [a, b, t, h] of spans) {
      put(ws, r, a, b, t, {
        fill: XL.ink,
        font: { bold: true, size: 10, color: { argb: XL.white } },
        align: h ? { horizontal: h } : { horizontal: "left", indent: 1 },
      });
    }
    ws.getRow(r).height = 24;
  }

  // Table row with soft banding. spans: [fromCol, toCol, value, { h, fmt, bold, color, fill }]
  function tRow(ws, r, spans, i, extra = {}) {
    for (const [a, b, v, o = {}] of spans) {
      const color = o.color || extra.color;
      put(ws, r, a, b, v, {
        fill: o.fill || extra.fill || (i % 2 ? XL.band : XL.white),
        font: {
          bold: !!(o.bold || extra.bold),
          ...(color ? { color: { argb: color } } : {}),
        },
        align: o.h ? { horizontal: o.h } : { horizontal: "left", indent: 1 },
        numFmt: o.fmt,
        border: { bottom: hair },
      });
    }
    ws.getRow(r).height = 21;
  }

  // Section title with a red underline
  function section(ws, r, c1, c2, text) {
    put(ws, r, c1, c2, text, {
      font: { size: 14, bold: true, color: { argb: XL.red } },
      align: { horizontal: "left" },
      border: { bottom: { style: "medium", color: { argb: XL.red } } },
    });
    ws.getRow(r).height = 26;
  }

  function note(ws, r, c1, c2, text) {
    put(ws, r, c1, c2, text, {
      font: { italic: true, size: 9, color: { argb: XL.gray } },
      align: { horizontal: "left", wrapText: true },
    });
  }

  // KPI card: three stacked cells (label, big value, small caption)
  function card(ws, r, c, label, value, fmt, sub) {
    const edge = { style: "thin", color: { argb: XL.softEdge } };
    put(ws, r, c, c, label.toUpperCase(), {
      fill: XL.soft,
      font: { size: 9, bold: true, color: { argb: XL.gray } },
      align: { horizontal: "center" },
      border: { top: { style: "medium", color: { argb: XL.red } }, left: edge, right: edge },
    });
    put(ws, r + 1, c, c, value, {
      fill: XL.soft,
      font: { size: 20, bold: true, color: { argb: XL.red } },
      align: { horizontal: "center" },
      numFmt: fmt,
      border: { left: edge, right: edge },
    });
    put(ws, r + 2, c, c, sub || "", {
      fill: XL.soft,
      font: { size: 9, color: { argb: XL.gray } },
      align: { horizontal: "center" },
      border: { bottom: edge, left: edge, right: edge },
    });
    ws.getRow(r).height = 20;
    ws.getRow(r + 1).height = 38;
    ws.getRow(r + 2).height = 18;
  }

  function setupPrint(ws, landscape, titleRow) {
    ws.pageSetup = {
      paperSize: 9, // A4
      orientation: landscape ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0, // as many pages tall as needed
      horizontalCentered: true,
      margins: { left: 0.5, right: 0.5, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
      ...(titleRow ? { printTitlesRow: `${titleRow}:${titleRow}` } : {}),
    };
    ws.headerFooter.oddFooter = "&LFood Truck George Lobster&CSales report&RPage &P of &N";
  }

  async function buildWorkbook(ExcelJS, history, items) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "Food Truck George Lobster";
    wb.title = "Food Truck George Lobster - Sales report";
    wb.created = new Date();

    const sorted = [...history].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const exportedOn = fmtLong(todayKey());
    const sub = `Sheraton Jumeirah · Sales report · exported ${exportedOn}`;

    // Sheets are created now so the tab order is fixed; they are filled below
    const S = wb.addWorksheet("Summary", {
      properties: { tabColor: { argb: XL.red } },
      views: [{ showGridLines: false }],
    });
    const D = wb.addWorksheet("Daily Sales", {
      properties: { tabColor: { argb: XL.gold } },
      views: [{ showGridLines: false, state: "frozen", ySplit: 5 }],
    });
    const L = wb.addWorksheet("Sales Detail", {
      properties: { tabColor: { argb: XL.slate } },
      views: [{ showGridLines: false, state: "frozen", ySplit: 5 }],
    });
    const M = wb.addWorksheet("Menu Prices", {
      properties: { tabColor: { argb: XL.gray } },
      views: [{ showGridLines: false }],
    });

    // ---------------- Numbers used in several sheets ----------------
    const days = sorted.map((h) => {
      const hasItems = !!(h.items && h.items.length);
      const p = summarize(h.items);
      const lobster = p[0].sales + p[1].sales;
      const shrimp = p[2].sales + p[3].sales;
      return {
        h,
        hasItems,
        lobster,
        shrimp,
        other: Math.max(0, h.total - lobster - shrimp),
        status: !hasItems ? "No details" : lobster <= SLOW_LOBSTER_AED ? "Slow day" : "Good day",
      };
    });
    const totalSales = history.reduce((s, h) => s + h.total, 0);
    const totalItems = history.reduce((s, h) => s + h.count, 0);
    const dayCount = history.length;
    const avgDay = dayCount ? totalSales / dayCount : 0;
    const bestDay = history.reduce((b, h) => (!b || h.total > b.total ? h : b), null);
    const slowDays = days.filter((d) => d.status === "Slow day").length;
    const allItems = history.flatMap((h) => h.items || []);
    const allParts = summarize(allItems);
    const lobsterAll = { qty: allParts[0].qty + allParts[1].qty, sales: allParts[0].sales + allParts[1].sales };
    const shrimpAll = { qty: allParts[2].qty + allParts[3].qty, sales: allParts[2].sales + allParts[3].sales };

    // =====================================================
    // Sheet 2: Daily Sales
    // =====================================================
    D.columns = [16, 9, 9, 16, 16, 16, 17, 14].map((width) => ({ width }));
    banner(D, 8, "Daily Sales", `Food Truck George Lobster · exported ${exportedOn}`);
    tHead(D, 5, [
      [1, 1, "Date"],
      [2, 2, "Day", "center"],
      [3, 3, "Items", "center"],
      [4, 4, "Lobster (AED)", "right"],
      [5, 5, "Shrimp (AED)", "right"],
      [6, 6, "Other (AED)", "right"],
      [7, 7, "Total (AED)", "right"],
      [8, 8, "Status", "center"],
    ]);
    const dFirst = 6;
    days.forEach((d, i) => {
      const r = dFirst + i;
      const stFill = d.status === "Slow day" ? XL.amber : d.status === "Good day" ? XL.green : XL.mute;
      const stText = d.status === "Slow day" ? XL.amberText : d.status === "Good day" ? XL.greenText : XL.gray;
      tRow(
        D,
        r,
        [
          [1, 1, utcDate(d.h.date), { fmt: "dd mmm yyyy" }],
          [2, 2, dayName(d.h.date), { h: "center" }],
          [3, 3, d.h.count, { h: "center", fmt: "#,##0" }],
          [4, 4, d.lobster, { h: "right", fmt: AED_FMT }],
          [5, 5, d.shrimp, { h: "right", fmt: AED_FMT }],
          [6, 6, { formula: `MAX(0,G${r}-D${r}-E${r})`, result: d.other }, { h: "right", fmt: AED_FMT }],
          [7, 7, d.h.total, { h: "right", fmt: AED_FMT, bold: true }],
          [8, 8, d.status, { h: "center", bold: true, fill: stFill, color: stText }],
        ],
        i
      );
    });
    const dLast = dFirst + days.length - 1;
    const sumF = (c, result) => ({ formula: `SUM(${c}${dFirst}:${c}${dLast})`, result });
    const avgF = (c, result) => ({ formula: `AVERAGE(${c}${dFirst}:${c}${dLast})`, result });
    const dTot = dLast + 1;
    tRow(
      D,
      dTot,
      [
        [1, 2, "TOTAL"],
        [3, 3, sumF("C", totalItems), { h: "center", fmt: "#,##0" }],
        [4, 4, sumF("D", lobsterAll.sales), { h: "right", fmt: AED_FMT }],
        [5, 5, sumF("E", shrimpAll.sales), { h: "right", fmt: AED_FMT }],
        [6, 6, sumF("F", days.reduce((s, d) => s + d.other, 0)), { h: "right", fmt: AED_FMT }],
        [7, 7, sumF("G", totalSales), { h: "right", fmt: AED_FMT }],
        [8, 8, `${dayCount} day${dayCount === 1 ? "" : "s"}`, { h: "center" }],
      ],
      0,
      { fill: XL.red, bold: true, color: XL.white }
    );
    D.getRow(dTot).height = 26;
    tRow(
      D,
      dTot + 1,
      [
        [1, 2, "AVERAGE PER DAY"],
        [3, 3, avgF("C", dayCount ? totalItems / dayCount : 0), { h: "center", fmt: "#,##0" }],
        [4, 4, avgF("D", dayCount ? lobsterAll.sales / dayCount : 0), { h: "right", fmt: AED_FMT }],
        [5, 5, avgF("E", dayCount ? shrimpAll.sales / dayCount : 0), { h: "right", fmt: AED_FMT }],
        [6, 6, avgF("F", dayCount ? days.reduce((s, d) => s + d.other, 0) / dayCount : 0), { h: "right", fmt: AED_FMT }],
        [7, 7, avgF("G", avgDay), { h: "right", fmt: AED_FMT }],
        [8, 8, ""],
      ],
      0,
      { fill: XL.soft, bold: true }
    );
    note(D, dTot + 3, 1, 8, `Slow day = lobster roll sales of AED ${SLOW_LOBSTER_AED} or less. "Other" is everything that is not a lobster or shrimp roll. The best day is highlighted in gold.`);
    D.getRow(dTot + 3).height = 28;
    if (days.length > 0) {
      D.autoFilter = `A5:H${dLast}`;
      D.addConditionalFormatting({
        ref: `G${dFirst}:G${dLast}`,
        rules: [
          {
            type: "top10",
            rank: 1,
            priority: 1,
            style: {
              font: { bold: true, color: { argb: XL.amberText } },
              fill: { type: "pattern", pattern: "solid", bgColor: { argb: XL.goldSoft } },
            },
          },
        ],
      });
    }
    setupPrint(D, false, 5);

    // =====================================================
    // Sheet 3: Sales Detail
    // =====================================================
    L.columns = [16, 9, 17, 40, 9, 14, 16].map((width) => ({ width }));
    banner(L, 7, "Sales Detail", `Every item sold, day by day · exported ${exportedOn}`);
    tHead(L, 5, [
      [1, 1, "Date"],
      [2, 2, "Day", "center"],
      [3, 3, "Category"],
      [4, 4, "Item"],
      [5, 5, "Qty", "center"],
      [6, 6, "Price (AED)", "right"],
      [7, 7, "Subtotal (AED)", "right"],
    ]);
    let lr = 6;
    const lFirst = lr;
    sorted.forEach((h, g) => {
      const fill = g % 2 ? XL.soft : XL.white; // whole day shares one colour
      const lines = h.items && h.items.length ? h.items : null;
      if (lines) {
        for (const it of lines) {
          tRow(
            L,
            lr,
            [
              [1, 1, utcDate(h.date), { fmt: "dd mmm yyyy" }],
              [2, 2, dayName(h.date), { h: "center" }],
              [3, 3, CAT_OF[it.id] || "Other"],
              [4, 4, it.name],
              [5, 5, it.qty, { h: "center", fmt: "#,##0" }],
              [6, 6, it.price, { h: "right", fmt: AED_FMT }],
              [7, 7, { formula: `E${lr}*F${lr}`, result: it.qty * it.price }, { h: "right", fmt: AED_FMT, bold: true }],
            ],
            0,
            { fill }
          );
          lr++;
        }
      } else {
        tRow(
          L,
          lr,
          [
            [1, 1, utcDate(h.date), { fmt: "dd mmm yyyy" }],
            [2, 2, dayName(h.date), { h: "center" }],
            [3, 3, "-"],
            [4, 4, "(no item details saved)"],
            [5, 5, h.count, { h: "center", fmt: "#,##0" }],
            [6, 6, "", { h: "right" }],
            [7, 7, h.total, { h: "right", fmt: AED_FMT, bold: true }],
          ],
          0,
          { fill }
        );
        lr++;
      }
    });
    const lLast = lr - 1;
    tRow(
      L,
      lr,
      [
        [1, 4, "TOTAL (updates when you filter)"],
        [5, 5, { formula: `SUBTOTAL(109,E${lFirst}:E${lLast})`, result: totalItems }, { h: "center", fmt: "#,##0" }],
        [6, 6, "", { h: "right" }],
        [7, 7, { formula: `SUBTOTAL(109,G${lFirst}:G${lLast})`, result: totalSales }, { h: "right", fmt: AED_FMT }],
      ],
      0,
      { fill: XL.red, bold: true, color: XL.white }
    );
    L.getRow(lr).height = 26;
    if (sorted.length > 0) L.autoFilter = `A5:G${lLast}`;
    setupPrint(L, false, 5);

    // =====================================================
    // Sheet 4: Menu Prices
    // =====================================================
    M.columns = [22, 44, 16].map((width) => ({ width }));
    banner(M, 3, "Menu Prices", `Prices set in the app at export time · ${exportedOn}`);
    tHead(M, 5, [
      [1, 1, "Category"],
      [2, 2, "Item"],
      [3, 3, "Price (AED)", "right"],
    ]);
    let mr = 6;
    const cats = [...new Set(items.map((i) => i.cat))];
    cats.forEach((cat, ci) => {
      const fill = ci % 2 ? XL.soft : XL.white;
      for (const it of items.filter((x) => x.cat === cat)) {
        tRow(
          M,
          mr,
          [
            [1, 1, cat, { bold: true, color: XL.red }],
            [2, 2, it.name],
            [3, 3, num(it.price), { h: "right", fmt: AED_FMT, bold: true }],
          ],
          0,
          { fill }
        );
        mr++;
      }
    });
    setupPrint(M, false, 5);

    // =====================================================
    // Sheet 1: Summary (dashboard)
    // Grid: A margin | B C | D E | F G | H | I margin  (C, E, G are thin spacers)
    // =====================================================
    S.columns = [2, 24, 2, 24, 2, 24, 2, 24, 2].map((width) => ({ width }));
    banner(S, 9, "Food Truck George Lobster", sub);

    section(S, 5, 2, 8, "Key figures");
    S.getRow(5).height = 26;
    const dailyRef = (c) => `'Daily Sales'!${c}${dFirst}:${c}${dLast}`;
    card(
      S, 6, 2, "Total sales",
      days.length ? { formula: `SUM(${dailyRef("G")})`, result: totalSales } : 0,
      AED_FMT, `${dayCount} saved day${dayCount === 1 ? "" : "s"}`
    );
    card(
      S, 6, 4, "Items sold",
      days.length ? { formula: `SUM(${dailyRef("C")})`, result: totalItems } : 0,
      "#,##0", "all categories"
    );
    card(
      S, 6, 6, "Days saved",
      days.length ? { formula: `COUNT(${dailyRef("C")})`, result: dayCount } : 0,
      "0", history.length ? `${fmtShort(sorted[0].date)} to ${fmtLong(sorted[sorted.length - 1].date)}` : ""
    );
    card(
      S, 6, 8, "Average per day",
      days.length ? { formula: `AVERAGE(${dailyRef("G")})`, result: avgDay } : 0,
      AED_FMT, "total sales / days"
    );
    S.getRow(9).height = 10;
    card(
      S, 10, 2, "Best day", bestDay ? bestDay.total : 0, AED_FMT,
      bestDay ? `${dayName(bestDay.date)} · ${fmtLong(bestDay.date)}` : ""
    );
    card(S, 10, 4, "Lobster rolls", lobsterAll.sales, AED_FMT, `${lobsterAll.qty} rolls sold`);
    card(S, 10, 6, "Shrimp rolls", shrimpAll.sales, AED_FMT, `${shrimpAll.qty} rolls sold`);
    card(S, 10, 8, "Slow days", slowDays, "0", `lobster sales AED ${SLOW_LOBSTER_AED} or less`);
    S.getRow(13).height = 14;

    // ---- Roll breakdown ----
    let sr = 14;
    section(S, sr, 2, 8, "Lobster & shrimp rolls (Maine + Connecticut)");
    sr++;
    tHead(S, sr, [
      [2, 3, "Item"],
      [4, 5, "Qty", "center"],
      [6, 7, "Sales", "right"],
      [8, 8, "Share of sales", "right"],
    ]);
    sr++;
    const share = (v) => (totalSales ? v / totalSales : 0);
    const rollRows = [
      [allParts[0].label, allParts[0].qty, allParts[0].sales, false],
      [allParts[1].label, allParts[1].qty, allParts[1].sales, false],
      ["Total lobster", lobsterAll.qty, lobsterAll.sales, true],
      [allParts[2].label, allParts[2].qty, allParts[2].sales, false],
      [allParts[3].label, allParts[3].qty, allParts[3].sales, false],
      ["Total shrimp", shrimpAll.qty, shrimpAll.sales, true],
    ];
    rollRows.forEach(([label, q, s, strong], i) => {
      tRow(
        S,
        sr,
        [
          [2, 3, label],
          [4, 5, q, { h: "center", fmt: "#,##0" }],
          [6, 7, s, { h: "right", fmt: AED_FMT }],
          [8, 8, share(s), { h: "right", fmt: "0.0%" }],
        ],
        i,
        strong ? { fill: XL.soft, bold: true } : {}
      );
      sr++;
    });
    tRow(
      S,
      sr,
      [
        [2, 3, "All saved days (everything sold)"],
        [4, 5, totalItems, { h: "center", fmt: "#,##0" }],
        [6, 7, totalSales, { h: "right", fmt: AED_FMT }],
        [8, 8, totalSales ? 1 : 0, { h: "right", fmt: "0.0%" }],
      ],
      0,
      { fill: XL.red, bold: true, color: XL.white }
    );
    S.getRow(sr).height = 26;
    sr += 2;

    // ---- Weekly peak days ----
    const weeks = weeklyStats(history);
    section(S, sr, 2, 8, "Weekly peak days (Mon to Sun)");
    sr++;
    tHead(S, sr, [
      [2, 3, "Week"],
      [4, 5, "Peak day"],
      [6, 7, "Peak sales", "right"],
      [8, 8, "Week total", "right"],
    ]);
    sr++;
    weeks.forEach((w, i) => {
      tRow(
        S,
        sr,
        [
          [2, 3, `${fmtShort(w.start)} - ${fmtLong(w.end)}`],
          [4, 5, `${dayName(w.peak.date)} ${fmtShort(w.peak.date)}`, { bold: true }],
          [6, 7, w.peak.total, { h: "right", fmt: AED_FMT }],
          [8, 8, w.total, { h: "right", fmt: AED_FMT, bold: true }],
        ],
        i
      );
      sr++;
    });
    const tally = {};
    for (const w of weeks) {
      const n = dayName(w.peak.date);
      tally[n] = (tally[n] || 0) + 1;
    }
    const common = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    note(
      S,
      sr,
      2,
      8,
      (weeks.length >= 2 && common
        ? `Most common peak day: ${common[0]} (${common[1]} of ${weeks.length} weeks). `
        : "") + "Only saved days are counted, so a week with missing days may look lower."
    );
    S.getRow(sr).height = 26;
    sr += 2;

    // ---- Weekday performance ----
    section(S, sr, 2, 8, "Which weekday sells best");
    sr++;
    tHead(S, sr, [
      [2, 3, "Weekday"],
      [4, 5, "Days saved", "center"],
      [6, 7, "Average sales", "right"],
      [8, 8, "Total sales", "right"],
    ]);
    sr++;
    const wd = [1, 2, 3, 4, 5, 6, 0].map((idx) => {
      const list = history.filter((h) => parseDate(h.date).getDay() === idx);
      const total = list.reduce((s, h) => s + h.total, 0);
      return { name: DAY_FULL[idx], n: list.length, total, avg: list.length ? total / list.length : 0 };
    });
    const bestAvg = Math.max(...wd.map((x) => x.avg));
    wd.forEach((x, i) => {
      const isBest = bestAvg > 0 && x.avg === bestAvg;
      tRow(
        S,
        sr,
        [
          [2, 3, x.name, { bold: isBest }],
          [4, 5, x.n, { h: "center", fmt: "0" }],
          [6, 7, x.n ? x.avg : "-", { h: "right", fmt: AED_FMT, bold: isBest }],
          [8, 8, x.n ? x.total : "-", { h: "right", fmt: AED_FMT }],
        ],
        i,
        isBest ? { fill: XL.goldSoft } : {}
      );
      sr++;
    });
    note(S, sr, 2, 8, "The best average weekday is highlighted in gold.");
    sr += 2;

    // ---- Top sellers ----
    const top = topSellersOf(history).slice(0, 10);
    if (top.length) {
      section(S, sr, 2, 8, "Top sellers");
      sr++;
      tHead(S, sr, [
        [2, 5, "Item"],
        [6, 7, "Qty", "center"],
        [8, 8, "Sales", "right"],
      ]);
      sr++;
      top.forEach((t, i) => {
        tRow(
          S,
          sr,
          [
            [2, 5, `${i + 1}.  ${t.name}`, { bold: i === 0 }],
            [6, 7, t.qty, { h: "center", fmt: "#,##0" }],
            [8, 8, t.sales, { h: "right", fmt: AED_FMT }],
          ],
          i,
          i === 0 ? { fill: XL.goldSoft } : {}
        );
        sr++;
      });
      sr++;
    }

    note(S, sr, 2, 8, `Food Truck George Lobster · Sheraton Jumeirah · generated ${exportedOn}. All amounts are in AED.`);
    setupPrint(S, false, 0);

    return wb.xlsx.writeBuffer();
  }

  // Lobster in the chiller lasts 3 days
  const SHELF_LIFE_DAYS = 3;

  // Grams of lobster used by a list of sold items
  function lobsterGramsOf(items) {
    let g = 0;
    for (const it of items || []) {
      if (LOBSTER_LARGE_IDS.includes(it.id)) g += it.qty * LARGE_GRAMS;
      else if (LOBSTER_REGULAR_IDS.includes(it.id)) g += it.qty * REGULAR_GRAMS;
    }
    return g;
  }

  // Looks at saved days (by weekday and peak day) and says how many packs to have in the chiller
  function ChillerPlanner({ history, stockG }) {
    const withItems = history.filter((h) => h.items && h.items.length > 0);
    if (withItems.length === 0) {
      return (
        <p className="muted hint">
          Save a few days to see how many packs to prepare for the next {SHELF_LIFE_DAYS} days.
        </p>
      );
    }

    const used = withItems.map((h) => ({ day: parseDate(h.date).getDay(), g: lobsterGramsOf(h.items) }));
    const overallAvg = used.reduce((s, x) => s + x.g, 0) / used.length;
    const overallMax = Math.max(...used.map((x) => x.g));

    // Average and busiest lobster use for a weekday (falls back to all days if that weekday has no data)
    const statsFor = (idx) => {
      const list = used.filter((x) => x.day === idx).map((x) => x.g);
      if (list.length === 0) return { avg: overallAvg, max: overallMax, n: 0 };
      return { avg: list.reduce((s, v) => s + v, 0) / list.length, max: Math.max(...list), n: list.length };
    };

    // The weekday that is most often the peak day of the week
    const tally = {};
    for (const w of weeklyStats(history)) {
      const k = parseDate(w.peak.date).getDay();
      tally[k] = (tally[k] || 0) + 1;
    }
    const topPeak = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    const peakIdx = topPeak ? Number(topPeak[0]) : null;

    const base = parseDate(todayKey());
    const dayAt = (i) => {
      const d = new Date(base);
      d.setDate(d.getDate() + i);
      return d;
    };

    const plan = Array.from({ length: SHELF_LIFE_DAYS }, (_, i) => {
      const d = dayAt(i);
      return { key: dateKey(d), isPeak: d.getDay() === peakIdx, ...statsFor(d.getDay()) };
    });
    const expectedG = plan.reduce((s, p) => s + p.avg, 0);
    const busyG = plan.reduce((s, p) => s + p.max, 0);
    const packsOf = (g) => (g / PACK_GRAMS).toFixed(1);
    const plural = (n) => `${n} pack${n === 1 ? "" : "s"}`;

    const addExpected = Math.ceil(Math.max(0, expectedG - stockG) / PACK_GRAMS);
    const addBusy = Math.ceil(Math.max(0, busyG - stockG) / PACK_GRAMS);
    let advice;
    let tone = "";
    if (addExpected > 0) {
      tone = "warn";
      advice =
        `Add ${plural(addExpected)} to the chiller to cover the expected ${SHELF_LIFE_DAYS} days` +
        (addBusy > addExpected ? ` (${plural(addBusy)} to be safe if it gets busy).` : ".");
    } else if (addBusy > 0) {
      advice = `The chiller covers the expected ${SHELF_LIFE_DAYS} days. If it gets busy, add ${plural(addBusy)}.`;
    } else {
      const spare = Math.floor((stockG - busyG) / PACK_GRAMS);
      if (spare >= 1) {
        tone = "warn";
        advice = `The chiller has about ${plural(spare)} more than even a busy ${SHELF_LIFE_DAYS} days needs. Don't add more, the lobster expires in ${SHELF_LIFE_DAYS} days.`;
      } else {
        advice = `The chiller covers the next ${SHELF_LIFE_DAYS} days, even if it gets busy.`;
      }
    }

    // Next peak day within the coming week
    let nextPeak = null;
    if (peakIdx !== null) {
      for (let i = 0; i < 7; i++) {
        if (dayAt(i).getDay() === peakIdx) {
          nextPeak = { i, key: dateKey(dayAt(i)), ...statsFor(peakIdx) };
          break;
        }
      }
    }
    const when = (i) => (i === 0 ? "today" : i === 1 ? "tomorrow" : `in ${i} days`);

    return (
      <div className="planner">
        <h3>Prepare for the next {SHELF_LIFE_DAYS} days</h3>
        <div className="table-wrap">
          <table className="detail">
            <thead>
              <tr>
                <th>Day</th>
                <th>Expected</th>
                <th>Busy day</th>
              </tr>
            </thead>
            <tbody>
              {plan.map((p) => {
                const por = portionsFrom(p.avg);
                return (
                  <tr key={p.key}>
                    <td>
                      {dayName(p.key)} {fmtShort(p.key)}
                      {p.isPeak && <span className="peak-badge">Peak day</span>}
                    </td>
                    <td>
                      <strong>{packsOf(p.avg)} packs</strong>
                      <small>
                        ≈ {por.large} Large or {por.regular} Regular
                      </small>
                    </td>
                    <td>
                      <strong>{packsOf(p.max)} packs</strong>
                      <small>{p.n === 0 ? "estimate, no data yet" : `best ${dayName(p.key)} so far`}</small>
                    </td>
                  </tr>
                );
              })}
              <tr className="sum-total">
                <td>Total {SHELF_LIFE_DAYS} days</td>
                <td>{packsOf(expectedG)} packs</td>
                <td>{packsOf(busyG)} packs</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className={tone === "warn" ? "slow-note" : "plan-ok"}>
          In the chiller now: <strong>{packsOf(stockG)} packs</strong>. {advice}
        </p>

        {nextPeak && (
          <p className="muted hint">
            Next peak day: <strong>{DAY_FULL[peakIdx]} {fmtShort(nextPeak.key)}</strong> ({when(nextPeak.i)}). Expect about{" "}
            {packsOf(nextPeak.avg)} packs, busiest {DAY_FULL[peakIdx]} so far {packsOf(nextPeak.max)} packs.
          </p>
        )}
        <p className="muted hint">
          Based on your saved days (Large {LARGE_GRAMS} g, Regular {REGULAR_GRAMS} g per roll). The more days you
          save, the better the forecast.
        </p>
      </div>
    );
  }

  // Shows how many portions one pack makes, how much lobster is used today and what is left
  function LobsterStock({ packs, setPacks, chillerDate, setChillerDate, history, largeSold, regularSold }) {
    const packsNum = Math.max(0, num(packs));
    const stockG = Math.round(packsNum * PACK_GRAMS);
    const usedG = largeSold * LARGE_GRAMS + regularSold * REGULAR_GRAMS;
    const leftG = stockG - usedG;
    const short = leftG < 0;
    const low = !short && stockG > 0 && leftG <= PACK_GRAMS * 0.2;
    const left = portionsFrom(leftG);
    const perPack = portionsFrom(PACK_GRAMS);
    const packsOpened = Math.ceil(usedG / PACK_GRAMS);
    const pct = stockG > 0 ? Math.min(100, Math.round((usedG / stockG) * 100)) : usedG > 0 ? 100 : 0;

    // Use-by date: packs last 3 days in the chiller
    const useBy = parseDate(chillerDate || todayKey());
    useBy.setDate(useBy.getDate() + SHELF_LIFE_DAYS);
    const daysLeft = Math.round((useBy - parseDate(todayKey())) / 86400000);
    const useByKey = dateKey(useBy);
    const expiryClass = daysLeft < 0 ? "bad" : daysLeft <= 1 ? "warn" : "ok";
    const expiryText =
      daysLeft < 0
        ? `Expired ${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago. Check before selling.`
        : daysLeft === 0
          ? "Use today, expires today."
          : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left.`;

    return (
      <section className="lobster-box">
        <h2>Lobster in the chiller</h2>
        <p className="muted hint">
          Ready-to-sell lobster in the chiller lasts {SHELF_LIFE_DAYS} days. 1 pack = {PACK_GRAMS} g → about <strong>{perPack.large} Large</strong> ({LARGE_GRAMS} g each) or{" "}
          <strong>{perPack.regular} Regular</strong> ({REGULAR_GRAMS} g each) rolls.
        </p>

        <label className="packs-input">
          Packs in chiller
          <input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={packs}
            onChange={(e) => setPacks(e.target.value)}
          />
          <span className="muted">= {grams(stockG)}</span>
        </label>

        <div className="packs-input">
          <label>
            Oldest packs put in chiller on
            <input
              type="date"
              max={todayKey()}
              value={chillerDate}
              onChange={(e) => setChillerDate(e.target.value || todayKey())}
            />
          </label>
          {stockG > 0 && (
            <span className={`expiry ${expiryClass}`}>
              Use by {dayName(useByKey)} {fmtShort(useByKey)} · {expiryText}
            </span>
          )}
        </div>

        <div className="lobster-grid">
          <div>
            <span>Used today</span>
            <strong>{grams(usedG)}</strong>
            <small>
              {largeSold} Large · {regularSold} Regular
            </small>
          </div>
          <div>
            <span>Packs opened</span>
            <strong>{packsOpened}</strong>
            <small>{(usedG / PACK_GRAMS).toFixed(2)} packs used</small>
          </div>
          <div className={short ? "bad" : low ? "warn" : ""}>
            <span>Lobster left</span>
            <strong>{short ? "0 g" : grams(leftG)}</strong>
            <small>{short ? "Out of lobster" : `${(leftG / PACK_GRAMS).toFixed(2)} packs`}</small>
          </div>
        </div>

        <div className="lobster-left">
          Portions left: <strong>{left.large} Large</strong> or <strong>{left.regular} Regular</strong>
        </div>

        <div className="bar">
          <div className={short ? "fill bad" : low ? "fill warn" : "fill"} style={{ width: `${pct}%` }} />
        </div>

        {short && (
          <p className="slow-note">
            Not enough lobster: today's sales need {grams(usedG)} but you only have {grams(stockG)}. Short by{" "}
            {grams(-leftG)}. Check the packs on hand or the quantities.
          </p>
        )}
        {low && (
          <p className="slow-note">
            Running low: only {grams(leftG)} left. Add another pack to the chiller soon.
          </p>
        )}

        <ChillerPlanner history={history} stockG={stockG} />
      </section>
    );
  }

  // Turns text like "3+3+3+3" into 12. Only numbers, + and − are allowed.
  function evalSum(text) {
    const parts = String(text).replace(/\s+/g, "").match(/[+-]?\d+/g);
    if (!parts) return 0;
    const sum = parts.reduce((s, p) => s + Number(p), 0);
    return Math.min(9999, Math.max(0, Math.floor(sum)));
  }

  // Quantity box: type a number or a sum. The box keeps exactly what you typed (like 2+3),
  // while the totals use the result (5). Both are saved, so a refresh changes nothing.
  function QtyInput({ value, text, onType, label }) {
    const shown = text ?? String(value);

    return (
      <input
        type="text"
        className="qty-input"
        value={shown}
        style={shown.length > 4 ? { width: `${Math.min(shown.length, 12) + 1}ch` } : undefined}
        onFocus={(e) => {
          // A plain number gets selected so you can type over it; a sum stays so you can add to it
          if (/^\d*$/.test(shown)) e.target.select();
        }}
        onChange={(e) => onType(e.target.value.replace(/[^\d+\-\s]/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.target.blur();
        }}
        aria-label={label}
      />
    );
  }

  // Secret word needed to edit prices, edit a saved day or delete a saved day
  const SECRET_WORD = "hanselpogi";

  // After 5 wrong tries the secret word locks for 5 seconds. Every wrong try after that adds 5 more seconds
  // (6th wrong = 10 seconds, 7th = 15 seconds, and so on). A correct word resets everything.
  const MAX_ATTEMPTS = 5;
  const LOCK_STEP_SECONDS = 5;

  let dialogCounter = 0;

  // Pop-up used for every question the app asks (confirmations and the secret word)
  function Modal({ dialog, onClose, lock, onFail, onSuccess }) {
    const [value, setValue] = useState("");
    const [error, setError] = useState("");
    const isSecret = dialog.kind === "secret";

    // Countdown while locked out after too many wrong tries
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
      setNow(Date.now());
      if (lock.until <= Date.now()) return undefined;
      const t = setInterval(() => setNow(Date.now()), 250);
      return () => clearInterval(t);
    }, [lock.until]);
    const remaining = Math.max(0, Math.ceil((lock.until - now) / 1000));
    const locked = isSecret && remaining > 0;

    const submit = () => {
      if (locked) return;
      if (isSecret && value.trim().toLowerCase() !== SECRET_WORD) {
        const left = MAX_ATTEMPTS - (lock.fails + 1);
        onFail();
        setValue("");
        setError(
          left > 0
            ? `Wrong secret word. ${left} attempt${left === 1 ? "" : "s"} left.`
            : ""
        );
        return;
      }
      if (isSecret) onSuccess();
      onClose(true);
    };

    useEffect(() => {
      const onKey = (e) => {
        if (e.key === "Escape") onClose(false);
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    return (
      <div
        className="modal-backdrop"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose(false);
        }}
      >
        <div className="modal" role="dialog" aria-modal="true" aria-label={dialog.title}>
          <h3>{dialog.title}</h3>
          {dialog.message && <p className="modal-message">{dialog.message}</p>}

          {isSecret && (
            <>
              <input
                type="password"
                className="modal-input"
                placeholder="Secret word"
                disabled={locked}
                autoFocus
                autoComplete="off"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit();
                }}
              />
              {locked ? (
                <p className="modal-error">
                  Too many wrong attempts. Try again in {remaining} second
                  {remaining === 1 ? "" : "s"}.
                </p>
              ) : (
                (error ? (
                  <p className="modal-error">{error}</p>
                ) : lock.fails >= MAX_ATTEMPTS ? (
                  <p className="modal-error">
                    One more wrong attempt locks you for{" "}
                    {(lock.fails - MAX_ATTEMPTS + 2) * LOCK_STEP_SECONDS} seconds.
                  </p>
                ) : null)
              )}
            </>
          )}

          <div className="modal-actions">
            <button onClick={() => onClose(false)}>Cancel</button>
            <button
              className={dialog.danger ? "primary danger-solid" : "primary"}
              onClick={submit}
              disabled={locked}
              autoFocus={!isSecret}
            >
              {dialog.confirmText || "OK"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  export default function App() {
    const [items, setItems] = useState(loadItems);
    const [qty, setQty] = useState(() => load("gl_qty", {}));
  // What was typed in each quantity box, e.g. "2+3"
  const [qtyText, setQtyText] = useState(() => load("gl_qty_text", {}));
    const [history, setHistory] = useState(() => load("gl_history", []));
    const [editing, setEditing] = useState(false);

    // Which saved day is expanded to show what was sold
    const [openDate, setOpenDate] = useState(null);

    // Editing a saved day: the original date identifies the row, draft holds the changes
    const [editDate, setEditDate] = useState(null);
    const [draft, setDraft] = useState({ date: "", count: 0, total: 0 });

    // The pop-up currently shown (null = none)
    const [dialog, setDialog] = useState(null);

    // Date the current sales will be saved under (null = today). Lets you close a day you forgot.
    const [closeDate, setCloseDate] = useState(null);

    // Packs of lobster on hand (kept as typed text so the box can be cleared and retyped)
    const [packs, setPacks] = useState(() => String(load("gl_packs", "1")));

    // Day the oldest packs went into the chiller (they last 3 days)
    const [chillerDate, setChillerDate] = useState(() => String(load("gl_chiller_date", todayKey())));

    // Wrong-secret-word tracking (kept in the browser so closing the pop-up or refreshing doesn't reset it)
    const [lock, setLock] = useState(() => {
      const l = load("gl_lock", null);
      return l && typeof l === "object"
        ? { fails: num(l.fails), level: num(l.level), until: num(l.until) }
        : { fails: 0, level: 0, until: 0 };
    });

    const registerFail = () =>
      setLock((l) => {
        const fails = l.fails + 1;
        if (fails >= MAX_ATTEMPTS) {
          const seconds = (fails - MAX_ATTEMPTS + 1) * LOCK_STEP_SECONDS;
          return { ...l, fails, until: Date.now() + seconds * 1000 };
        }
        return { ...l, fails };
      });

    const registerSuccess = () => setLock({ fails: 0, level: 0, until: 0 });

    useEffect(() => save("gl_items", items), [items]);
    useEffect(() => save("gl_qty", qty), [qty]);
  useEffect(() => save("gl_qty_text", qtyText), [qtyText]);
    useEffect(() => save("gl_history", history), [history]);
    useEffect(() => save("gl_lock", lock), [lock]);
    useEffect(() => save("gl_packs", packs), [packs]);
    useEffect(() => save("gl_chiller_date", chillerDate), [chillerDate]);

    // Pop-ups that return a promise: true = confirmed, false = cancelled
    const confirmModal = (opts) =>
      new Promise((resolve) =>
        setDialog({ id: ++dialogCounter, kind: "confirm", ...opts, resolve })
      );

    const secretModal = () =>
      new Promise((resolve) =>
        setDialog({
          id: ++dialogCounter,
          kind: "secret",
          title: "Secret word needed",
          message: "Enter the secret word to continue.",
          confirmText: "Continue",
          resolve,
        })
      );

    const closeDialog = (result) => {
      if (!dialog) return;
      dialog.resolve(result);
      setDialog(null);
    };

    // + and − replace a typed sum with the new number
    const change = (id, delta) => {
      setQty((q) => ({ ...q, [id]: Math.max(0, (q[id] || 0) + delta) }));
      setQtyText(({ [id]: _, ...rest }) => rest);
    };

    // Typed in the box: keep the text as written and count its result
    const typeQty = (id, text) => {
      setQtyText((t) => ({ ...t, [id]: text }));
      setQty((q) => ({ ...q, [id]: evalSum(text) }));
    };

    // While typing, the raw text is kept so the field can be cleared and retyped
    const setPrice = (id, value) =>
      setItems((list) => list.map((i) => (i.id === id ? { ...i, price: value } : i)));

    const toggleEditing = async () => {
      if (!editing && !(await secretModal())) return; // ask only when turning edit mode on
      if (editing) {
        // Leaving edit mode: turn typed text into real numbers
        setItems((list) => list.map((i) => ({ ...i, price: Math.max(0, num(i.price)) })));
      }
      setEditing((e) => !e);
    };

    const { total, count } = useMemo(() => {
      let t = 0;
      let c = 0;
      for (const i of items) {
        const n = qty[i.id] || 0;
        t += n * num(i.price);
        c += n;
      }
      return { total: t, count: c };
    }, [items, qty]);

    const categories = [...new Set(items.map((i) => i.cat))];

    // Today's lobster and shrimp so far (live)
    const todaySold = items
      .filter((i) => (qty[i.id] || 0) > 0)
      .map((i) => ({ id: i.id, name: i.name, price: num(i.price), qty: qty[i.id] }));
    const todayParts = summarize(todaySold);
    const todayLobsterQty = todayParts[0].qty + todayParts[1].qty;
    const todayLobster = todayParts[0].sales + todayParts[1].sales;
    const todayShrimpQty = todayParts[2].qty + todayParts[3].qty;
    const todayShrimp = todayParts[2].sales + todayParts[3].sales;

    // Lobster used today (grams) and what is left in the packs on hand
    const largeSold = LOBSTER_LARGE_IDS.reduce((s, id) => s + (qty[id] || 0), 0);
    const regularSold = LOBSTER_REGULAR_IDS.reduce((s, id) => s + (qty[id] || 0), 0);
    const lobsterUsedG = largeSold * LARGE_GRAMS + regularSold * REGULAR_GRAMS;
    const lobsterLeftG = Math.round(Math.max(0, num(packs)) * PACK_GRAMS) - lobsterUsedG;
    const lobsterLeftPacks = Math.max(0, Math.round((lobsterLeftG / PACK_GRAMS) * 100) / 100);
    const lobsterLeftText =
      lobsterLeftG < 0
        ? `0 packs (short by ${grams(-lobsterLeftG)})`
        : `${lobsterLeftPacks.toFixed(2)} packs (${grams(lobsterLeftG)})`;

    const closeDay = async () => {
      if (count === 0) return;

      // Save what was sold, with the price at the time, so later price changes don't alter history
      const sold = items
        .filter((i) => (qty[i.id] || 0) > 0)
        .map((i) => ({
          id: i.id,
          name: i.name,
          price: num(i.price),
          qty: qty[i.id],
        }));

      const date = closeDate || todayKey();
      const existing = history.find((x) => x.date === date);

      let entry = { date, total, count, items: sold };

      if (existing) {
        const ok = await confirmModal({
          title: "This day is already saved",
          message:
            `${date} is already saved (${existing.count} items, ${aed(existing.total)}).\n\n` +
            `Add today's sales (${count} items, ${aed(total)}) to that day?\n\n` +
            `Lobster left after this: ${lobsterLeftText}`,
          confirmText: "Add to that day",
        });
        if (!ok) return;

        // Merge item lines by id and price
        const merged = [...(existing.items || []).map((x) => ({ ...x }))];
        for (const s of sold) {
          const match = merged.find((m) => m.id === s.id && m.price === s.price);
          if (match) match.qty += s.qty;
          else merged.push({ ...s });
        }
        entry = {
          date,
          total: existing.total + total,
          count: existing.count + count,
          items: merged,
        };
      } else {
        const ok = await confirmModal({
          title: "Close the day?",
          message:
            `Save ${count} items, ${aed(total)} for ${date} (${dayName(date)}).\n\n` +
            `Lobster left after this: ${lobsterLeftText}`,
          confirmText: "Close day & save",
        });
        if (!ok) return;
      }

      setHistory((h) => [entry, ...h.filter((x) => x.date !== date)].sort(byDateDesc));
      setCloseDate(null);
      setQty({});
      setQtyText({});
      setPacks(String(lobsterLeftPacks)); // leftover lobster carries over to the next day
      if (lobsterLeftPacks === 0) setChillerDate(todayKey()); // empty chiller: next packs start fresh
    };

    const resetToday = async () => {
      if (count === 0) return;
      const ok = await confirmModal({
        title: "Reset counts?",
        message: "All of today's counts will be set back to zero.",
        confirmText: "Reset",
        danger: true,
      });
      if (!ok) return;
      setQty({});
      setQtyText({});
    };

    // Saved days: view / edit / delete
    const toggleOpen = (date) => setOpenDate((d) => (d === date ? null : date));

    const startEdit = async (h) => {
      if (!(await secretModal())) return;
      setEditDate(h.date);
      setDraft({ date: h.date, count: h.count, total: h.total });
    };

    const cancelEdit = () => setEditDate(null);

    const saveEdit = async () => {
      if (!draft.date) return;
      const original = history.find((x) => x.date === editDate);
      if (!original) return;

      // Changing to a date that already has a saved day would replace that day
      if (draft.date !== editDate && history.some((x) => x.date === draft.date)) {
        const ok = await confirmModal({
          title: "Replace saved day?",
          message: `${draft.date} already has a saved day. Replace it with this one?`,
          confirmText: "Replace",
          danger: true,
        });
        if (!ok) return;
      }

      const updated = {
        ...original, // keeps the saved list of items sold
        date: draft.date,
        count: Math.max(0, num(draft.count)),
        total: Math.max(0, num(draft.total)),
      };
      setHistory((h) =>
        [
          updated,
          // remove the original row, and any other row that already uses the new date
          ...h.filter((x) => x.date !== editDate && x.date !== updated.date),
        ].sort(byDateDesc)
      );
      if (openDate === editDate) setOpenDate(updated.date);
      setEditDate(null);
    };

    const deleteDay = async (date) => {
      if (!(await secretModal())) return;
      const ok = await confirmModal({
        title: "Delete saved day?",
        message: `The saved day ${date} will be deleted. This cannot be undone.`,
        confirmText: "Delete",
        danger: true,
      });
      if (!ok) return;
      setHistory((h) => h.filter((x) => x.date !== date));
      if (editDate === date) setEditDate(null);
      if (openDate === date) setOpenDate(null);
    };

    // Export CSV (Date, Day, Category, Food, Qty, Price, Subtotal + totals at the bottom)
    const exportCsv = () => {
      const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
      const rows = [["Date", "Day", "Category", "Food", "Qty", "Price", "Subtotal"]];
      // Written as text so Excel never turns the date into a number that shows #####
      const dateText = (d) => `="${d}"`;
      const allSummary = summarize(history.flatMap((h) => h.items || []));
      const totalRows = [
        [],
        ["ALL DAYS TOTAL"],
        ...allSummary.map((s) => ["", "", "", s.label, s.qty, "", s.sales]),
        [
          "",
          "",
          "",
          "All saved days (everything sold)",
          history.reduce((s, h) => s + h.count, 0),
          "",
          history.reduce((s, h) => s + h.total, 0),
        ],
      ];
      for (const h of [...history].sort((a, b) => (a.date < b.date ? -1 : 1))) {
        if (h.items && h.items.length) {
          for (const it of h.items) {
            rows.push([
              dateText(h.date),
              dayName(h.date),
              CAT_OF[it.id] || "Other",
              it.name,
              it.qty,
              it.price,
              it.qty * it.price,
            ]);
          }
        } else {
          rows.push([dateText(h.date), dayName(h.date), "", "(no item details)", h.count, "", h.total]);
        }
      }
      downloadFile(
        `george-lobster-sales-${todayKey()}.csv`,
        "\uFEFF" + [...rows, ...totalRows].map((r) => r.map(q).join(",")).join("\n"),
        "text/csv"
      );
    };

    // Excel export (.xlsx): 4 designed sheets, see buildWorkbook above
    const exportExcel = async () => {
      const ExcelJS = (await import("exceljs")).default;
      const buffer = await buildWorkbook(ExcelJS, history, items);
      downloadFile(
        `george-lobster-sales-${todayKey()}.xlsx`,
        buffer,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
    };

    const grandTotal = history.reduce((sum, h) => sum + h.total, 0);

    return (
      <div className="gl">
        <style>{css}</style>

        <header>
          <h1>Food Truck George Lobster</h1>
          <p>Sheraton Jumeirah · Daily sales calculator</p>
        </header>

        <section className="summary">
          <div>
            <span>Today's sales</span>
            <strong>{aed(total)}</strong>
          </div>
          <div>
            <span>Items sold</span>
            <strong>{count}</strong>
          </div>
        </section>

        <div className="actions">
          <button onClick={toggleEditing}>
            {editing ? "Done editing prices" : "Edit prices"}
          </button>
          <button onClick={resetToday}>Reset counts</button>
          <button className="primary" onClick={closeDay}>
            Close day &amp; save
          </button>
        </div>

        <div className="today-box">
          <div>
            <span>Lobster rolls today</span>
            <strong>
              {todayLobsterQty} · {aed(todayLobster)}
            </strong>
          </div>
          <div>
            <span>Shrimp rolls today</span>
            <strong>
              {todayShrimpQty} · {aed(todayShrimp)}
            </strong>
          </div>
        </div>

        <LobsterStock
          packs={packs}
          setPacks={setPacks}
          chillerDate={chillerDate}
          setChillerDate={setChillerDate}
          history={history}
          largeSold={largeSold}
          regularSold={regularSold}
        />

        {count > 0 && todayLobster <= SLOW_LOBSTER_AED && (
          <p className="slow-note">
            Lobster sales so far: {aed(todayLobster)}. If it stays at AED {SLOW_LOBSTER_AED} or
            lower, this day will be saved as a slow day.
          </p>
        )}

        <div className="close-date">
          <label>
            Close day for:
            <input
              type="date"
              max={todayKey()}
              value={closeDate || todayKey()}
              onChange={(e) => setCloseDate(e.target.value || null)}
            />
          </label>
          <span>({dayName(closeDate || todayKey())})</span>
        </div>

        {categories.map((cat) => (
          <section key={cat} className="cat">
            <h2>{cat}</h2>
            {items
              .filter((i) => i.cat === cat)
              .map((i) => {
                const n = qty[i.id] || 0;
                return (
                  <div key={i.id} className="row">
                    <div className="info">
                      <div className="name">{i.name}</div>
                      {editing ? (
                        <label className="price-edit">
                          AED
                          <input
                            type="number"
                            min="0"
                            inputMode="decimal"
                            value={i.price}
                            onChange={(e) => setPrice(i.id, e.target.value)}
                          />
                        </label>
                      ) : (
                        <div className="price">{aed(i.price)}</div>
                      )}
                    </div>
                    <div className="counter">
                      <button onClick={() => change(i.id, -1)}>−</button>
                      <QtyInput
                        value={n}
                        text={qtyText[i.id]}
                        onType={(t) => typeQty(i.id, t)}
                        label={`Quantity for ${i.name}`}
                      />
                      <button onClick={() => change(i.id, 1)}>+</button>
                    </div>
                    <div className="line">{aed(n * num(i.price))}</div>
                  </div>
                );
              })}
          </section>
        ))}

        <section className="cat">
          <h2>Saved days</h2>
          {history.length === 0 ? (
            <p className="muted">No saved days yet.</p>
          ) : (
            <>
              <p className="muted hint">Click a date to see what was sold that day.</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => {
                      const isOpen = openDate === h.date;
                      const lobsterSales = lobsterSalesOf(h.items);
                      const slow =
                        h.items && h.items.length > 0 && lobsterSales <= SLOW_LOBSTER_AED;
                      const itemsTotal = (h.items || []).reduce(
                        (s, it) => s + it.qty * it.price,
                        0
                      );
                      const mismatch =
                        h.items && h.items.length > 0 && itemsTotal !== h.total;
                      return (
                        <Fragment key={h.date}>
                          {editDate === h.date ? (
                            <tr className="editing-row">
                              <td>
                                <input
                                  type="date"
                                  value={draft.date}
                                  onChange={(e) =>
                                    setDraft((d) => ({ ...d, date: e.target.value }))
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  min="0"
                                  className="narrow"
                                  value={draft.count}
                                  onChange={(e) =>
                                    setDraft((d) => ({ ...d, count: e.target.value }))
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  min="0"
                                  className="narrow"
                                  value={draft.total}
                                  onChange={(e) =>
                                    setDraft((d) => ({ ...d, total: e.target.value }))
                                  }
                                />
                              </td>
                              <td className="row-actions">
                                <button className="primary" onClick={saveEdit}>
                                  Save
                                </button>
                                <button onClick={cancelEdit}>Cancel</button>
                              </td>
                            </tr>
                          ) : (
                            <tr className={isOpen ? "open-row" : ""}>
                              <td>
                                <button
                                  className="link"
                                  onClick={() => toggleOpen(h.date)}
                                  aria-expanded={isOpen}
                                >
                                  {isOpen ? "▾" : "▸"} {h.date} ({dayName(h.date)})
                                </button>
                              </td>
                              <td>{h.count}</td>
                              <td>
                                {aed(h.total)}
                                {slow && <span className="slow-badge">Slow day</span>}
                              </td>
                              <td className="row-actions">
                                <button onClick={() => startEdit(h)}>Edit</button>
                                <button
                                  className="danger"
                                  onClick={() => deleteDay(h.date)}
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          )}

                          {isOpen && editDate !== h.date && (
                            <tr className="detail-row">
                              <td colSpan={4}>
                                {h.items && h.items.length > 0 ? (
                                  <>
                                    <SummaryTable items={h.items} />
                                    <table className="detail">
                                      <thead>
                                        <tr>
                                          <th>Food</th>
                                          <th>Qty</th>
                                          <th>Price</th>
                                          <th>Subtotal</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {h.items.map((it, idx) => (
                                          <tr key={`${it.id}-${it.price}-${idx}`}>
                                            <td>{it.name}</td>
                                            <td>{it.qty}</td>
                                            <td>{aed(it.price)}</td>
                                            <td>{aed(it.qty * it.price)}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                    {slow && (
                                      <p className="slow-note">
                                        Slow day: lobster sales were {aed(lobsterSales)} (AED{" "}
                                        {SLOW_LOBSTER_AED} or less), so this day's sales were not good.
                                      </p>
                                    )}
                                    {mismatch && (
                                      <p className="muted hint">
                                        Note: the day's total was edited by hand
                                        ({aed(h.total)}), so it differs from the items above
                                        ({aed(itemsTotal)}).
                                      </p>
                                    )}
                                  </>
                                ) : (
                                  <p className="muted">
                                    No item details were saved for this day.
                                  </p>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="table-wrap">
                <SummaryTable
                  title="All saved days: lobster & shrimp"
                  hide={history.length < 2}
                  items={history.flatMap((h) => h.items || [])}
                />
              </div>
              <WeeklyTable history={history} />
              <TopSellers history={history} />
              <p className="grand">
                All saved days: <strong>{aed(grandTotal)}</strong>
              </p>
              <div className="actions">
                <button className="primary" onClick={exportExcel}>
                  Export Excel (.xlsx)
                </button>
                <button onClick={exportCsv}>Export CSV</button>
              </div>
            </>
          )}
        </section>

        {dialog && (
          <Modal
            key={dialog.id}
            dialog={dialog}
            onClose={closeDialog}
            lock={lock}
            onFail={registerFail}
            onSuccess={registerSuccess}
          />
        )}
      </div>
    );
  }

  const css = `
  .gl { max-width: 720px; margin: 0 auto; padding: 16px; font-family: system-ui, sans-serif; color: #1f2937; }
  .gl header { text-align: center; margin-bottom: 12px; }
  .gl h1 { margin: 0; color: #b91c1c; }
  .gl header p { margin: 4px 0 0; color: #6b7280; }
  .gl .summary { display: flex; gap: 12px; position: sticky; top: 0; background: #fff; padding: 8px 0; z-index: 1; }
  .gl .summary div { flex: 1; background: #fef2f2; border-radius: 10px; padding: 12px; text-align: center; }
  .gl .summary span { display: block; font-size: 13px; color: #6b7280; }
  .gl .summary strong { font-size: 24px; color: #b91c1c; }
  .gl .actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0 16px; }
  .gl button { border: 1px solid #d1d5db; background: #fff; border-radius: 8px; padding: 8px 12px; cursor: pointer; font-size: 14px; }
  .gl button.primary { background: #b91c1c; color: #fff; border-color: #b91c1c; }
  .gl button.danger { color: #b91c1c; border-color: #fecaca; }
  .gl button.link { border: none; background: none; padding: 4px 0; color: #b91c1c; font-weight: 600; text-decoration: underline; }
  .gl .cat h2 { font-size: 15px; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
  .gl .row { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid #f3f4f6; }
  .gl .info { flex: 1; }
  .gl .name { font-weight: 600; }
  .gl .price { font-size: 13px; color: #6b7280; }
  .gl .price-edit { font-size: 13px; color: #6b7280; }
  .gl .price-edit input { width: 70px; margin-left: 6px; padding: 2px 6px; }
  .gl .counter { display: flex; align-items: center; gap: 8px; }
  .gl .counter button { width: 34px; height: 34px; font-size: 18px; padding: 0; }
  .gl .counter .qty-input { width: 72px; height: 34px; text-align: center; font-weight: 600; font-size: 16px; border: 1px solid #d1d5db; border-radius: 8px; padding: 0 4px; -moz-appearance: textfield; }
  .gl .counter .qty-input::-webkit-outer-spin-button,
  .gl .counter .qty-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .gl .line { width: 90px; text-align: right; font-variant-numeric: tabular-nums; }
  .gl .table-wrap { overflow-x: auto; }
  .gl table { width: 100%; border-collapse: collapse; }
  .gl th, .gl td { text-align: left; padding: 6px 4px; border-bottom: 1px solid #f3f4f6; white-space: nowrap; }
  .gl td input { padding: 4px 6px; font-size: 14px; }
  .gl td input.narrow { width: 90px; }
  .gl .row-actions { display: flex; gap: 6px; justify-content: flex-end; }
  .gl .row-actions button { padding: 4px 10px; font-size: 13px; }
  .gl .editing-row { background: #fef2f2; }
  .gl .open-row { background: #fef2f2; }
  .gl tr.open-row .row-actions { visibility: hidden; }
  .gl .detail-row td { background: #fffafa; padding: 8px 12px; }
  .gl table.detail th { font-size: 12px; color: #6b7280; text-transform: uppercase; }
  .gl table.detail td { border-bottom: 1px solid #f3f4f6; padding: 4px; white-space: normal; background: none; }
  .gl table.detail.summary { margin-top: 12px; }
  .gl table.detail tr.sum-total td { font-weight: 700; background: #fef2f2; }

  /* Summary sits on top of the day's food list */
  .gl .detail-row table.detail.summary { margin-top: 0; margin-bottom: 12px; }

  /* Lobster & shrimp summary: compact card style */
  .gl table.detail.summary { border-collapse: separate; border-spacing: 0; border: 1px solid #fecaca; border-radius: 10px; font-variant-numeric: tabular-nums; }
  .gl table.detail.summary thead th { background: #b91c1c; color: #fff; font-size: 10px; letter-spacing: .06em; padding: 7px 10px; border-bottom: none; }
  .gl table.detail.summary thead th:first-child { border-top-left-radius: 9px; }
  .gl table.detail.summary thead th:last-child { border-top-right-radius: 9px; }
  .gl table.detail.summary th:nth-child(n+2), .gl table.detail.summary td:nth-child(n+2) { text-align: right; }
  .gl table.detail.summary th:nth-child(2), .gl table.detail.summary td:nth-child(2) { width: 48px; }
  .gl table.detail.summary td { font-size: 12px; padding: 5px 10px; border-bottom: 1px solid #f3f4f6; background: #fff; }
  .gl table.detail.summary tr:not(.sum-total) td:first-child { padding-left: 20px; color: #4b5563; }
  .gl table.detail.summary tr.sum-total td { background: #fef2f2; color: #b91c1c; border-top: 1px solid #fecaca; border-bottom: 1px solid #fecaca; }
  .gl table.detail.summary tbody tr:nth-child(6).sum-total td { background: #fff7ed; color: #c2410c; border-top-color: #fed7aa; border-bottom: none; }
  .gl table.detail.summary tbody tr:last-child td:first-child { border-bottom-left-radius: 9px; }
  .gl table.detail.summary tbody tr:last-child td:last-child { border-bottom-right-radius: 9px; }
  .gl .slow-badge { margin-left: 8px; font-size: 11px; font-weight: 600; background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; border-radius: 999px; padding: 1px 8px; }
  .gl .slow-note { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; border-radius: 8px; padding: 8px 12px; margin: 10px 0 0; font-size: 14px; white-space: normal; }
  .gl .today-box { display: flex; gap: 12px; margin: 8px 0; }
  .gl .today-box div { flex: 1; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px 12px; text-align: center; }
  .gl .today-box span { display: block; font-size: 12px; color: #6b7280; }
  .gl .today-box strong { font-size: 15px; }
  .gl .close-date { font-size: 13px; color: #6b7280; margin: 8px 0 12px; }
  .gl .close-date input { margin-left: 6px; padding: 3px 6px; }
  .gl .weekly h2 { margin-top: 24px; }
  .gl tr.week-days td { font-size: 12px; color: #6b7280; white-space: normal; background: #fffafa; }
  .gl .hint { font-size: 13px; margin: 6px 0; }
  .gl .grand { margin-top: 10px; text-align: right; }
  .gl .muted { color: #6b7280; }

  .gl .lobster-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 14px; margin: 12px 0; }
  .gl .lobster-box h2 { margin: 0 0 4px; font-size: 15px; text-transform: uppercase; letter-spacing: .05em; color: #b91c1c; }
  .gl .packs-input { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; margin: 8px 0; flex-wrap: wrap; }
  .gl .packs-input input { width: 90px; padding: 6px 8px; font-size: 16px; border: 1px solid #d1d5db; border-radius: 8px; }
  .gl .lobster-grid { display: flex; gap: 8px; margin: 8px 0; }
  .gl .lobster-grid div { flex: 1; background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px; text-align: center; }
  .gl .lobster-grid span { display: block; font-size: 12px; color: #6b7280; }
  .gl .lobster-grid strong { display: block; font-size: 17px; color: #1f2937; }
  .gl .lobster-grid small { display: block; font-size: 11px; color: #6b7280; }
  .gl .lobster-grid div.warn { background: #fffbeb; border-color: #fcd34d; }
  .gl .lobster-grid div.warn strong { color: #92400e; }
  .gl .lobster-grid div.bad { background: #fef2f2; border-color: #fca5a5; }
  .gl .lobster-grid div.bad strong { color: #b91c1c; }
  .gl .lobster-left { font-size: 15px; margin: 6px 0; text-align: center; }
  .gl .packs-input label { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .gl .packs-input input[type="date"] { width: auto; padding: 4px 6px; font-size: 14px; }
  .gl .expiry { font-size: 12px; font-weight: 600; border-radius: 999px; padding: 3px 10px; }
  .gl .expiry.ok { background: #dcfce7; color: #166534; }
  .gl .expiry.warn { background: #fef3c7; color: #92400e; }
  .gl .expiry.bad { background: #fee2e2; color: #b91c1c; }
  .gl .planner { margin-top: 14px; border-top: 1px dashed #d1d5db; padding-top: 10px; }
  .gl .planner h3 { margin: 0 0 6px; font-size: 14px; color: #1f2937; }
  .gl .planner td small { display: block; font-size: 11px; color: #6b7280; }
  .gl .planner td, .gl .planner th { white-space: normal; }
  .gl .peak-badge { margin-left: 6px; font-size: 11px; font-weight: 600; background: #fee2e2; color: #b91c1c; border-radius: 999px; padding: 1px 8px; }
  .gl .plan-ok { background: #f0fdf4; border: 1px solid #86efac; color: #166534; border-radius: 8px; padding: 8px 12px; margin: 10px 0 0; font-size: 14px; }
  .gl .bar { height: 10px; background: #e5e7eb; border-radius: 999px; overflow: hidden; margin-top: 6px; }
  .gl .bar .fill { height: 100%; background: #16a34a; transition: width .2s; }
  .gl .bar .fill.warn { background: #f59e0b; }
  .gl .bar .fill.bad { background: #b91c1c; }

  .gl .modal-backdrop { position: fixed; inset: 0; background: rgba(17, 24, 39, 0.5); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 100; }
  .gl .modal { background: #fff; border-radius: 14px; padding: 20px; width: 100%; max-width: 380px; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.25); }
  .gl .modal h3 { margin: 0 0 8px; font-size: 18px; color: #1f2937; }
  .gl .modal-message { margin: 0 0 14px; color: #4b5563; font-size: 15px; white-space: pre-line; }
  .gl .modal-input { width: 100%; box-sizing: border-box; padding: 10px 12px; font-size: 16px; border: 1px solid #d1d5db; border-radius: 8px; }
  .gl .modal-error { margin: 8px 0 0; color: #b91c1c; font-size: 14px; }
  .gl .modal-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }
  .gl .modal-actions button { padding: 9px 16px; }
  .gl button:disabled, .gl .modal-input:disabled { opacity: .5; cursor: not-allowed; }
  .gl button.danger-solid { background: #7f1d1d; border-color: #7f1d1d; }

  /* ---- Phones and small screens: smaller text and tighter spacing ---- */
  .gl .info { min-width: 0; }
  @media (max-width: 600px) {
    .gl { padding: 10px; font-size: 14px; }
    .gl h1 { font-size: 20px; }
    .gl header p { font-size: 12px; }
    .gl .summary { gap: 8px; }
    .gl .summary div { padding: 8px; }
    .gl .summary span { font-size: 11px; }
    .gl .summary strong { font-size: 18px; }
    .gl .actions { gap: 6px; }
    .gl button { font-size: 12px; padding: 7px 10px; }
    .gl .cat h2 { font-size: 12px; }
    .gl .row { gap: 8px; padding: 6px 0; }
    .gl .name { font-size: 13px; }
    .gl .price, .gl .price-edit { font-size: 11px; }
    .gl .counter { gap: 4px; }
    .gl .counter button { width: 30px; height: 30px; font-size: 16px; }
    .gl .counter .qty-input { width: 52px; height: 30px; font-size: 16px; }
    .gl .line { width: 62px; font-size: 12px; }
    .gl th, .gl td { font-size: 12px; padding: 5px 3px; }
    .gl table.detail th { font-size: 10px; }
    .gl table.detail.summary thead th { font-size: 9px; padding: 6px 8px; }
    .gl table.detail.summary td { font-size: 11px; padding: 4px 8px; }
    .gl table.detail.summary tr:not(.sum-total) td:first-child { padding-left: 14px; }
    .gl table.detail.summary th:nth-child(2), .gl table.detail.summary td:nth-child(2) { width: 36px; }
    .gl .row-actions button { font-size: 11px; padding: 4px 8px; }
    .gl .hint { font-size: 11px; }
    .gl .today-box { gap: 8px; }
    .gl .today-box div { padding: 6px 8px; }
    .gl .today-box span { font-size: 11px; }
    .gl .today-box strong { font-size: 13px; }
    .gl .slow-note, .gl .plan-ok { font-size: 12px; padding: 6px 10px; }
    .gl .slow-badge, .gl .peak-badge { font-size: 10px; }
    .gl .close-date { font-size: 12px; }
    .gl .lobster-box { padding: 10px; }
    .gl .lobster-box h2 { font-size: 13px; }
    .gl .packs-input { font-size: 13px; }
    .gl .packs-input input { font-size: 16px; }
    .gl .lobster-grid { gap: 6px; }
    .gl .lobster-grid div { padding: 6px 4px; }
    .gl .lobster-grid span { font-size: 11px; }
    .gl .lobster-grid strong { font-size: 14px; }
    .gl .lobster-grid small { font-size: 10px; }
    .gl .lobster-left { font-size: 13px; }
    .gl .expiry { font-size: 11px; }
    .gl .planner h3 { font-size: 13px; }
    .gl .planner td small { font-size: 10px; }
    .gl .grand { font-size: 13px; }
    .gl .modal { padding: 16px; }
    .gl .modal h3 { font-size: 16px; }
    .gl .modal-message { font-size: 13px; }
  }
  @media (max-width: 380px) {
    .gl { padding: 8px; font-size: 13px; }
    .gl h1 { font-size: 18px; }
    .gl .summary strong { font-size: 16px; }
    .gl .name { font-size: 12px; }
    .gl .counter button { width: 28px; height: 28px; }
    .gl .counter .qty-input { width: 46px; height: 28px; }
    .gl .line { width: 54px; font-size: 11px; }
    .gl th, .gl td { font-size: 11px; }
    .gl .lobster-grid strong { font-size: 13px; }
  }
  `;