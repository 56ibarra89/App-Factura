import { apiClient } from "../../../shared/api";
import type { Category, ExtraIngredientDef, Product } from "../model/catalog.types";

export interface ProductPayload {
  categoryId: string;
  name: string;
  description?: string;
  isActive: boolean;
  hasMultipleSizes: boolean;
  prices: Product["prices"];
  isCombo?: boolean;
  comboGroups?: Product["comboGroups"];
}

export interface CategoryPayload {
  label: string;
  icon?: string;
  kitchenId?: string | null;
  requiresPreparation?: boolean;
}

export interface CategoryExtraPayload {
  name: string;
  isActive: boolean;
  sortOrder: number;
  prices: ExtraIngredientDef["prices"];
}

export interface ProductGateway {
  listCategories(signal?: AbortSignal, includeMetrics?: boolean): Promise<Category[]>;
  createProduct(payload: ProductPayload): Promise<void>;
  updateProduct(id: string, payload: ProductPayload): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  createCategory(payload: CategoryPayload): Promise<void>;
  updateCategory(id: string, payload: CategoryPayload): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  createCategoryExtra(categoryId: string, payload: CategoryExtraPayload): Promise<void>;
  updateCategoryExtra(categoryId: string, extraId: string, payload: CategoryExtraPayload): Promise<void>;
  deleteCategoryExtra(categoryId: string, extraId: string): Promise<void>;
}

export const productGateway: ProductGateway = {
  listCategories: (signal, includeMetrics = true) =>
    apiClient("/products/categories?includeProductExtras=false" + (includeMetrics ? "" : "&includeMetrics=false"), {
      signal,
      validateResponse: (value) => {
        if (!Array.isArray(value) || !value.every((category) =>
          typeof category?.label === "string" &&
          Array.isArray(category.items) &&
          category.items.every((product: Product | undefined) =>
            typeof product?.name === "string" && hasValidPrices(product.prices) &&
            (product.extras === undefined || hasValidExtras(product.extras)),
          ) &&
          (category.extras === undefined || hasValidExtras(category.extras))
        )) {
          throw new Error("El catálogo devuelto por el servidor no es válido.");
        }
        return value;
      },
    }),

  async createProduct(payload) {
    await apiClient("/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateProduct(id, payload) {
    await apiClient(`/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async deleteProduct(id) {
    await apiClient(`/products/${id}`, { method: "DELETE" });
  },

  async createCategory(payload) {
    await apiClient("/products/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateCategory(id, payload) {
    await apiClient(`/products/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async deleteCategory(id) {
    await apiClient(`/products/categories/${id}`, { method: "DELETE" });
  },

  async createCategoryExtra(categoryId, payload) {
    await apiClient(`/products/categories/${categoryId}/extras`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateCategoryExtra(categoryId, extraId, payload) {
    await apiClient(`/products/categories/${categoryId}/extras/${extraId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async deleteCategoryExtra(categoryId, extraId) {
    await apiClient(`/products/categories/${categoryId}/extras/${extraId}`, { method: "DELETE" });
  },
};

function hasValidPrices(value: unknown): boolean {
  return Array.isArray(value) && value.every((price) =>
    typeof price?.size === "string" && Number.isFinite(price.price),
  );
}

function hasValidExtras(value: unknown): boolean {
  return Array.isArray(value) && value.every((extra) =>
    typeof extra?.name === "string" && hasValidPrices(extra.prices),
  );
}
