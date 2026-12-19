import express from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import { salesByProduct } from "../services/movementService.js";
import { getReorderSuggestions } from "../services/aiService.js";

const router = express.Router();

// Tiny in-memory limiter so the AI quota cannot be used up by a loop (CH-10 will replace it).
const hits = new Map();
function limit(req, res, next) {
  const now = Date.now();
  const key = req.ip;
  const recent = (hits.get(key) || []).filter((t) => now - t < 60000);
  if (recent.length >= 10) {
    return res.status(429).json({ message: "Too many AI requests. Try again in a minute." });
  }
  recent.push(now);
  hits.set(key, recent);
  next();
}

// US-12: suggest reorder quantities. Changes no stock.
router.post("/reorder-suggestions", limit, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.productIds) ? req.body.productIds : null;
    let products;
    if (ids) {
      if (!ids.every((id) => mongoose.isValidObjectId(id))) {
        return res.status(400).json({ message: "productIds must be valid product IDs." });
      }
      products = await Product.find({ _id: { $in: ids } });
    } else {
      products = await Product.find({ $expr: { $lte: ["$quantity", "$minStock"] } });
    }
    const sales = await salesByProduct(30);
    const result = await getReorderSuggestions(products, sales);
    res.json({ generatedAt: new Date().toISOString(), ...result });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: "Could not create suggestions." });
  }
});

export default router;
