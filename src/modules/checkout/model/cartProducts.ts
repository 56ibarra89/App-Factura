import type { Product } from "../../catalog";
import { isSupplementalOrderItem, type OrderItem, type OrderItemInput } from "../../orders";

type ProductIdentity = Pick<OrderItemInput, "name" | "productId" | "categoryId">;

export function sameCartProduct(a: ProductIdentity, b: ProductIdentity) {
  if (a.productId && b.productId) return a.productId === b.productId;
  return a.name === b.name && (!a.categoryId || !b.categoryId || a.categoryId === b.categoryId);
}

export function productQuantities(products: Product[], cart: OrderItem[]) {
  const quantities = new Map<Product, number>();
  for (const item of cart) {
    if (isSupplementalOrderItem(item)) continue;
    const product = products.find(({ id, name, categoryId }) =>
      sameCartProduct(item, { productId: id, name, categoryId }),
    );
    if (product) quantities.set(product, (quantities.get(product) ?? 0) + item.quantity);
  }
  return quantities;
}

export function canClearDraft(cart: OrderItem[]) {
  return cart.length > 0 && cart.every((item) =>
    !item.isSentToKitchen && !item.certificateSerial && !item.note?.startsWith("Vale: ") &&
    !isSupplementalOrderItem(item),
  );
}
