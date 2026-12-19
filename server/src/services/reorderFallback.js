// Rule-based reorder suggestion. Used when the AI is unavailable (reliability)
// and as a sanity baseline for the AI answer.
// suggested = 2 x minStock + averageDailySales x leadTimeDays - currentStock
export function fallbackSuggestion(item, leadTimeDays = 7) {
  const target = 2 * item.minStock + item.avgDailySales * leadTimeDays;
  const suggestedQuantity = Math.max(0, Math.ceil(target - item.currentStock));
  return {
    suggestedQuantity,
    reason: `Rule-based: 2 x minimum (${item.minStock}) + ${leadTimeDays} days of sales (${(item.avgDailySales * leadTimeDays).toFixed(1)}) - stock (${item.currentStock}).`
  };
}
