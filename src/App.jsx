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
    { id: "lit", cat: "Special Rolls", name: "Little Italy Roll", price: 65 },
    { id: "spy", cat: "Special Rolls", name: "Spicy Hot Roll", price: 65 },
    { id: "gch", cat: "Snacks", name: "Grilled Cheese", price: 25 },
    { id: "cod", cat: "Snacks", name: "Cod Bites", price: 45 },
    { id: "gfr", cat: "Sides", name: "Golden Fries", price: 30 },
    { id: "spf", cat: "Sides", name: "Sweet Potato Fries", price: 35 },
    { id: "swb", cat: "Dessert", name: "Sweet Buns", price: 15 },
  ];

  const todayKey = () => new Date().toISOString().slice(0, 10);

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

  const aed = (n) => `AED ${Number(n).toLocaleString("en-US")}`;
  const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

  export default function App() {
    const [items, setItems] = useState(() => load("gl_items", DEFAULT_ITEMS));
    const [qty, setQty] = useState(() => load("gl_qty", {}));
    const [history, setHistory] = useState(() => load("gl_history", []));
    const [editing, setEditing] = useState(false);

    // Which saved day is expanded to show what was sold
    const [openDate, setOpenDate] = useState(null);

    // Editing a saved day: the original date identifies the row, draft holds the changes
    const [editDate, setEditDate] = useState(null);
    const [draft, setDraft] = useState({ date: "", count: 0, total: 0 });

    useEffect(() => save("gl_items", items), [items]);
    useEffect(() => save("gl_qty", qty), [qty]);
    useEffect(() => save("gl_history", history), [history]);

    const change = (id, delta) =>
      setQty((q) => ({ ...q, [id]: Math.max(0, (q[id] || 0) + delta) }));

    const setPrice = (id, value) =>
      setItems((list) =>
        list.map((i) => (i.id === id ? { ...i, price: Number(value) || 0 } : i))
      );

    const { total, count } = useMemo(() => {
      let t = 0;
      let c = 0;
      for (const i of items) {
        const n = qty[i.id] || 0;
        t += n * i.price;
        c += n;
      }
      return { total: t, count: c };
    }, [items, qty]);

    const categories = [...new Set(items.map((i) => i.cat))];

    const closeDay = () => {
      if (count === 0) return;
      // Save what was sold, with the price at the time, so later price changes don't alter history
      const sold = items
        .filter((i) => (qty[i.id] || 0) > 0)
        .map((i) => ({
          id: i.id,
          name: i.name,
          price: i.price,
          qty: qty[i.id],
        }));
      const entry = { date: todayKey(), total, count, items: sold };
      setHistory((h) =>
        [entry, ...h.filter((x) => x.date !== entry.date)].sort(byDateDesc)
      );
      setQty({});
    };

    const resetToday = () => setQty({});

    // Saved days: view / edit / delete
    const toggleOpen = (date) =>
      setOpenDate((d) => (d === date ? null : date));

    const startEdit = (h) => {
      setEditDate(h.date);
      setDraft({ date: h.date, count: h.count, total: h.total });
    };

    const cancelEdit = () => setEditDate(null);

    const saveEdit = () => {
      if (!draft.date) return;
      const original = history.find((x) => x.date === editDate);
      const updated = {
        ...original, // keeps the saved list of items sold
        date: draft.date,
        count: Math.max(0, Number(draft.count) || 0),
        total: Math.max(0, Number(draft.total) || 0),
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

    const deleteDay = (date) => {
      if (!window.confirm(`Delete the saved day ${date}?`)) return;
      setHistory((h) => h.filter((x) => x.date !== date));
      if (editDate === date) setEditDate(null);
      if (openDate === date) setOpenDate(null);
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
          <button onClick={() => setEditing((e) => !e)}>
            {editing ? "Done editing prices" : "Edit prices"}
          </button>
          <button onClick={resetToday}>Reset counts</button>
          <button className="primary" onClick={closeDay}>
            Close day &amp; save
          </button>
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
                      <span>{n}</span>
                      <button onClick={() => change(i.id, 1)}>+</button>
                    </div>
                    <div className="line">{aed(n * i.price)}</div>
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
                                      {h.items.map((it) => (
                                        <tr key={it.id}>
                                          <td>{it.name}</td>
                                          <td>{it.qty}</td>
                                          <td>{aed(it.price)}</td>
                                          <td>{aed(it.qty * it.price)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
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
              <p className="grand">
                All saved days: <strong>{aed(grandTotal)}</strong>
              </p>
            </>
          )}
        </section>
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
  .gl .counter span { min-width: 24px; text-align: center; font-weight: 600; }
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
  .gl .detail-row td { background: #fffafa; padding: 8px 12px; }
  .gl table.detail th { font-size: 12px; color: #6b7280; text-transform: uppercase; }
  .gl table.detail td { border-bottom: 1px solid #f3f4f6; padding: 4px; white-space: normal; background: none; }
  .gl .hint { font-size: 13px; margin: 6px 0; }
  .gl .grand { margin-top: 10px; text-align: right; }
  .gl .muted { color: #6b7280; }
  `;