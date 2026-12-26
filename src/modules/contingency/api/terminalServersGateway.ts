import { getApiBaseUrl, isLocalServerUrl } from "../../../shared/api";
import type { ServerKind, TerminalServers } from "../model/contingency.types";

/** Direcciones que recuerda esta computadora. Sólo la aplicación de escritorio puede guardarlas. */
export const terminalServersGateway = {
  async get(): Promise<TerminalServers> {
    const activeUrl = getApiBaseUrl();
    const setup = await window.runtimeConfig?.getServerSetup?.();
    const isLocal = isLocalServerUrl(activeUrl);
    const localUrl = setup?.localUrl ?? (isLocal ? activeUrl : null);
    const cloudUrl = setup?.cloudUrl ?? (isLocal ? null : activeUrl);
    return {
      editable: Boolean(setup && !setup.managed),
      activeUrl,
      activeKind:
        activeUrl === localUrl
          ? "local"
          : activeUrl === cloudUrl
            ? "cloud"
            : isLocal
              ? "local"
              : "cloud",
      localUrl,
      cloudUrl,
    };
  },

  /** Motivo por el que esta computadora no podría usar esa dirección, o null si puede. */
  async findProblem(address: string): Promise<string | null> {
    const result = await window.runtimeConfig?.testServer?.(address);
    return result && !result.success ? result.error : null;
  },

  async remember(kind: ServerKind, address: string | null): Promise<void> {
    const result = await window.runtimeConfig?.rememberServer?.(kind, address);
    if (result && !result.success) throw new Error(result.error);
  },
};
