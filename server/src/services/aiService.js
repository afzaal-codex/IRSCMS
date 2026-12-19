import { fallbackSuggestion } from "./reorderFallback.js";

const DEFAULT_TIMEOUT_MS = 10000;

export function buildItems(products, sales, days = 30) {
  return products.map((p) => {
    const sold = sales.get(String(p._id)) || 0;
    return {
      productId: String(p._id),
      name: p.name,
      sku: p.sku,
      currentStock: Number(p.quantity) || 0,
      minStock: Number(p.minStock) || 0,
      soldLastDays: sold,
      avgDailySales: sold / days
    };
  });
}

// Only name, SKU and numbers leave the system (privacy).
export function buildPrompt(items, days = 30) {
  const data = items.map((i) => ({
    sku: i.sku,
    name: i.name,
    currentStock: i.currentStock,
    minStock: i.minStock,
    soldLast30Days: i.soldLastDays
  }));
  return [
    "You are an inventory assistant for a small retail shop.",
    `For each product, suggest how many units to reorder so stock covers about 14 days of sales and stays above the minimum stock level. Sales are for the last ${days} days.`,
    "Reply with JSON only: an array of objects {\"sku\": string, \"suggestedQuantity\": whole number >= 0, \"reason\": short sentence}.",
    "Products:",
    JSON.stringify(data)
  ].join("\n");
}

export async function callGemini(prompt, { apiKey, model, fetchImpl = fetch, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 }
        }),
        signal: controller.signal
      }
    );
    if (!response.ok) throw new Error(`AI service returned HTTP ${response.status}`);
    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string") throw new Error("AI answer has no text");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

// Parses and checks the AI answer. Returns a Map sku -> {suggestedQuantity, reason}.
// Anything invalid is dropped so the caller can use the fallback for that product.
export function parseAiAnswer(text, items) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("AI answer is not valid JSON");
  }
  if (!Array.isArray(parsed)) throw new Error("AI answer is not a list");
  const bySku = new Map(items.map((i) => [i.sku, i]));
  const result = new Map();
  for (const row of parsed) {
    const item = row && bySku.get(row.sku);
    if (!item) continue;
    const q = row.suggestedQuantity;
    const max = Math.max(10 * item.minStock, 20);
    if (!Number.isInteger(q) || q < 0 || q > max) continue;
    result.set(item.sku, {
      suggestedQuantity: q,
      reason: typeof row.reason === "string" ? row.reason.slice(0, 200) : "AI suggestion"
    });
  }
  return result;
}

export async function getReorderSuggestions(products, sales, options = {}) {
  const items = buildItems(products, sales);
  let aiMap = new Map();
  let aiError = null;
  if (items.length > 0) {
    try {
      const text = await callGemini(buildPrompt(items), {
        apiKey: options.apiKey ?? process.env.GEMINI_API_KEY,
        model: options.model ?? process.env.AI_MODEL ?? "gemini-flash-latest",
        fetchImpl: options.fetchImpl,
        timeoutMs: options.timeoutMs
      });
      aiMap = parseAiAnswer(text, items);
    } catch (error) {
      aiError = error.name === "AbortError" ? "AI service timed out" : error.message;
      console.error("AI reorder suggestion failed:", aiError);
    }
  }
  const suggestions = items.map((item) => {
    const ai = aiMap.get(item.sku);
    const base = {
      productId: item.productId,
      name: item.name,
      sku: item.sku,
      currentStock: item.currentStock,
      minStock: item.minStock
    };
    if (ai) return { ...base, ...ai, source: "ai" };
    return { ...base, ...fallbackSuggestion(item), source: "fallback" };
  });
  return { suggestions, aiAvailable: aiError === null };
}
