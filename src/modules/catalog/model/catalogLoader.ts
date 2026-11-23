import type { Category } from "./catalog.types";

export function createCatalogLoader(
  fetchCategories: (signal: AbortSignal) => Promise<Category[]>,
  canApply: () => boolean,
  apply: (categories: Category[]) => void,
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
    async load() {
      if (!active || !canApply()) return;
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const categories = await fetchCategories(controller.signal);
        if (!controller.signal.aborted && canApply()) apply(categories);
      } catch (error: unknown) {
        if (!controller.signal.aborted && canApply()) reportError(error);
      } finally {
        if (pending === controller) pending = undefined;
      }
    },
  };
}
