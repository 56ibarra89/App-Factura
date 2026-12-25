import { apiClient } from "../../../shared/api";
import type { InvoiceUsageReport } from "../model/invoiceUsage";

export const invoiceUsageGateway = {
  getReport(month: string, signal?: AbortSignal): Promise<InvoiceUsageReport> {
    // El servidor dispone de 60 segundos para reunir el mes.
    return apiClient(`/reports/invoice-usage?month=${encodeURIComponent(month)}`, {
      signal,
      timeoutMs: 75_000,
    });
  },
};
