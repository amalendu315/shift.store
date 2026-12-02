import type { Product } from "./lib";

export function relatedProducts(
  product: Product,
  candidates: Product[],
  limit = 4,
) {
  if (product.related_product_ids?.length) {
    const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
    return product.related_product_ids
      .map((id) => byId.get(id))
      .filter(
        (candidate): candidate is Product =>
          !!candidate && candidate.id !== product.id && candidate.published,
      )
      .slice(0, limit);
  }
  return candidates
    .filter((candidate) => candidate.id !== product.id && candidate.published)
    .sort(
      (a, b) =>
        Number(b.category === product.category) -
          Number(a.category === product.category) ||
        Number(b.featured) - Number(a.featured) ||
        Math.abs(a.price - product.price) - Math.abs(b.price - product.price) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit);
}
