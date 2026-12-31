import type { Category } from "./catalog.types";

export function createCatalogLoader(
  fetchCategories: (signal: AbortSignal, background: boolean) => Promise<Category[]>,
  canApply: () => boolean,
  apply: (categories: Category[], background: boolean) => void,
  reportError: (error: unknown) => void,
) {
  let active = false;
  let pending: AbortController | undefined;

  return {
    activate() {
      active = true;
    },
    invalidate() {
      active = false;
      pending?.abort();
      pending = undefined;
    },
    async load(background = false) {
      if (!active || !canApply()) return;
      // Una revisión de fondo nunca interrumpe la carga que pidió el usuario.
      if (background && pending) return;
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const categories = await fetchCategories(controller.signal, background);
        if (!controller.signal.aborted && canApply()) apply(categories, background);
      } catch (error: unknown) {
        if (!controller.signal.aborted && canApply()) reportError(error);
      } finally {
        if (pending === controller) pending = undefined;
      }
    },
  };
}
