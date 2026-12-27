import { getApiBaseUrl, normalizeApiBaseUrl } from "./apiBaseUrl";

export type ServerOperationalMode =
  | "local"
  | "read_only_query"
  | "contingency"
  | "cloud_primary"
  | "recovery"
  | "fenced_isolated"
  | "uncertain_blocked"
  | string;

export interface ServerAllowedOperations {
  orders: boolean;
  kitchen: boolean;
  cash: boolean;
  payments: boolean;
  cancellations: boolean;
  invoicing: boolean;
}

export interface ServerIdentityInfo {
  status: string;
  service: string;
  nodeOriginId: string;
  nodeRole: string;
  operationalMode: ServerOperationalMode;
  writeEnabled: boolean;
  isDraining: boolean;
  generation: number;
  activeOriginId: string | null;
  allowedOperations?: ServerAllowedOperations;
  diskFenceActive?: boolean;
  uncertainTableCount?: number;
  uncertainShiftCount?: number;
  /** Ausente en servidores anteriores, que sí aceptan entrar con PIN. */
  pinLoginEnabled?: boolean;
  timestamp: string;
}

export interface ServerModePresentation {
  badgeLabel: string;
  shortLabel: string;
  severity: "success" | "info" | "warning" | "error";
  description: string;
  cashierWritesAllowed: boolean;
}

export function formatServerHostLabel(rawBaseUrl: string): string {
  const clean = normalizeApiBaseUrl(rawBaseUrl);
  if (!clean) return "Sin configurar";
  try {
    const parsed = new URL(clean);
    return parsed.host;
  } catch {
    return clean;
  }
}

