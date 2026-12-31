import { useState, useEffect, ReactNode, useCallback, useMemo } from "react";
import type { Category, ExtraIngredientDef, Product } from "./catalog.types";
import { useAuth } from "../../auth";
import { accessTokenStore } from "../../../shared/api";
import { CatalogContext } from "./CatalogContext";
import { hydrateCatalogCategories, mergeCatalogUpdate } from "./catalogCategoryDomain";
import { createCatalogLoader } from "./catalogLoader";
import {
  productGateway,
  type ProductGateway,
} from "../api/productGateway";

interface CatalogProviderProps {
  children: ReactNode;
  gateway?: ProductGateway;
}

export const CatalogProvider = ({
  children,
  gateway = productGateway,
}: CatalogProviderProps) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const { isLoggedIn, hasPermission } = useAuth();
  const canRead = isLoggedIn && hasPermission("products.read");
  const sessionRevision = accessTokenStore.getSessionRevision();
  const loader = useMemo(
    () => createCatalogLoader(
      (signal, background) => gateway.listCategories(signal, !background),
      () => canRead && accessTokenStore.getSessionRevision() === sessionRevision,
      (data, background) => {
        const incoming = hydrateCatalogCategories(data);
        setCategories((current) => background ? mergeCatalogUpdate(current, incoming) : incoming);
      },
      (error) => console.error("Error al cargar categorías desde el backend:", error),
    ),
    [canRead, gateway, sessionRevision],
  );
  const loadCategories = useCallback(() => loader.load(), [loader]);
  const checkForUpdates = useCallback(() => loader.load(true), [loader]);

  useEffect(() => {
    setCategories([]);
    loader.activate();
    void loader.load();
    return loader.invalidate;
  }, [loader]);

  const addProduct = useCallback(
    async (categoryName: string, product: Product) => {
      try {
        const cat = categories.find((c) => c.label === categoryName);
        if (!cat?.id) throw new Error("Categoría no encontrada");

        await gateway.createProduct({
          categoryId: cat.id,
          name: product.name,
          description: product.description,
          isActive: true,
          hasMultipleSizes: product.hasMultipleSizes ?? false,
          prices: product.prices,
          isCombo: product.isCombo ?? false,
          comboGroups: product.comboGroups,
        });
        await loadCategories();
      } catch (error) {
        console.error("Error al crear producto:", error);
        throw error;
      }
    },
    [categories, gateway, loadCategories],
  );

  const updateProduct = useCallback(
    async (categoryName: string, oldName: string, updatedProduct: Product) => {
      try {
        const cat = categories.find((c) => c.label === categoryName);
        const prod = updatedProduct.id
          ? categories
              .flatMap((category) => category.items)
              .find((product) => product.id === updatedProduct.id)
          : categories
              .flatMap((category) => category.items)
              .find((product) => product.name === oldName);
        if (!cat?.id || !prod?.id)
          throw new Error("Categoría o Producto no encontrado");

        await gateway.updateProduct(prod.id, {
          categoryId: cat.id,
          name: updatedProduct.name,
          description: updatedProduct.description,
          isActive: true,
          hasMultipleSizes: updatedProduct.hasMultipleSizes ?? false,
          prices: updatedProduct.prices,
          isCombo: updatedProduct.isCombo ?? false,
          comboGroups: updatedProduct.comboGroups,
        });
        await loadCategories();
      } catch (error) {
        console.error("Error al actualizar producto:", error);
        throw error;
      }
    },
    [categories, gateway, loadCategories],
  );

  const deleteProduct = useCallback(
    async (categoryName: string, productName: string) => {
      try {
        const cat = categories.find((c) => c.label === categoryName);
        const prod = cat?.items.find((p) => p.name === productName);
        if (prod?.id) {
          await gateway.deleteProduct(prod.id);
          await loadCategories();
        }
      } catch (error) {
        console.error("Error al eliminar producto:", error);
        throw error;
      }
    },
    [categories, gateway, loadCategories],
  );

  const addCategory = useCallback(
    async (categoryName: string, icon?: string, kitchenId?: string, requiresPreparation?: boolean) => {
      try {
        if (categories.some((cat) => cat.label === categoryName)) return;
        await gateway.createCategory({ label: categoryName, icon, kitchenId, requiresPreparation });
        await loadCategories();
      } catch (error) {
        console.error("Error al crear categoría:", error);
        throw error;
      }
    },
    [categories, gateway, loadCategories],
  );

  const updateCategory = useCallback(
    async (
      oldName: string,
      newName: string,
      icon?: string,
      kitchenId?: string | null,
      requiresPreparation?: boolean,
    ) => {
      try {
        const cat = categories.find((c) => c.label === oldName);
        if (cat?.id) {
          await gateway.updateCategory(cat.id, {
            label: newName,
            icon,
            kitchenId,
            requiresPreparation,
          });
          await loadCategories();
        }
      } catch (error) {
        console.error("Error al actualizar categoría:", error);
        throw error;
      }
    },
    [categories, gateway, loadCategories],
  );

  const deleteCategory = useCallback(
    async (categoryName: string) => {
      try {
        const cat = categories.find((c) => c.label === categoryName);
        if (cat?.id) {
          await gateway.deleteCategory(cat.id);
          await loadCategories();
        }
      } catch (error) {
        console.error("Error al eliminar categoría:", error);
        throw error;
      }
    },
    [categories, gateway, loadCategories],
  );

  const saveCategoryExtra = useCallback(
    async (categoryId: string, extra: ExtraIngredientDef) => {
      const payload = {
        name: extra.name,
        isActive: extra.isActive ?? true,
        sortOrder: extra.sortOrder ?? 0,
        prices: extra.prices,
      };
      if (extra.id) {
        await gateway.updateCategoryExtra(categoryId, extra.id, payload);
      } else {
        await gateway.createCategoryExtra(categoryId, payload);
      }
      await loadCategories();
    },
    [gateway, loadCategories],
  );

  const deleteCategoryExtra = useCallback(
    async (categoryId: string, extraId: string) => {
      await gateway.deleteCategoryExtra(categoryId, extraId);
      await loadCategories();
    },
    [gateway, loadCategories],
  );

  const setPhotoVersion = useCallback((productId: string, photoVersion?: string) => {
    if (!canRead || accessTokenStore.getSessionRevision() !== sessionRevision) return;
    setCategories((current) => current.map((category) => ({
      ...category,
      items: category.items.map((item) =>
        item.id === productId ? { ...item, photoVersion } : item),
    })));
    // Cancela cualquier lectura anterior sin depender de la red para mostrar el cambio.
    void loadCategories();
  }, [canRead, sessionRevision, loadCategories]);

  const contextValue = useMemo(
    () => ({
      categories,
      addProduct,
      updateProduct,
      deleteProduct,
      addCategory,
      updateCategory,
      deleteCategory,
      saveCategoryExtra,
      deleteCategoryExtra,
      refreshCategories: loadCategories,
      checkForUpdates,
      setPhotoVersion,
    }),
    [
      categories,
      addProduct,
      updateProduct,
      deleteProduct,
      addCategory,
      updateCategory,
      deleteCategory,
      saveCategoryExtra,
      deleteCategoryExtra,
      setPhotoVersion,
      loadCategories,
      checkForUpdates,
    ],
  );

  return (
    <CatalogContext.Provider value={contextValue}>
      {children}
    </CatalogContext.Provider>
  );
};
