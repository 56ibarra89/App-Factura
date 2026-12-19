import { authorizedFetch } from "../../../shared/api";
import type { Invoice } from "../model/invoice.types";
import {
  ordersGateway,
  type OrderHistoryPage,
  type OrderHistoryQuery,
} from "../../orders";

export interface InvoiceGateway {
  listHistory(
    query: OrderHistoryQuery,
  ): Promise<Omit<OrderHistoryPage, "items"> & { items: Invoice[] }>;
  downloadPdf(orderId: string, fallbackInvoiceNumber?: string): Promise<void>;
}

export const invoiceGateway: InvoiceGateway = {
  listHistory: (query) => ordersGateway.listHistory(query),
  async downloadPdf(orderId, fallbackInvoiceNumber) {
    const response = await authorizedFetch(
      `/orders/${encodeURIComponent(orderId)}/invoice.pdf`,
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
    const disposition = response.headers.get("Content-Disposition") ?? "";
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename = match?.[1]?.trim() || `factura-${safeCode}.pdf`;
    if (typeof window !== "undefined" && typeof document !== "undefined") {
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
  },
};
