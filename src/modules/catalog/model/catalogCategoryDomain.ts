import type { Category } from "./catalog.types";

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
