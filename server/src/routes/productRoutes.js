import express from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import { recordMovement, listMovements } from "../services/movementService.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const search = req.query.search || "";
    const products = await Product.find({
      name: { $regex: search, $options: "i" }
    }).sort({ createdAt: -1 });
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/", async (req, res) => {
  try {
    const product = await Product.create(req.body);
    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ message: "Product deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.patch("/:id/stock", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid product ID." });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const change = body.change;
    if (!Number.isInteger(change) || change === 0) {
      return res.status(400).json({ message: "Stock adjustment must be a non-zero whole number." });
    }

    // Selling is only allowed when enough stock exists (no negative stock).
    const filter = { _id: req.params.id };
    if (change < 0) filter.quantity = { $gte: Math.abs(change) };

    const product = await Product.findOneAndUpdate(
      filter,
      { $inc: { quantity: change } },
      { new: true }
    );
    if (!product) {
      const exists = await Product.exists({ _id: req.params.id });
      if (!exists) return res.status(404).json({ message: "Product not found." });
      return res.status(400).json({ message: "Insufficient stock. Quantity cannot become negative." });
    }

    // CH-11: record the movement. A failure here is logged but does not undo the stock change.
    try {
      await recordMovement(product, change, body.reason);
    } catch (movementError) {
      console.error("Could not record stock movement:", movementError.message);
    }
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: "An unexpected server error occurred." });
  }
});

// CH-11: movement history of one product, newest first.
router.get("/:id/movements", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid product ID." });
    }
    const exists = await Product.exists({ _id: req.params.id });
    if (!exists) {
      return res.status(404).json({ message: "Product not found." });
    }
    res.json(await listMovements(req.params.id));
  } catch (error) {
    res.status(500).json({ message: "An unexpected server error occurred." });
  }
});

export default router;
