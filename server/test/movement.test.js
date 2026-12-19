import test from "node:test";
import assert from "node:assert/strict";
import { buildMovement } from "../src/services/movementService.js";

const productAfterIn = {
  _id: "prod1",
  name: "Whole Milk",
  sku: "MILK-1L",
  quantity: 15
};

const productAfterOut = {
  _id: "prod1",
  name: "Whole Milk",
  sku: "MILK-1L",
  quantity: 7
};

test("buildMovement records type 'in' and quantities for positive change", () => {
  const movement = buildMovement(productAfterIn, 5, "Restock");
  assert.equal(movement.type, "in");
  assert.equal(movement.quantity, 5);
  assert.equal(movement.quantityBefore, 10);
  assert.equal(movement.quantityAfter, 15);
  assert.equal(movement.product, "prod1");
  assert.equal(movement.productName, "Whole Milk");
  assert.equal(movement.sku, "MILK-1L");
  assert.equal(movement.reason, "Restock");
});

test("buildMovement records type 'out' and absolute quantity for negative change", () => {
  const movement = buildMovement(productAfterOut, -3, "Customer sale");
  assert.equal(movement.type, "out");
  assert.equal(movement.quantity, 3);
  assert.equal(movement.quantityBefore, 10);
  assert.equal(movement.quantityAfter, 7);
});

test("buildMovement trims reason and truncates to 200 characters", () => {
  const longReason = `   ${"a".repeat(250)}   `;
  const movement = buildMovement(productAfterIn, 1, longReason);
  assert.equal(movement.reason.length, 200);
  assert.equal(movement.reason, "a".repeat(200));
});

test("buildMovement turns non-string reason into an empty string", () => {
  assert.equal(buildMovement(productAfterIn, 1, 12345).reason, "");
  assert.equal(buildMovement(productAfterIn, 1, { text: "bad" }).reason, "");
  assert.equal(buildMovement(productAfterIn, 1, null).reason, "");
});
