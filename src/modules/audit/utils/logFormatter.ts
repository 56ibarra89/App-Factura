import type { AuditChange, SystemLog } from "../model/audit.types";

export interface ParsedLogDetails {
  isJson: boolean;
  raw: string;
  summaryText?: string;
  orderInfo?: {
    invoiceNumber?: string;
    issuedNumber?: number;
    orderId?: string;
    finalTotal?: number;
    taxAmount?: number;
    payments?: Array<{ method: string; amount: number }>;
    promotionCode?: string;
    promotionSource?: string;
    resolutionNumber?: string;
  };
  keyValuePairs?: Array<{ key: string; label: string; value: string }>;
}

export interface ActionMetadata {
  label: string;
  color: "default" | "primary" | "secondary" | "error" | "info" | "success" | "warning";
  category: string;
  iconName: string;
}

export const ACTION_METADATA_MAP: Record<string, ActionMetadata> = {
  SHIFT_CLOSED_WITH_DISCREPANCY: {
    label: "Cierre con Discrepancia",
    color: "warning",
    category: "Facturación",
    iconName: "AccountBalance",
  },
  SHIFT_CLOSED: {
    label: "Cierre de Turno",
    color: "info",
    category: "Facturación",
    iconName: "PointOfSale",
  },
  SHIFT_OPENED: {
    label: "Apertura de Turno",
    color: "info",
    category: "Facturación",
    iconName: "PointOfSale",
  },
  APP_CRASH: {
    label: "Fallo de Sistema",
    color: "error",
    category: "Sistema",
    iconName: "BugReport",
  },
  LOGIN_LOCKOUT: {
    label: "Cuenta Bloqueada",
    color: "error",
    category: "Seguridad",
    iconName: "Lock",
  },
  PIN_LOCKOUT: {
    label: "PIN Bloqueado",
    color: "error",
    category: "Seguridad",
    iconName: "Lock",
  },
  ORDER_FINALIZED: {
    label: "Orden Facturada",
    color: "success",
    category: "Facturación",
    iconName: "ReceiptLong",
  },
  LOGIN_PASSWORD: {
    label: "Inicio de Sesión (Contraseña)",
    color: "info",
    category: "Seguridad",
    iconName: "Login",
  },
  LOGIN_PIN: {
    label: "Inicio de Sesión (PIN)",
    color: "info",
    category: "Seguridad",
    iconName: "LockOpen",
  },
  LOGOUT: {
    label: "Cierre de Sesión",
    color: "default",
    category: "Seguridad",
    iconName: "Logout",
  },
  CONFIG_CHANGE: {
    label: "Cambio de Configuración",
    color: "secondary",
    category: "Configuración",
    iconName: "Settings",
  },
  CREATE_RESERVATION: {
    label: "Reserva Creada",
    color: "primary",
    category: "Mesas",
    iconName: "EventSeat",
  },
  CANCEL_RESERVATION: {
    label: "Reserva Cancelada",
    color: "warning",
    category: "Mesas",
    iconName: "EventBusy",
  },
  PRODUCT_CREATE: {
    label: "Producto Creado",
    color: "primary",
    category: "Catálogo",
    iconName: "AddCircle",
  },
  PRODUCT_UPDATE: {
    label: "Producto Actualizado",
    color: "warning",
    category: "Catálogo",
    iconName: "Edit",
  },
  PRODUCT_DELETE: {
    label: "Producto Eliminado",
    color: "error",
    category: "Catálogo",
    iconName: "Delete",
  },
  CLEAR_HISTORY: {
    label: "Historial Limpiado",
    color: "error",
    category: "Sistema",
    iconName: "CleaningServices",
  },
  USER_CREATE: {
    label: "Usuario Creado",
    color: "primary",
    category: "Usuarios",
    iconName: "PersonAdd",
  },
  USER_UPDATE: {
    label: "Usuario Actualizado",
    color: "info",
    category: "Usuarios",
    iconName: "Person",
  },
  USER_UPDATE_STATUS: {
    label: "Estado de Usuario",
    color: "warning",
    category: "Usuarios",
    iconName: "ManageAccounts",
  },
  USER_DELETE: {
    label: "Usuario Eliminado",
    color: "error",
    category: "Usuarios",
    iconName: "PersonRemove",
  },
};

export function getActionMetadata(action: string): ActionMetadata {
  if (ACTION_METADATA_MAP[action]) {
    return ACTION_METADATA_MAP[action];
  }

  const formattedLabel = action
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");

  return {
    label: formattedLabel,
    color: "primary",
    category: "Actividad",
    iconName: "EventNote",
  };
}

