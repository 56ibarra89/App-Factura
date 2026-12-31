import { createContext } from "react";
import type { Category, ExtraIngredientDef, Product } from "./catalog.types";

export interface CatalogContextValue {
  categories: Category[];
  setPhotoVersion(productId: string, version?: string): void;
  addProduct(category: string, product: Product): Promise<void>;
  updateProduct(
    category: string,
    oldName: string,
    updatedProduct: Product,
  ): Promise<void>;
  deleteProduct(category: string, productName: string): Promise<void>;
  addCategory(
    categoryName: string,
    icon?: string,
    kitchenId?: string,
    requiresPreparation?: boolean,
  ): Promise<void>;
  updateCategory(
    oldName: string,
    newName: string,
    icon?: string,
    kitchenId?: string | null,
    requiresPreparation?: boolean,
  ): Promise<void>;
  deleteCategory(categoryName: string): Promise<void>;
  saveCategoryExtra(categoryId: string, extra: ExtraIngredientDef): Promise<void>;
  deleteCategoryExtra(categoryId: string, extraId: string): Promise<void>;
  refreshCategories(): Promise<void>;
  /** Revisa si el menú cambió en otro equipo; si sigue igual, no toca la pantalla. */
  checkForUpdates(): Promise<void>;
}

export const CatalogContext = createContext<
  CatalogContextValue | undefined
>(undefined);
