import { useEffect, useState } from "react";

// CH-11: stock movement history of one product.
export default function MovementHistory({ product, apiBase, refreshKey = 0, onClose }) {
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`${apiBase}/${product._id}/movements`, {
          signal: controller.signal
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || "Could not load history.");
        if (!cancelled) {
          setMovements(data);
        }
      } catch (err) {
        if (!cancelled && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [product._id, apiBase, refreshKey]);

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <h2>Stock history: {product.name}</h2>
          <p className="muted">SKU {product.sku}. Newest first.</p>
        </div>
        <button type="button" className="secondary" onClick={onClose}>Close</button>
      </div>
      {error && <div className="message error" aria-live="polite">{error}</div>}
      {loading ? (
        <p className="muted" aria-live="polite">Loading stock history...</p>
      ) : (
        <div className="table-wrap">
          <table>
            <caption>Stock movement history for {product.name}</caption>
            <thead>
              <tr><th>Date</th><th>Type</th><th>Quantity</th><th>Before</th><th>After</th><th>Reason</th></tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m._id}>
                  <td>{new Date(m.createdAt).toLocaleString()}</td>
                  <td>{m.type === "in" ? "Received" : "Sold"}</td>
                  <td>{m.type === "in" ? "+" : "-"}{m.quantity}</td>
                  <td>{m.quantityBefore}</td>
                  <td>{m.quantityAfter}</td>
                  <td>{m.reason || "-"}</td>
                </tr>
              ))}
              {movements.length === 0 && !error && (
                <tr><td colSpan="6" className="empty">No movements recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
