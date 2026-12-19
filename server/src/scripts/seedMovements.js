// Creates about 30 days of sample sales for every product, so the AI has history.
// Run from the server folder:  node src/scripts/seedMovements.js
import dotenv from "dotenv";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import StockMovement from "../models/StockMovement.js";

dotenv.config();
await mongoose.connect(process.env.MONGO_URI);
const products = await Product.find();
const docs = [];
for (const p of products) {
  for (let day = 30; day >= 1; day--) {
    const sold = Math.floor(Math.random() * 4); // 0 to 3 units a day
    if (sold === 0) continue;
    const when = new Date(Date.now() - day * 24 * 60 * 60 * 1000);
    docs.push({
      product: p._id, productName: p.name, sku: p.sku, type: "out", quantity: sold,
      quantityBefore: 0, quantityAfter: 0, reason: "Sample sale (seed)", createdAt: when
    });
  }
}
// collection.insertMany keeps our back-dated createdAt (Mongoose would overwrite it)
await StockMovement.collection.insertMany(docs);
console.log(`Inserted ${docs.length} sample movements for ${products.length} products.`);
await mongoose.disconnect();
