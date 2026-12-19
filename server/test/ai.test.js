import test from "node:test";
import assert from "node:assert/strict";
import { fallbackSuggestion } from "../src/services/reorderFallback.js";
import { buildItems, buildPrompt, parseAiAnswer, getReorderSuggestions } from "../src/services/aiService.js";

const products = [
  { _id: "p1", name: "Milk", sku: "MILK1", quantity: 2, minStock: 5 },
  { _id: "p2", name: "Rice", sku: "RICE1", quantity: 0, minStock: 10 }
];
const sales = new Map([["p1", 30], ["p2", 60]]); // 1 and 2 units a day

test("fallback formula: 2 x min + 7 days of sales - stock", () => {
  const r = fallbackSuggestion({ minStock: 5, avgDailySales: 1, currentStock: 2 });
  assert.equal(r.suggestedQuantity, 15); // 10 + 7 - 2
});

test("fallback never returns a negative quantity", () => {
  const r = fallbackSuggestion({ minStock: 1, avgDailySales: 0, currentStock: 50 });
  assert.equal(r.suggestedQuantity, 0);
});

test("prompt contains only name, SKU and numbers", () => {
  const prompt = buildPrompt(buildItems(products, sales));
  assert.ok(prompt.includes("MILK1"));
  assert.ok(!prompt.includes("p1")); // internal ids are not sent
});

test("AI answer: invalid values are dropped", () => {
  const items = buildItems(products, sales);
  const text = JSON.stringify([
    { sku: "MILK1", suggestedQuantity: 12, reason: "ok" },
    { sku: "RICE1", suggestedQuantity: -3, reason: "bad" },
    { sku: "NONE", suggestedQuantity: 5 }
  ]);
  const map = parseAiAnswer(text, items);
  assert.equal(map.size, 1);
  assert.equal(map.get("MILK1").suggestedQuantity, 12);
});

test("AI answer: decimals and non-JSON are rejected", () => {
  const items = buildItems(products, sales);
  assert.equal(parseAiAnswer(JSON.stringify([{ sku: "MILK1", suggestedQuantity: 2.5 }]), items).size, 0);
  assert.throws(() => parseAiAnswer("hello", items));
});

test("AT-1: valid AI answer gives source ai", async () => {
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify([
      { sku: "MILK1", suggestedQuantity: 14, reason: "x" }, { sku: "RICE1", suggestedQuantity: 30, reason: "y" }]) }] } }] })
  });
  const r = await getReorderSuggestions(products, sales, { apiKey: "k", model: "m", fetchImpl });
  assert.equal(r.aiAvailable, true);
  assert.deepEqual(r.suggestions.map((s) => s.source), ["ai", "ai"]);
});

test("AT-2: missing key falls back, no crash", async () => {
  const r = await getReorderSuggestions(products, sales, { apiKey: "" });
  assert.equal(r.aiAvailable, false);
  assert.ok(r.suggestions.every((s) => s.source === "fallback"));
});

test("AT-3: timeout falls back", async () => {
  const fetchImpl = (url, opts) => new Promise((_, reject) => {
    opts.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
  });
  const r = await getReorderSuggestions(products, sales, { apiKey: "k", model: "m", fetchImpl, timeoutMs: 50 });
  assert.ok(r.suggestions.every((s) => s.source === "fallback"));
});

test("AT-4: HTTP error and non-JSON text fall back", async () => {
  const bad = async () => ({ ok: false, status: 503 });
  const r1 = await getReorderSuggestions(products, sales, { apiKey: "k", model: "m", fetchImpl: bad });
  assert.ok(r1.suggestions.every((s) => s.source === "fallback"));
  const text = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }) });
  const r2 = await getReorderSuggestions(products, sales, { apiKey: "k", model: "m", fetchImpl: text });
  assert.ok(r2.suggestions.every((s) => s.source === "fallback"));
});

test("AT-5: one bad value falls back for that product only", async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify([
    { sku: "MILK1", suggestedQuantity: 10, reason: "a" }, { sku: "RICE1", suggestedQuantity: -1, reason: "b" }]) }] } }] }) });
  const r = await getReorderSuggestions(products, sales, { apiKey: "k", model: "m", fetchImpl });
  assert.deepEqual(r.suggestions.map((s) => s.source), ["ai", "fallback"]);
});

test("AT-6: no products gives an empty list", async () => {
  const r = await getReorderSuggestions([], new Map(), { apiKey: "" });
  assert.deepEqual(r.suggestions, []);
});
