import { apiClient, authorizedFetch } from "../../../shared/api";
import { BUSINESS_TIMEZONE_OFFSET_MINUTES } from "../../../shared/format";
import { mapBackendOrderToFrontend } from "../../orders";
import type {
  OwnerCapacitySummary,
  OwnerOrderRecord,
  OwnerOrdersPage,
  OwnerOrdersQuery,
  OwnerOverviewData,
} from "../model/ownerPortal.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function validateOwnerOverviewResponse(raw: unknown): OwnerOverviewData {
  if (
    !isRecord(raw) ||
    !isRecord(raw.salesReport) ||
    !Array.isArray(raw.currencyTotals) ||
    !isRecord(raw.orderStatusCounts) ||
    !isRecord(raw.freshness)
  ) {
    throw new Error("Respuesta inválida en resumen de consulta del dueño.");
  }
  return raw as unknown as OwnerOverviewData;
}

export function validateOwnerOrdersResponse(raw: unknown): OwnerOrdersPage {
  if (!isRecord(raw) || !Array.isArray(raw.items)) {
    throw new Error("Respuesta inválida en listado de pedidos del dueño.");
  }
  return {
    items: raw.items.map((item) =>
      mapBackendOrderToFrontend(item as Parameters<typeof mapBackendOrderToFrontend>[0]),
    ),
    total: Number(raw.total ?? 0),
    page: Number(raw.page ?? 1),
    pageSize: Number(raw.pageSize ?? 25),
    totalPages: Number(raw.totalPages ?? 0),
    paymentMethodOptions: Array.isArray(raw.paymentMethodOptions)
      ? (raw.paymentMethodOptions as Array<{ id: string; name: string }>)
      : [],
  };
}

export function validateOwnerCapacityResponse(
  raw: unknown,
): OwnerCapacitySummary {
  if (
    !isRecord(raw) ||
    typeof raw.usedMb !== "number" ||
    typeof raw.planMaxMb !== "number"
  ) {
    throw new Error("Respuesta inválida en capacidad de PostgreSQL.");
  }
  return raw as unknown as OwnerCapacitySummary;
}

function extractFilenameFromContentDisposition(
  headerValue: string | null,
  fallbackFilename: string,
): string {
  if (!headerValue) return fallbackFilename;
  const match = /filename="?([^";]+)"?/i.exec(headerValue);
  const candidate = match?.[1]?.trim();
  return candidate ? candidate.replace(/[^a-zA-Z0-9._-]+/g, "-") : fallbackFilename;
}

export function triggerBrowserBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = window.URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1500);
  }
}

export interface OwnerPortalGateway {
  getOverview(
    startDate: Date,
    endDate: Date,
    signal?: AbortSignal,
  ): Promise<OwnerOverviewData>;
  listOrders(
    query: OwnerOrdersQuery,
    signal?: AbortSignal,
  ): Promise<OwnerOrdersPage>;
  getOrderDetail(orderId: string): Promise<OwnerOrderRecord>;
  getCapacity(signal?: AbortSignal): Promise<OwnerCapacitySummary>;
  downloadInvoicePdf(
    orderId: string,
    fallbackInvoiceNumber?: string,
  ): Promise<{ filename: string; byteLength: number }>;
}

export const ownerPortalGateway: OwnerPortalGateway = {
  getOverview(startDate, endDate, signal) {
    const params = new URLSearchParams({
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      timezoneOffsetMinutes: String(BUSINESS_TIMEZONE_OFFSET_MINUTES),
    });
    return apiClient(`/owner/overview?${params.toString()}`, {
      signal,
      timeoutMs: 75_000,
      trackUserActivity: true,
      validateResponse: validateOwnerOverviewResponse,
    });
  },

  listOrders(query, signal) {
    const params = new URLSearchParams({
      startDate: query.startDate.toISOString(),
      endDate: query.endDate.toISOString(),
      page: String(query.page),
      pageSize: String(query.pageSize),
      view: query.view,
    });
    if (query.search?.trim()) {
      params.set("search", query.search.trim());
    }
    if (query.paymentMethodId && query.paymentMethodId !== "ALL") {
      params.set("paymentMethodId", query.paymentMethodId);
    }
    if (query.statuses?.length) {
      params.set("statuses", query.statuses.join(","));
    }
    return apiClient(`/owner/orders?${params.toString()}`, {
      signal,
      timeoutMs: 45_000,
      trackUserActivity: true,
      validateResponse: validateOwnerOrdersResponse,
    });
  },

  async getOrderDetail(orderId) {
    const raw = await apiClient(
      `/owner/orders/${encodeURIComponent(orderId)}`,
      {
        trackUserActivity: true,
      },
    );
    return mapBackendOrderToFrontend(raw);
  },

  getCapacity(signal) {
    return apiClient("/owner/capacity", {
      signal,
      trackUserActivity: false,
      validateResponse: validateOwnerCapacityResponse,
    });
  },

  async downloadInvoicePdf(orderId, fallbackInvoiceNumber) {
    const response = await authorizedFetch(
      `/owner/orders/${encodeURIComponent(orderId)}/invoice.pdf`,
      {
        method: "GET",
        timeoutMs: 45_000,
        trackUserActivity: true,
      },
    );
    const blob = await response.blob();
    const safeCode = (fallbackInvoiceNumber || orderId.slice(0, 8)).replace(
      /[^a-zA-Z0-9_-]+/g,
      "-",
    );
    const filename = extractFilenameFromContentDisposition(
      response.headers.get("Content-Disposition"),
      `factura-${safeCode}.pdf`,
    );
    if (typeof window !== "undefined" && typeof document !== "undefined") {
      triggerBrowserBlobDownload(blob, filename);
    }
    return { filename, byteLength: blob.size };
  },
};
