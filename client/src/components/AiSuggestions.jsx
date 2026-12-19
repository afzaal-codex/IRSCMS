import { useState } from "react";

const AI_API = "http://localhost:5000/api/ai/reorder-suggestions";

// US-12: shows AI (or rule-based) reorder suggestions. It changes no stock.
export default function AiSuggestions() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadSuggestions() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(AI_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not get suggestions.");
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <h2>AI reorder suggestions</h2>
          <p className="muted">Suggestions only. No stock is changed.</p>
        </div>
        <button type="button" onClick={loadSuggestions} disabled={loading}>
          {loading ? "Working..." : "Suggest reorder"}
        </button>
      </div>

      {error && <div className="message error" aria-live="polite">{error}</div>}
      {result && !result.aiAvailable && result.suggestions.length > 0 && (
        <div className="message warn" aria-live="polite">AI service not available. Showing rule-based suggestions.</div>
      )}

      {result && (
        <div className="table-wrap">
          <table>
            <caption>AI reorder suggestions</caption>
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Stock</th>
                <th>Minimum</th>
                <th>Suggested reorder</th>
                <th>Source</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {result.suggestions.map((s) => (
                <tr key={s.productId}>
                  <td><strong>{s.name}</strong></td>
                  <td>{s.sku}</td>
                  <td>{s.currentStock}</td>
                  <td>{s.minStock}</td>
                  <td><strong>{s.suggestedQuantity}</strong></td>
                  <td><span className={s.source === "ai" ? "badge ai" : "badge rule"}>{s.source === "ai" ? "AI" : "Rule-based"}</span></td>
                  <td className="wrap">{s.reason}</td>
                </tr>
              ))}
              {result.suggestions.length === 0 && (
                <tr><td colSpan="7" className="empty">No product is at or below its minimum stock.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
