import { useEffect, useState } from "react";
import { invoiceUsageGateway } from "../api/invoiceUsageGateway";
import type { InvoiceUsageReport } from "../model/invoiceUsage";

export const useInvoiceUsage = (month: string) => {
  const [report, setReport] = useState<InvoiceUsageReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReport(null);
    setError(null);
    if (!month) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    invoiceUsageGateway
      .getReport(month, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setReport(data);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error("Error al cargar el reporte mensual:", err);
        setError("No se pudo cargar el reporte. Revisa la conexión y vuelve a elegir el mes.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [month]);

  return { report, loading, error };
};
