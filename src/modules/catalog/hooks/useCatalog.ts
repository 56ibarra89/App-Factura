import { useContext, useEffect } from "react";
import { CatalogContext } from "../model/CatalogContext";

export function useCatalog({ refreshOnOpen = false } = {}) {
  const context = useContext(CatalogContext);
  const refresh = context?.refreshCategories;
  // Otras terminales pueden haber actualizado las fotos desde el último ingreso.
  useEffect(() => {
    if (refreshOnOpen) void refresh?.();
  }, [refreshOnOpen, refresh]);
  if (!context) {
    throw new Error(
      "useCatalog debe usarse dentro de CatalogProvider",
    );
  }
  return context;
}