const CATALOG_LABELS: Record<string, Record<string, string>> = {
  photo: { PUT: "Foto de Producto Cambiada", DELETE: "Foto de Producto Quitada" },
  extras: { POST: "Extra Creado", PATCH: "Extra Actualizado", DELETE: "Extra Eliminado" },
  categories: { POST: "Categoría Creada", PATCH: "Categoría Actualizada", DELETE: "Categoría Eliminada" },
  products: { POST: "Producto Creado", PATCH: "Producto Actualizado", DELETE: "Producto Eliminado" },
};

const CATALOG_STYLES: Record<string, Pick<ActionMetadata, "color" | "iconName">> = {
  POST: { color: "success", iconName: "AddCircle" },
  PUT: { color: "warning", iconName: "Edit" },
  PATCH: { color: "warning", iconName: "Edit" },
  DELETE: { color: "error", iconName: "Delete" },
};

/** Los registros automáticos del catálogo comparten acción: la ruta dice qué se tocó. */
export function getLogMetadata(log: SystemLog): ActionMetadata {
  const method = log.httpMethod ?? "";
  if (log.module === "products") {
    const segments = (log.route ?? "").split("/");
    const kind = ["photo", "extras", "categories"].find((name) => segments.includes(name)) ?? "products";
    const label = CATALOG_LABELS[kind][method];
    if (label) return { label, category: "Catálogo", ...CATALOG_STYLES[method] };
  }
  return getActionMetadata(log.action);
}

export function getLogChanges(log: SystemLog): AuditChange[] {
  const changes = (log.metadata as { changes?: unknown } | null | undefined)?.changes;
  if (!Array.isArray(changes)) return [];
  return changes.filter((change): change is AuditChange => typeof change?.field === "string");
}

export function parseLogDetails(details?: string): ParsedLogDetails {
  if (!details || details.trim() === "") {
    return { isJson: false, raw: "", summaryText: "Sin detalles adicionales." };
  }

  const trimmed = details.trim();
  if (!(trimmed.startsWith("{") && trimmed.endsWith("}"))) {
    return { isJson: false, raw: details, summaryText: details };
  }

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;

    if (parsed.invoiceNumber || parsed.orderId || parsed.finalTotal !== undefined) {
      const payments = Array.isArray(parsed.payments)
        ? parsed.payments.map((p: Record<string, unknown>) => ({
            method: String(p?.method || "PAGO"),
            amount: Number(p?.amount || 0),
          }))
        : [];

      const summaryText = `Factura #${String(parsed.invoiceNumber || "S/N")} para la orden ${String(parsed.orderId || "N/A")}`;

      return {
        isJson: true,
        raw: details,
        summaryText,
        orderInfo: {
          invoiceNumber: typeof parsed.invoiceNumber === "string" ? parsed.invoiceNumber : undefined,
          issuedNumber: typeof parsed.issuedNumber === "number" ? parsed.issuedNumber : undefined,
          orderId: typeof parsed.orderId === "string" ? parsed.orderId : undefined,
          finalTotal: typeof parsed.finalTotal === "number" ? parsed.finalTotal : undefined,
          taxAmount: typeof parsed.taxAmount === "number" ? parsed.taxAmount : undefined,
          payments,
          promotionCode: typeof parsed.promotionCode === "string" ? parsed.promotionCode : undefined,
          promotionSource: typeof parsed.promotionSource === "string" ? parsed.promotionSource : undefined,
          resolutionNumber: typeof parsed.resolutionNumber === "string" ? parsed.resolutionNumber : undefined,
        },
      };
    }

    // Genérico JSON: Convertir claves a un formato amigable
    const keyValuePairs = Object.entries(parsed)
      .filter(([, val]) => val !== undefined && val !== null && val !== "")
      .map(([key, value]) => {
        const label = key
          .replace(/([A-Z])/g, " $1")
          .replace(/^./, (str) => str.toUpperCase());
        const displayValue = typeof value === "object" ? JSON.stringify(value) : String(value);
        return { key, label, value: displayValue };
      });

    return {
      isJson: true,
      raw: details,
      summaryText: keyValuePairs.map((kv) => `${kv.label}: ${kv.value}`).join(" • "),
      keyValuePairs,
    };
  } catch {
    return { isJson: false, raw: details, summaryText: details };
  }
}