export function isLocalServerUrl(baseUrl: string): boolean {
  try {
    const { hostname: host, protocol } = new URL(baseUrl);
    if (protocol !== "http:" && protocol !== "https:") return false;
    return /^(?:10|127|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.[\d.]+$/.test(host)
      || /^\[(?:fc|fd|fe[89ab])/i.test(host)
      || host === "[::1]"
      || /^(?:[^.:]+|.+\.(?:local|lan|home\.arpa))$/.test(host);
  } catch {
    return false;
  }
}

export function describeServerConnection(
  baseUrl: string,
  identity: ServerIdentityInfo | null,
  reachable: boolean | null,
): { label: string; color: ServerModePresentation["severity"] } {
  let host = "";
  try {
    host = new URL(baseUrl).hostname.toLowerCase();
  } catch {
    return { label: "Servidor sin configurar", color: "warning" };
  }
  const cloud = host.endsWith(".herokuapp.com");
  const local = isLocalServerUrl(baseUrl);

  if (reachable === null) return { label: "Verificando conexión…", color: "info" };
  if (!reachable) {
    return { label: local ? "Sin conexión con el servidor local" : cloud ? "Sin conexión con la nube" : "Sin conexión con el servidor", color: "error" };
  }

  const mode = identity?.operationalMode;
  if (!local && mode === "contingency" && identity?.writeEnabled && !identity.isDraining) {
    return { label: "Operando en la nube por contingencia", color: "warning" };
  }
  if (mode === "read_only_query") {
    return { label: local ? "Servidor local conectado · Solo consulta" : "Conectado a la nube · Solo consulta", color: "info" };
  }
  const label = cloud || mode === "cloud_primary" ? "Conectado a la nube" : local ? "Servidor local conectado" : "Servidor conectado";
  if (identity && (!identity.writeEnabled || identity.isDraining)) {
    return { label: `${label} · Caja bloqueada`, color: "warning" };
  }
  const isPrimary = local || mode === "cloud_primary";
  return { label, color: isPrimary && identity?.writeEnabled ? "success" : "info" };
}

export function describeServerOperationalMode(
  mode: ServerOperationalMode | null | undefined,
  writeEnabled?: boolean,
): ServerModePresentation {
  switch (mode) {
    case "local":
      return {
        badgeLabel:
          writeEnabled === false
            ? "Servidor Local (Escritura Pausada)"
            : "Servidor Local Activo",
        shortLabel: "Local",
        severity: writeEnabled === false ? "warning" : "success",
        description:
          "Operación primaria en la red local del negocio. Confirmación directa en PostgreSQL local.",
        cashierWritesAllowed: writeEnabled !== false,
      };
    case "read_only_query":
      return {
        badgeLabel: "Consulta Remota (Solo Lectura)",
        shortLabel: "Consulta",
        severity: "info",
        description:
          "Servidor en la nube habilitado únicamente para consulta del dueño. Rechaza cobros y pedidos de caja.",
        cashierWritesAllowed: false,
      };
    case "contingency":
      return {
        badgeLabel: "Contingencia en Nube Activa",
        shortLabel: "Contingencia",
        severity: "warning",
        description:
          "Operación temporal autorizada en Heroku mientras el servidor local permanece aislado.",
        cashierWritesAllowed: writeEnabled !== false,
      };
    case "cloud_primary":
      return {
        badgeLabel: "Nube Activa (Solo Nube)",
        shortLabel: "Nube",
        severity: "success",
        description:
          "El negocio trabaja solo con la nube: aquí se vende y se configura todo.",
        cashierWritesAllowed: writeEnabled !== false,
      };
    case "recovery":
      return {
        badgeLabel: "Recuperación — Escritura Bloqueada",
        shortLabel: "Recuperación",
        severity: "error",
        description:
          "El servidor local volvió a encender y está en conciliación. Las terminales deben permanecer en el servidor autorizado hasta completar el corte.",
        cashierWritesAllowed: false,
      };
    case "fenced_isolated":
      return {
        badgeLabel: "Servidor Local Aislado",
        shortLabel: "Aislado",
        severity: "error",
        description:
          "Este servidor local está bloqueado para que solo venda la nube.",
        cashierWritesAllowed: false,
      };
    case "uncertain_blocked":
      return {
        badgeLabel: "Autoridad Pendiente de Confirmar",
        shortLabel: "Bloqueo Preventivo",
        severity: "warning",
        description:
          "El servidor local arrancó sin internet y no pudo comprobar si la nube está operando. Lo comprueba solo al volver la conexión, o un responsable puede confirmarlo.",
        cashierWritesAllowed: false,
      };
    default:
      return {
        badgeLabel: mode ? `Servidor (${mode})` : "Servidor Conectado",
        shortLabel: "Conectado",
        severity: "info",
        description: "Conectado al servicio de punto de venta.",
        cashierWritesAllowed: Boolean(writeEnabled),
      };
  }
}

export async function probeServerIdentity(
  targetBaseUrl?: string,
  timeoutMs = 4000,
): Promise<ServerIdentityInfo | null> {
  const baseUrl = normalizeApiBaseUrl(targetBaseUrl ?? getApiBaseUrl());
  if (!baseUrl) return null;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}/health/server-info`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    if (!body || typeof body !== "object" || typeof body.operationalMode !== "string") {
      return null;
    }
    return {
      status: typeof body.status === "string" ? body.status : "ok",
      service:
        typeof body.service === "string" ? body.service : "pizza-pos-api",
      nodeOriginId:
        typeof body.nodeOriginId === "string" ? body.nodeOriginId : "unknown",
      nodeRole: typeof body.nodeRole === "string" ? body.nodeRole : "primary",
      operationalMode: body.operationalMode,
      writeEnabled: body.writeEnabled === true,
      isDraining: body.isDraining === true,
      generation: typeof body.generation === "number" ? body.generation : 1,
      activeOriginId:
        typeof body.activeOriginId === "string" ? body.activeOriginId : null,
      allowedOperations:
        body.allowedOperations && typeof body.allowedOperations === "object"
          ? (body.allowedOperations as ServerAllowedOperations)
          : undefined,
      diskFenceActive: body.diskFenceActive === true,
      uncertainTableCount:
        typeof body.uncertainTableCount === "number"
          ? body.uncertainTableCount
          : 0,
      uncertainShiftCount:
        typeof body.uncertainShiftCount === "number"
          ? body.uncertainShiftCount
          : 0,
      pinLoginEnabled: body.pinLoginEnabled !== false,
      timestamp:
        typeof body.timestamp === "string"
          ? body.timestamp
          : new Date().toISOString(),
    };
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}
