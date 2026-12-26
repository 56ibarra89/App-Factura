import { isIP } from "node:net";

const DEFAULT_PRINTER_PORT = 9100;
const DEFAULT_TIMEOUT_MS = 3000;
const MIN_TIMEOUT_MS = 500;
const MAX_TIMEOUT_MS = 10_000;
const MAX_PRINT_PAYLOAD_BYTES = 256 * 1024;

export interface ValidatedPrinterTarget {
  host: string;
  port: number;
  timeoutMs: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPrivateIpv4(host: string): boolean {
  if (isIP(host) !== 4) return false;

  const [first, second] = host.split(".").map(Number);
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function isAllowedRawPrinterPort(port: number): boolean {
  return Number.isInteger(port) && port >= 9100 && port <= 9109;
}

export function validatePrinterTarget(
  value: unknown,
): ValidatedPrinterTarget | null {
  if (!isRecord(value) || typeof value.host !== "string") return null;

  const host = value.host.trim();
  const port = value.port === undefined ? DEFAULT_PRINTER_PORT : value.port;
  const timeoutMs =
    value.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : value.timeoutMs;

  if (!isPrivateIpv4(host)) return null;
  if (typeof port !== "number" || !isAllowedRawPrinterPort(port)) return null;
  if (
    typeof timeoutMs !== "number" ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < MIN_TIMEOUT_MS ||
    timeoutMs > MAX_TIMEOUT_MS
  ) {
    return null;
  }

  return { host, port, timeoutMs };
}

export function validatePrintPayload(value: unknown): Buffer | null {
  let payload: Buffer;

  if (Array.isArray(value)) {
    if (
      !value.every(
        (byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255,
      )
    ) {
      return null;
    }
    payload = Buffer.from(value);
  } else if (value instanceof Uint8Array) {
    payload = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  } else {
    return null;
  }

  if (payload.byteLength === 0 || payload.byteLength > MAX_PRINT_PAYLOAD_BYTES) {
    return null;
  }

  return payload;
}

export function validateDeviceName(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return null;
  if (value.deviceName === undefined) return undefined;
  if (typeof value.deviceName !== "string") return null;

  const deviceName = value.deviceName.trim();
  if (deviceName.length === 0) return undefined;
  if (deviceName.length > 256) return null;
  return deviceName;
}

export function normalizeConfiguredApiBaseUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const normalizedPath = parsed.pathname.replace(/\/+$/, "");
    return normalizedPath === "" || normalizedPath === "/"
      ? parsed.origin
      : `${parsed.origin}${normalizedPath}`;
  } catch {
    return null;
  }
}

export function resolveRuntimeApiBaseUrl(options: {
  env?: Record<string, string | undefined>;
  configFileContent?: string | null;
  builtInUrl?: string;
}): string | null {
  const fromEnv = getApiBaseUrlOverride(options.env);
  if (fromEnv) return fromEnv;

  if (options.configFileContent) {
    try {
      const parsed: unknown = JSON.parse(options.configFileContent);
      if (isRecord(parsed)) {
        const fromConfig = normalizeConfiguredApiBaseUrl(parsed.apiBaseUrl);
        if (fromConfig) return fromConfig;
      }
    } catch {
      // Ignorar archivo JSON inválido y continuar con valor empaquetado
    }
  }

  return normalizeConfiguredApiBaseUrl(options.builtInUrl);
}

export function getApiBaseUrlOverride(env?: Record<string, string | undefined>): string | null {
  return normalizeConfiguredApiBaseUrl(env?.POS_API_BASE_URL) ??
    normalizeConfiguredApiBaseUrl(env?.VITE_API_BASE_URL);
}

function isLocalHost(host: string): boolean {
  const [first, second] = host.split(".").map(Number);
  return isPrivateIpv4(host) ||
    (isIP(host) === 4 && (first === 127 || (first === 100 && second >= 64 && second <= 127))) ||
    host === "localhost" || host === "[::1]" || host.endsWith(".local");
}

export type ServerKind = "local" | "cloud";

export function isServerKind(value: unknown): value is ServerKind {
  return value === "local" || value === "cloud";
}

export interface SavedServers {
  localUrl: string | null;
  cloudUrl: string | null;
}

/**
 * Direcciones que recuerda esta computadora. Las instalaciones anteriores sólo guardaron la que
 * está en uso: se clasifica por su dirección hasta que el usuario guarde la otra.
 */
export function resolveSavedServers(
  configFileContent: string | null,
  activeUrl: string | null,
): SavedServers {
  let saved: SavedServers = { localUrl: null, cloudUrl: null };
  try {
    const parsed: unknown = JSON.parse(configFileContent ?? "");
    if (isRecord(parsed)) {
      saved = {
        localUrl: validateSetupApiBaseUrl(parsed.localApiBaseUrl),
        cloudUrl: validateSetupApiBaseUrl(parsed.cloudApiBaseUrl),
      };
    }
  } catch {
    // Sin archivo o con un archivo inválido, sólo se conoce la dirección en uso.
  }
  if (!activeUrl || saved.localUrl === activeUrl || saved.cloudUrl === activeUrl) {
    return saved;
  }
  // Si la nube ya es otra, la dirección en uso sólo puede ser la del local.
  return isLocalHost(new URL(activeUrl).hostname) || saved.cloudUrl
    ? { ...saved, localUrl: saved.localUrl ?? activeUrl }
    : { ...saved, cloudUrl: saved.cloudUrl ?? activeUrl };
}

export function validateSetupApiBaseUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  const address = value.trim();
  if (!address) return null;

  try {
    const url = new URL(address.includes("://") ? address : `http://${address}`);
    if (url.username || url.password || url.search || url.hash) return null;

    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalHost(url.hostname))) return null;
    return normalizeConfiguredApiBaseUrl(url.href);
  } catch {
    return null;
  }
}

export function configuredApiOrigin(apiUrl: string | undefined): string | null {
  if (!apiUrl) return null;
  try {
    const parsed = new URL(apiUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildElectronCspHeader(apiOrigin: string | null): string {
  const connectSources = ["'self'", "ws://localhost:*", "http://localhost:*"];
  if (apiOrigin) {
    connectSources.push(apiOrigin);
    if (apiOrigin.startsWith("https://")) {
      connectSources.push(apiOrigin.replace("https://", "wss://"));
    } else if (apiOrigin.startsWith("http://")) {
      connectSources.push(apiOrigin.replace("http://", "ws://"));
    }
  }

  return [
    "default-src 'self'",
    "script-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-src 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    `connect-src ${connectSources.join(" ")}`,
  ].join("; ");
}
