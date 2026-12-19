import StockMovement from "../models/StockMovement.js";

const MAX_REASON_LENGTH = 200;
const DEFAULT_MOVEMENT_LIMIT = 100;
const DEFAULT_SALES_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Pure builder so movement logic can be unit-tested without MongoDB (CH-11).
// `product` is the document AFTER the quantity update.
export function buildMovement(product, change, reason = "") {
  const quantityAfter = product.quantity;
  const quantityBefore = quantityAfter - change;
  const cleanReason = typeof reason === "string"
    ? reason.trim().slice(0, MAX_REASON_LENGTH)
    : "";
  return {
    product: product._id,
    productName: product.name,
    sku: product.sku,
    type: change > 0 ? "in" : "out",
    quantity: Math.abs(change),
    quantityBefore,
    quantityAfter,
    reason: cleanReason
  };
}

// Single write path for movement records (CH-11).
export async function recordMovement(product, change, reason = "") {
  return StockMovement.create(buildMovement(product, change, reason));
}

export function listMovements(productId, limit = DEFAULT_MOVEMENT_LIMIT) {
  return StockMovement.find({ product: productId }).sort({ createdAt: -1 }).limit(limit);
}

// Units sold (type "out") per product over the last `days` days.
export async function salesByProduct(days = DEFAULT_SALES_DAYS) {
  const since = new Date(Date.now() - days * MS_PER_DAY);
  const rows = await StockMovement.aggregate([
    { $match: { type: "out", createdAt: { $gte: since } } },
    { $group: { _id: "$product", sold: { $sum: "$quantity" } } }
  ]);
  const map = new Map();
  rows.forEach((r) => map.set(String(r._id), r.sold));
  return map;
}
