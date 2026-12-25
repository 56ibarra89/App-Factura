import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { validateSetupApiBaseUrl } from "./ipcSecurity";

export interface ProbedServerIdentity {
  service: string;
  nodeOriginId: string;
  nodeRole: string;
  operationalMode: string;
  writeEnabled: boolean;
  generation: number;
  activeOriginId: string | null;
  timestamp: string;
}

async function fetchServerIdentityOptional(
  apiBaseUrl: string,
): Promise<ProbedServerIdentity | undefined> {
  try {
    const res = await fetch(`${apiBaseUrl}/health/server-info`, {
      redirect: "error",
      signal: AbortSignal.timeout(3500),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return undefined;
    const raw = (await res.json()) as Record<string, unknown>;
    if (!raw || typeof raw !== "object" || typeof raw.operationalMode !== "string") {
      return undefined;
    }
    return {
      service: typeof raw.service === "string" ? raw.service : "pizza-pos-api",
      nodeOriginId:
        typeof raw.nodeOriginId === "string" ? raw.nodeOriginId : "unknown",
      nodeRole: typeof raw.nodeRole === "string" ? raw.nodeRole : "primary",
      operationalMode: raw.operationalMode,
      writeEnabled: raw.writeEnabled === true,
      generation: typeof raw.generation === "number" ? raw.generation : 1,
      activeOriginId:
        typeof raw.activeOriginId === "string" ? raw.activeOriginId : null,
      timestamp:
        typeof raw.timestamp === "string"
          ? raw.timestamp
          : new Date().toISOString(),
    };
  } catch {
    return undefined;
  }
}

/**
 * En desarrollo la ventana se carga desde una dirección web y el servidor puede rechazarla por su
 * origen, aunque responda a esta prueba nativa. La aplicación instalada no envía origen.
 */
async function rejectsAppOrigin(
  apiBaseUrl: string,
  appUrl: string,
): Promise<boolean> {
  if (!/^https?:/.test(appUrl)) return false;
  const { origin } = new URL(appUrl);
  const response = await fetch(`${apiBaseUrl}/health/ready`, {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: { Accept: "application/json", Origin: origin },
  });
  const allowed = response.headers.get("access-control-allow-origin");
  return allowed !== origin && allowed !== "*";
}

export async function testServerConnection(value: unknown, appUrl = "") {
  const apiBaseUrl = validateSetupApiBaseUrl(value);
  if (!apiBaseUrl) {
    return { success: false, error: "Ingresa una dirección local válida o una URL HTTPS." } as const;
  }

  try {
    const response = await fetch(`${apiBaseUrl}/health/ready`, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return { success: false, error: "El servidor respondió, pero la API todavía no está lista." } as const;
    }

    const body = await response.json();
    if (body?.status === "ok" && body?.database === "up") {
      if (await rejectsAppOrigin(apiBaseUrl, appUrl)) {
        return {
          success: false,
          error: "El servidor responde, pero no autoriza a este programa. Agrega su origen en CORS_ORIGINS de ese servidor.",
        } as const;
      }
      const serverInfo = await fetchServerIdentityOptional(apiBaseUrl);
      return {
        success: true,
        apiBaseUrl,
        ...(serverInfo ? { serverInfo } : {}),
      } as const;
    }
  } catch {
    return { success: false, error: "No se pudo comprobar la conexión. Revisa la dirección y la red." } as const;
  }

  return { success: false, error: "La dirección no devolvió el estado esperado de App-Factura." } as const;
}

export interface ServerConfigFields {
  apiBaseUrl?: string;
  localApiBaseUrl?: string;
  cloudApiBaseUrl?: string | null;
}

export function writeServerConfig(filePath: string, changes: ServerConfigFields): void {
  let existing: unknown;
  try {
    existing = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  const fields = existing && typeof existing === "object" && !Array.isArray(existing)
    ? existing
    : {};
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify({ ...fields, ...changes }, null, 2), "utf8");
    fs.renameSync(tempPath, filePath);
  } finally {
    fs.rmSync(tempPath, { force: true });
  }
}
