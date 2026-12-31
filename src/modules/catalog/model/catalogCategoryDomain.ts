import type { Category } from "./catalog.types";

/**
 * Incorpora una revisión de fondo, que llega sin ventas. Conserva las ventas ya mostradas para
 * que las categorías no cambien de lugar, y el mismo menú si nada cambió.
 */
export function mergeCatalogUpdate(current: Category[], incoming: Category[]): Category[] {
  const revenue = new Map(current.map((category) => [category.id, category.totalRevenue]));
  const updated = incoming.map((category) => ({
    ...category,
    totalRevenue: revenue.get(category.id) ?? category.totalRevenue,
  }));
  return JSON.stringify(updated) === JSON.stringify(current) ? current : updated;
}

export function hydrateCatalogCategories(categories: Category[]): Category[] {
  return categories.map((category) => {
    const extras = category.extras ?? [];
    const activeExtras = extras.filter((extra) => extra.isActive !== false);
    return {
      ...category,
      extras,
      items: category.items.map((product) => {
        const sizes = new Set(product.prices.map((price) => price.size.toLowerCase()));
        return {
          ...product,
          categoryId: product.categoryId ?? category.id,
          requiresPreparation: product.requiresPreparation ?? category.requiresPreparation,
          extras: product.extras ?? activeExtras
            .map((extra) => ({
              ...extra,
              prices: extra.prices.filter((price) => sizes.has(price.size.toLowerCase())),
            }))
            .filter((extra) => extra.prices.length > 0),
        };
      }),
    };
  });
}
