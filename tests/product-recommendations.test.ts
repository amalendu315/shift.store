import { test } from "node:test";
import assert from "node:assert/strict";
import { relatedProducts } from "../src/product-recommendations.ts";
import type { Product } from "../src/lib.ts";

const product = (
  id: string,
  category: string,
  price: number,
  published = true,
  featured = false,
) => ({ id, name: id, category, price, published, featured }) as Product;

test("related products prefer published category matches and exclude the current item", () => {
  const current = product("current", "Lighting", 1000);
  const result = relatedProducts(
    current,
    [
      current,
      product("other", "Home", 950, true, true),
      product("match", "Lighting", 1200),
      product("draft", "Lighting", 900, false),
    ],
    3,
  );
  assert.deepEqual(
    result.map((item) => item.id),
    ["match", "other"],
  );
});

test("manual related products use the selected order and hide drafts", () => {
  const current = {
    ...product("current", "Lighting", 1000),
    related_product_ids: ["second", "draft", "first"],
  };
  assert.deepEqual(
    relatedProducts(current, [
      product("first", "Lighting", 900),
      product("second", "Home", 3000),
      product("draft", "Lighting", 1100, false),
    ]).map((item) => item.id),
    ["second", "first"],
  );
});
