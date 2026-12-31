import { useEffect } from "react";
import { productPhotoCache } from "../api/productPhotoCache";
import { useCatalog } from "./useCatalog";

const MENU_CHECK_MS = 2 * 60_000;

/**
 * Menú de la pantalla de venta: deja listas las fotos y detecta cambios hechos en otros equipos.
 * No se usa en la administración, donde refrescar solo podría borrar un formulario a medio llenar.
 */
export function useSalesMenu() {
  const { categories, checkForUpdates } = useCatalog({ refreshOnOpen: true });

  useEffect(() => {
    productPhotoCache.preload(categories.flatMap((category) => category.items));
  }, [categories]);

  useEffect(() => () => productPhotoCache.stop(), []);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void checkForUpdates();
    };
    const timer = window.setInterval(check, MENU_CHECK_MS);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [checkForUpdates]);

  return { categories };
}
