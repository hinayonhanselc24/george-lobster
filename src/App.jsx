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

// Turns text like "3+3+3+3" into 12. Only numbers, + and − are allowed.
function evalSum(text) {
  const parts = String(text).replace(/\s+/g, "").match(/[+-]?\d+/g);
  if (!parts) return 0;
  const sum = parts.reduce((s, p) => s + Number(p), 0);
  return Math.min(9999, Math.max(0, Math.floor(sum)));
}

// Quantity box: type a number or a sum, applied on Enter or when you leave the box.
// `expr` is the saved sum (like "3+6"); it is shown again after a refresh.
function QtyInput({ value, expr, onCommit, label }) {
  const [text, setText] = useState(null); // null = not being edited

  // Show the saved sum only while it still adds up to the saved quantity
  const shown = expr && evalSum(expr) === value ? expr : String(value);

  const commit = () => {
    if (text !== null) {
      onCommit(text);
      setText(null);
    }
  };

  return (
    <input
      type="text"
      inputMode="tel"
      pattern="[0-9+\-]*"
      enterKeyHint="done"
      className="qty-input"
      value={text === null ? shown : text}
      onFocus={(e) => {
        setText(shown);
        e.target.select();
      }}
      onChange={(e) => setText(e.target.value.replace(/[^\d+\-\s]/g, ""))}
      onBlur={commit}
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
            ) : error ? (
              <p className="modal-error">{error}</p>
            ) : lock.fails >= MAX_ATTEMPTS ? (
              <p className="modal-error">
                One more wrong attempt locks you for{" "}
                {(lock.fails - MAX_ATTEMPTS + 2) * LOCK_STEP_SECONDS} seconds.
              </p>
            ) : null}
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
  // The sums typed in the quantity boxes (like "3+6"), kept so they are still there after a refresh
  const [exprs, setExprs] = useState(() => load("gl_expr", {}));
  const [history, setHistory] = useState(() => load("gl_history", []));
  const [editing, setEditing] = useState(false);

  // Which saved day is expanded to show what was sold
  const [openDate, setOpenDate] = useState(null);

  // Editing a saved day: the original date identifies the row, draft holds the changes
  const [editDate, setEditDate] = useState(null);
  const [draft, setDraft] = useState({ date: "", count: 0, total: 0 });

  // The pop-up currently shown (null = none)
  const [dialog, setDialog] = useState(null);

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
  useEffect(() => save("gl_expr", exprs), [exprs]);
  useEffect(() => save("gl_history", history), [history]);
  useEffect(() => save("gl_lock", lock), [lock]);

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

  const clearExpr = (id) =>
    setExprs((e) => {
      if (!(id in e)) return e;
      const next = { ...e };
      delete next[id];
      return next;
    });

  // The + and − buttons change the number, so a saved sum no longer applies
  const change = (id, delta) => {
    setQty((q) => ({ ...q, [id]: Math.max(0, (q[id] || 0) + delta) }));
    clearExpr(id);
  };

  // Type the quantity directly, as a number or a sum like "3+6" (the text is kept for display)
  const setQtyValue = (id, text) => {
    const clean = String(text).replace(/\s+/g, "");
    setQty((q) => ({ ...q, [id]: evalSum(clean) }));
    if (/\d[+-]/.test(clean)) setExprs((e) => ({ ...e, [id]: clean }));
    else clearExpr(id);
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

    const date = todayKey();
    const existing = history.find((x) => x.date === date);

    let entry = { date, total, count, items: sold };

    if (existing) {
      const ok = await confirmModal({
        title: "This day is already saved",
        message:
          `${date} is already saved (${existing.count} items, ${aed(existing.total)}).\n\n` +
          `Add today's sales (${count} items, ${aed(total)}) to that day?`,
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
        message: `Save ${count} items, ${aed(total)} for ${date}.`,
        confirmText: "Close day & save",
      });
      if (!ok) return;
    }

    setHistory((h) => [entry, ...h.filter((x) => x.date !== date)].sort(byDateDesc));
    setQty({});
    setExprs({});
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
    setExprs({});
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

  // Export
  const exportCsv = () => {
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const rows = [["Date", "Food", "Qty", "Price", "Subtotal"]];
    // Written as text so Excel never turns the date into a number that shows #####
    const dateText = (d) => `="${d}"`;
    const allSummary = summarize(history.flatMap((h) => h.items || []));
    const totalRows = [
      [],
      ["ALL DAYS TOTAL"],
      ...allSummary.map((s) => ["", s.label, s.qty, "", s.sales]),
      [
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
          rows.push([dateText(h.date), it.name, it.qty, it.price, it.qty * it.price]);
        }
      } else {
        rows.push([dateText(h.date), "(no item details)", h.count, "", h.total]);
      }
    }
    downloadFile(
      `george-lobster-sales-${todayKey()}.csv`,
      "\uFEFF" + [...rows, ...totalRows].map((r) => r.map(q).join(",")).join("\n"),
      "text/csv"
    );
  };

  // Excel export (.xlsx): bold coloured header, columns sized to fit the text, frozen header row
  const exportExcel = async () => {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sales");

    // Title block at the top (rows 1 to 3), then a blank row, then the table header on row 5
    const title = ws.addRow(["Food Truck George Lobster"]);
    ws.mergeCells("A1:E1");
    title.font = { bold: true, size: 18, color: { argb: "FFB91C1C" } };
    title.alignment = { horizontal: "center", vertical: "middle" };
    title.height = 28;
    const sub = ws.addRow(["Sheraton Jumeirah · Daily sales calculator"]);
    ws.mergeCells("A2:E2");
    sub.font = { color: { argb: "FF6B7280" } };
    sub.alignment = { horizontal: "center" };
    const made = ws.addRow([`Sales report · exported ${todayKey()}`]);
    ws.mergeCells("A3:E3");
    made.font = { italic: true, color: { argb: "FF6B7280" } };
    made.alignment = { horizontal: "center" };
    ws.addRow([]);

    const head = ws.addRow(["Date", "Food", "Qty", "Price (AED)", "Subtotal (AED)"]);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB91C1C" } };
    head.alignment = { vertical: "middle" };

    // Print setup: A4, everything fits the page width, table header repeats on every page
    ws.pageSetup = {
      paperSize: 9, // A4
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0, // as many pages tall as needed
      horizontalCentered: true,
      margins: { left: 0.5, right: 0.5, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
      printTitlesRow: "5:5",
    };
    ws.headerFooter.oddFooter = "&LFood Truck George Lobster&RPage &P of &N";

    // One row per item sold per day, oldest first
    for (const h of [...history].sort((a, b) => (a.date < b.date ? -1 : 1))) {
      if (h.items && h.items.length) {
        for (const it of h.items) {
          ws.addRow([h.date, it.name, it.qty, it.price, it.qty * it.price]);
        }
      } else {
        ws.addRow([h.date, "(no item details)", h.count, "", h.total]);
      }
    }

    // Totals for all saved days
    ws.addRow([]);
    ws.addRow(["", "ALL DAYS TOTAL"]).font = { bold: true };
    for (const s of summarize(history.flatMap((h) => h.items || []))) {
      ws.addRow(["", s.label, s.qty, "", s.sales]);
    }
    ws.addRow([
      "",
      "All saved days (everything sold)",
      history.reduce((sum, h) => sum + h.count, 0),
      "",
      history.reduce((sum, h) => sum + h.total, 0),
    ]).font = { bold: true };

    // Number format and column widths that fit the text
    ws.getColumn(4).numFmt = "#,##0";
    ws.getColumn(5).numFmt = "#,##0";
    ws.columns.forEach((col) => {
      let max = 8;
      col.eachCell({ includeEmpty: false }, (cell, rowNumber) => {
        if (rowNumber < 5) return; // skip the title block
        const len = String(cell.value ?? "").length;
        if (len > max) max = len;
      });
      col.width = max + 3;
    });

    const buffer = await wb.xlsx.writeBuffer();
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

      <p className="muted hint">
        Tip: tap a quantity and type a sum like 3+3+3+3, then press Enter (or tap outside) to get 12.
      </p>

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
                      expr={exprs[i.id]}
                      onCommit={(v) => setQtyValue(i.id, v)}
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
                                {isOpen ? "▾" : "▸"} {h.date}
                              </button>
                            </td>
                            <td>{h.count}</td>
                            <td>{aed(h.total)}</td>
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
                                  <SummaryTable items={h.items} />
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
.gl .hint { font-size: 13px; margin: 6px 0; }
.gl .grand { margin-top: 10px; text-align: right; }
.gl .muted { color: #6b7280; }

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
`;