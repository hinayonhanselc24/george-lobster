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
  const groups = [
    { name: "Lobster", tone: "lobster", rows: [s[0], s[1]], total: sumOf(s[0], s[1]) },
    { name: "Shrimp", tone: "shrimp", rows: [s[2], s[3]], total: sumOf(s[2], s[3]) },
  ];
  const sizeOf = (label) => (label.match(/\((.*)\)/) || [])[1] || label;
  return (
    <div className="sum">
      <div className="sum-title">{title}</div>
      <div className="sum-grid">
        {groups.map((g) => (
          <div key={g.name} className={`sum-card ${g.tone}`}>
            <div className="sum-head">
              <span>{g.name} rolls</span>
              <span className="sum-qty">{g.total.qty} sold</span>
            </div>
            <div className="sum-amount">
              <small>AED</small>
              {g.total.sales.toLocaleString("en-US")}
            </div>
            <div className="sum-rows">
              {g.rows.map((r) => (
                <div className="sum-row" key={r.label}>
                  <div className="sum-row-top">
                    <span>{sizeOf(r.label)}</span>
                    <span>
                      {r.qty} pcs · {aed(r.sales)}
                    </span>
                  </div>
                  <div className="sum-bar">
                    <i
                      style={{
                        width: `${g.total.sales ? (r.sales / g.total.sales) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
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

// Pop-up that shows everything sold on one saved day, with a download button for that day
function DayModal({ day, onClose, onDownload }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    // Keep the page behind from scrolling while the pop-up is open
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const hasItems = day.items && day.items.length > 0;
  const itemsTotal = (day.items || []).reduce((s, it) => s + it.qty * it.price, 0);
  const mismatch = hasItems && itemsTotal !== day.total;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal day-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Sales for ${day.date}`}
      >
        <div className="day-head">
          <div>
            <div className="day-kicker">Saved day</div>
            <h3>{day.date}</h3>
          </div>
          <button className="day-x" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="day-stats">
          <div>
            <span>Total sales</span>
            <strong>{aed(day.total)}</strong>
          </div>
          <div>
            <span>Items sold</span>
            <strong>{day.count}</strong>
          </div>
        </div>

        <div className="day-body">
          {hasItems ? (
            <>
              <div className="table-wrap">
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
                    {day.items.map((it, idx) => (
                      <tr key={`${it.id}-${it.price}-${idx}`}>
                        <td>{it.name}</td>
                        <td>{it.qty}</td>
                        <td>{aed(it.price)}</td>
                        <td>{aed(it.qty * it.price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <SummaryTable items={day.items} />
              {mismatch && (
                <p className="muted hint">
                  Note: the day's total was edited by hand ({aed(day.total)}), so it differs
                  from the items above ({aed(itemsTotal)}).
                </p>
              )}
            </>
          ) : (
            <p className="muted">No item details were saved for this day.</p>
          )}
        </div>

        <div className="modal-actions day-actions">
          <button onClick={onClose}>Close</button>
          <button className="primary" onClick={onDownload}>
            Download Excel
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

  // Which saved day is open in the pop-up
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
  // Pass a list of days and a label (the date) to export only those days; with no arguments it exports all saved days
  const exportExcel = async (days = history, label = "") => {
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
    const made = ws.addRow([
      label
        ? `Sales for ${label} · exported ${todayKey()}`
        : `Sales report · exported ${todayKey()}`,
    ]);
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
    for (const h of [...days].sort((a, b) => (a.date < b.date ? -1 : 1))) {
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
    ws.addRow(["", label ? "DAY TOTAL" : "ALL DAYS TOTAL"]).font = { bold: true };
    for (const s of summarize(days.flatMap((h) => h.items || []))) {
      ws.addRow(["", s.label, s.qty, "", s.sales]);
    }
    ws.addRow([
      "",
      label ? "Everything sold this day" : "All saved days (everything sold)",
      days.reduce((sum, h) => sum + h.count, 0),
      "",
      days.reduce((sum, h) => sum + h.total, 0),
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
      `george-lobster-sales-${label || todayKey()}.xlsx`,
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
        <div className="stat hero">
          <span>Today's sales</span>
          <strong>
            <small>AED</small>
            {total.toLocaleString("en-US")}
          </strong>
        </div>
        <div className="stat">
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
                          <tr>
                            <td>
                              <button
                                className="link"
                                onClick={() => setOpenDate(h.date)}
                                aria-haspopup="dialog"
                              >
                                {h.date} ›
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
              <button className="primary" onClick={() => exportExcel()}>
                Export all days (.xlsx)
              </button>
              <button onClick={exportCsv}>Export CSV</button>
            </div>
          </>
        )}
      </section>

      {openDate && history.some((x) => x.date === openDate) && !dialog && (
        <DayModal
          day={history.find((x) => x.date === openDate)}
          onClose={() => setOpenDate(null)}
          onDownload={() =>
            exportExcel([history.find((x) => x.date === openDate)], openDate)
          }
        />
      )}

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
.gl {
  --ink: #1c1917; --muted: #78716c; --line: #ece9e6; --soft: #faf7f5;
  --brand: #b91c1c; --radius: 16px;
  --shadow: 0 1px 2px rgba(28, 25, 23, .04), 0 10px 28px -14px rgba(28, 25, 23, .22);
  max-width: 760px; margin: 0 auto; padding: clamp(12px, 4vw, 24px);
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: clamp(13px, 1.2vw + 9.5px, 16px);
  line-height: 1.45; color: var(--ink);
  -webkit-text-size-adjust: 100%; text-size-adjust: 100%;
}
.gl *, .gl *::before, .gl *::after { box-sizing: border-box; }

.gl header { text-align: center; margin: .4em 0 1em; }
.gl h1 { margin: 0; font-size: 1.75em; line-height: 1.12; font-weight: 800; letter-spacing: -.025em; color: var(--brand); text-wrap: balance; }
.gl header p { margin: .45em 0 0; font-size: .78em; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); font-weight: 600; }

.gl .summary { display: grid; grid-template-columns: 1.55fr 1fr; gap: .75em; position: sticky; top: 0; z-index: 5; padding: .6em 0 .8em; background: linear-gradient(#fff 72%, rgba(255, 255, 255, 0)); }
.gl .stat { min-width: 0; border-radius: var(--radius); padding: .95em 1.05em; background: #fff; border: 1px solid var(--line); box-shadow: var(--shadow); }
.gl .stat.hero { position: relative; overflow: hidden; color: #fff; border: none; background: radial-gradient(130% 150% at 0% 0%, #ef4444 0%, #b91c1c 38%, #450a0a 100%); }
.gl .stat.hero::after { content: ""; position: absolute; right: -2.2em; top: -2.2em; width: 7em; height: 7em; border-radius: 50%; background: rgba(255, 255, 255, .09); }
.gl .stat > span { display: block; font-size: .7em; letter-spacing: .14em; text-transform: uppercase; font-weight: 700; color: var(--muted); }
.gl .stat.hero > span { color: rgba(255, 255, 255, .78); }
.gl .stat strong { display: block; margin-top: .3em; font-size: 2em; line-height: 1.05; font-weight: 800; letter-spacing: -.03em; white-space: nowrap; font-variant-numeric: tabular-nums; }
.gl .stat strong small { font-size: .42em; letter-spacing: .12em; font-weight: 700; margin-right: .45em; opacity: .75; }

.gl .actions { display: flex; gap: .55em; flex-wrap: wrap; margin: .5em 0 1em; }
.gl button { font: inherit; font-size: .92em; font-weight: 600; color: var(--ink); background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: .62em 1em; cursor: pointer; transition: background .15s, border-color .15s, transform .08s, box-shadow .15s; }
.gl button:hover { background: var(--soft); border-color: #d6d3d1; }
.gl button:active { transform: scale(.98); }
.gl button:focus-visible, .gl input:focus-visible { outline: 3px solid rgba(185, 28, 28, .35); outline-offset: 2px; }
.gl button.primary { color: #fff; border-color: #991b1b; background: linear-gradient(180deg, #dc2626, #b91c1c); box-shadow: 0 8px 16px -8px rgba(185, 28, 28, .7); }
.gl button.primary:hover { background: linear-gradient(180deg, #e11d1d, #a31515); }
.gl button.danger { color: var(--brand); border-color: #fecaca; }
.gl button.link { border: none; background: none; box-shadow: none; padding: .3em 0; color: var(--brand); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
.gl button.danger-solid { background: #7f1d1d; border-color: #7f1d1d; }
.gl button:disabled, .gl .modal-input:disabled { opacity: .5; cursor: not-allowed; }

.gl .hint { font-size: .85em; margin: .5em 0; }
.gl .muted { color: var(--muted); }

.gl .cat { margin-top: 1.3em; }
.gl .cat h2 { display: flex; align-items: center; gap: .6em; margin: 0 0 .3em; font-size: .72em; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: var(--muted); }
.gl .cat h2::after { content: ""; flex: 1; height: 1px; background: var(--line); }

.gl .row { display: grid; grid-template-columns: 1fr auto 6.2em; align-items: center; gap: .5em .9em; padding: .75em 0; border-bottom: 1px solid var(--line); }
.gl .name { font-weight: 650; line-height: 1.25; }
.gl .price { margin-top: .15em; font-size: .85em; color: var(--muted); }
.gl .price-edit { font-size: .85em; color: var(--muted); }
.gl .price-edit input { width: 5.5em; margin-left: .5em; padding: .3em .5em; border: 1px solid var(--line); border-radius: 8px; font: inherit; }
.gl .counter { display: grid; grid-template-columns: 2.7em 5em 2.7em; gap: .4em; align-items: center; }
.gl .counter button { height: 2.7em; padding: 0; font-size: 1.15em; border-radius: 12px; }
.gl .counter .qty-input { width: 100%; height: 2.7em; text-align: center; font: inherit; font-weight: 700; font-size: 1.05em; border: 1px solid var(--line); border-radius: 12px; background: var(--soft); padding: 0 .3em; -moz-appearance: textfield; }
.gl .counter .qty-input::-webkit-outer-spin-button, .gl .counter .qty-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.gl .line { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }

.gl .table-wrap { overflow-x: auto; border-radius: 12px; }
.gl table { width: 100%; border-collapse: collapse; }
.gl th, .gl td { text-align: left; padding: .6em .5em; border-bottom: 1px solid var(--line); white-space: nowrap; }
.gl th { font-size: .7em; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); font-weight: 700; }
.gl td input { padding: .35em .5em; font: inherit; font-size: .92em; border: 1px solid var(--line); border-radius: 8px; }
.gl td input.narrow { width: 6.5em; }
.gl .row-actions { display: flex; gap: .4em; justify-content: flex-end; }
.gl .row-actions button { padding: .35em .8em; font-size: .85em; }
.gl .editing-row { background: #fef2f2; }
.gl table.detail th { font-size: .68em; }
.gl table.detail td { border-bottom: 1px solid var(--line); padding: .4em .35em; white-space: normal; background: none; }
.gl table.detail td:nth-child(n+2), .gl table.detail th { white-space: nowrap; }
.gl .grand { margin: .9em 0 0; text-align: right; font-size: 1.05em; }
.gl .grand strong { font-size: 1.15em; letter-spacing: -.01em; }

.gl .sum { margin-top: 1em; white-space: normal; }
.gl .sum-title { margin-bottom: .6em; font-size: .7em; letter-spacing: .14em; text-transform: uppercase; font-weight: 800; color: var(--muted); }
.gl .sum-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(14em, 1fr)); gap: .8em; }
.gl .sum-card { position: relative; overflow: hidden; border-radius: var(--radius); padding: 1.1em 1.05em 1em; background: #fff; border: 1px solid var(--line); box-shadow: var(--shadow); }
.gl .sum-card::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 4px; background: var(--accent); }
.gl .sum-card.lobster { --accent: linear-gradient(90deg, #dc2626, #f97316); }
.gl .sum-card.shrimp { --accent: linear-gradient(90deg, #0d9488, #38bdf8); }
.gl .sum-head { display: flex; justify-content: space-between; align-items: center; gap: .6em; font-weight: 700; }
.gl .sum-qty { font-size: .78em; font-weight: 700; color: var(--muted); background: var(--soft); border: 1px solid var(--line); border-radius: 999px; padding: .1em .7em; white-space: nowrap; }
.gl .sum-amount { margin: .25em 0 .8em; font-size: 2em; line-height: 1.1; font-weight: 800; letter-spacing: -.03em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.gl .sum-amount small { font-size: .42em; letter-spacing: .12em; font-weight: 700; color: var(--muted); margin-right: .45em; }
.gl .sum-row + .sum-row { margin-top: .7em; }
.gl .sum-row-top { display: flex; justify-content: space-between; gap: .6em; font-size: .88em; }
.gl .sum-row-top span:first-child { color: var(--muted); font-weight: 600; }
.gl .sum-row-top span:last-child { font-weight: 650; font-variant-numeric: tabular-nums; }
.gl .sum-bar { height: .4em; margin-top: .4em; border-radius: 999px; background: #f1efed; overflow: hidden; }
.gl .sum-bar i { display: block; height: 100%; border-radius: inherit; background: var(--accent); }

.gl .modal.day-modal { max-width: 38em; max-height: min(90vh, 54em); display: flex; flex-direction: column; padding: 0; overflow: hidden; }
.gl .day-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1em; padding: 1.1em 1.2em .6em; }
.gl .day-kicker { font-size: .7em; letter-spacing: .14em; text-transform: uppercase; font-weight: 800; color: var(--muted); }
.gl .day-head h3 { margin: .1em 0 0; font-size: 1.5em; letter-spacing: -.02em; }
.gl .day-x { width: 2.4em; height: 2.4em; padding: 0; border-radius: 50%; flex: none; line-height: 1; }
.gl .day-stats { display: grid; grid-template-columns: 1.4fr 1fr; gap: .6em; padding: 0 1.2em .8em; }
.gl .day-stats > div { min-width: 0; border-radius: 14px; padding: .7em .9em; background: var(--soft); border: 1px solid var(--line); }
.gl .day-stats span { display: block; font-size: .68em; letter-spacing: .12em; text-transform: uppercase; font-weight: 700; color: var(--muted); }
.gl .day-stats strong { display: block; margin-top: .15em; font-size: 1.4em; font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.gl .day-body { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 0 1.2em 1em; }
.gl .day-actions button { white-space: nowrap; }
.gl .day-actions { margin: 0; padding: .9em 1.2em 1.1em; border-top: 1px solid var(--line); background: #fff; }

.gl .modal-backdrop { position: fixed; inset: 0; z-index: 100; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(17, 24, 39, .55); backdrop-filter: blur(3px); }
.gl .modal { width: 100%; max-width: 24em; padding: 1.3em; border-radius: 20px; background: #fff; box-shadow: 0 24px 60px rgba(0, 0, 0, .3); }
.gl .modal h3 { margin: 0 0 .4em; font-size: 1.15em; letter-spacing: -.01em; }
.gl .modal-message { margin: 0 0 1em; color: #57534e; white-space: pre-line; }
.gl .modal-input { width: 100%; padding: .7em .85em; font: inherit; font-size: max(16px, 1em); border: 1px solid #d6d3d1; border-radius: 12px; }
.gl .modal-error { margin: .6em 0 0; color: var(--brand); font-size: .9em; }
.gl .modal-actions { display: flex; gap: .55em; justify-content: flex-end; margin-top: 1.1em; }
.gl .modal-actions button { padding: .65em 1.1em; }

@media (max-width: 480px) {
  .gl .summary { grid-template-columns: 1.4fr 1fr; gap: .55em; }
  .gl .stat { padding: .8em .85em; }
  .gl .stat strong { font-size: 1.7em; }
  .gl .row { grid-template-columns: 1fr auto; gap: .55em .6em; }
  .gl .info { grid-column: 1; grid-row: 1; }
  .gl .line { grid-column: 2; grid-row: 1; align-self: start; min-width: 0; }
  .gl .counter { grid-column: 1 / -1; grid-row: 2; grid-template-columns: 3.2em 1fr 3.2em; gap: .5em; }
  .gl .counter button, .gl .counter .qty-input { height: 3.1em; }
  .gl .actions button { flex: 1 1 auto; }
  .gl .sum-grid { grid-template-columns: 1fr; }
  .gl .modal-actions button { flex: 1; }
}

@media (max-width: 340px) {
  .gl .summary { grid-template-columns: 1fr; }
}

@media (prefers-reduced-motion: reduce) {
  .gl button { transition: none; }
}
`;