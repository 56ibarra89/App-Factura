/// <reference types="vite-plugin-electron/electron-env" />

declare namespace NodeJS {
  interface ProcessEnv {
    /**
     * The built directory structure
     *
     * ```tree
     * ├─┬─┬ dist
     * │ │ └── index.html
     * │ │
     * │ ├─┬ dist-electron
     * │ │ ├── main.js
     * │ │ └── preload.js
     * │
     * ```
     */
    APP_ROOT: string
    /** /dist/ or /public/ */
    VITE_PUBLIC: string
  }
}

interface ElectronSystemPrinter {
  name: string;
  displayName: string;
  description: string;
  status: number;
  isDefault: boolean;
}

interface ElectronNativeOperationResult {
  success: boolean;
  error?: string;
}

// Used in Renderer process, expose in `preload.ts`
interface Window {
  printAPI?: {
    printSilent: (
      options?: { deviceName?: string },
    ) => Promise<ElectronNativeOperationResult>;
    getSystemPrinters: () => Promise<ElectronSystemPrinter[]>;
    testNetworkPrinter: (options: {
      host: string;
      port?: number;
      timeoutMs?: number;
    }) => Promise<{ success: boolean; latencyMs?: number; error?: string }>;
    printNetworkTicket: (options: {
      host: string;
      port?: number;
      data: number[] | Uint8Array;
      timeoutMs?: number;
    }) => Promise<ElectronNativeOperationResult>;
    openNetworkCashDrawer: (options: {
      host: string;
      port?: number;
      timeoutMs?: number;
    }) => Promise<ElectronNativeOperationResult>;
    printHtml: (options: {
      html: string;
      deviceName?: string;
    }) => Promise<ElectronNativeOperationResult>;
    openUsbCashDrawer: (options: {
      deviceName: string;
      timeoutMs?: number;
    }) => Promise<ElectronNativeOperationResult>;
  };
  authAPI?: {
    setToken: (token: string) => Promise<boolean>;
    clearToken: () => Promise<void>;
    hasToken: () => Promise<boolean>;
  };
  runtimeConfig?: {
    getApiBaseUrlSync: () => string;
    getApiBaseUrl: () => Promise<string>;
    getServerSetup: () => Promise<{
      apiBaseUrl: string;
      managed: boolean;
      localUrl: string | null;
      cloudUrl: string | null;
    } | null>;
    testServer: (address: string) => Promise<ServerSetupResult>;
    saveServer: (
      address: string,
      kind: "local" | "cloud",
    ) => Promise<ServerSetupResult>;
    rememberServer: (
      kind: "local" | "cloud",
      address: string | null,
    ) => Promise<{ success: true } | { success: false; error: string }>;
  };
}

interface ProbedServerIdentityInfo {
  service: string;
  nodeOriginId: string;
  nodeRole: string;
  operationalMode: string;
  writeEnabled: boolean;
  generation: number;
  activeOriginId: string | null;
  timestamp: string;
}

type ServerSetupResult =
  | { success: true; apiBaseUrl: string; serverInfo?: ProbedServerIdentityInfo }
  | { success: false; error: string };
