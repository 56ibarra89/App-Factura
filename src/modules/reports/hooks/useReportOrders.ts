import { useCallback, useEffect, useState } from "react";
import type { OrderStatus } from "../../orders";
import { ownerPortalGateway } from "../api/ownerPortalGateway";
import type { OwnerOrderRecord, OwnerOrdersPage } from "../model/ownerPortal.types";
import type { ReportRange } from "../model/reportPeriod";

export type OrderStatusFilter = "ALL" | OrderStatus;

/** Pedidos y facturas del período, por páginas. Vuelve a consultar cuando cambia `range`. */
export const useReportOrders = (range: ReportRange) => {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OrderStatusFilter>("ALL");
  const [paymentMethodId, setPaymentMethodId] = useState("ALL");
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [selection, setSelection] = useState({ filters: "", page: 0 });
  const [result, setResult] = useState<OwnerOrdersPage | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // La página sólo vale para los filtros con que se eligió: al cambiarlos se vuelve a la primera.
  const filters = JSON.stringify([range.start, range.end, search, status, paymentMethodId, rowsPerPage]);
  const page = selection.filters === filters ? selection.page : 0;

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    ownerPortalGateway
      .listOrders(
        {
          startDate: range.start,
          endDate: range.end,
          page: page + 1,
          pageSize: rowsPerPage,
          search,
          paymentMethodId,
          view: "all",
          statuses: status === "ALL" ? undefined : [status],
        },
        controller.signal,
      )
      .then((next) => {
        if (!controller.signal.aborted) setResult(next);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        console.error("Error consultando pedidos del reporte:", cause);
        setResult(null);
        setError("No se pudieron consultar los pedidos. Toca Actualizar para intentar de nuevo.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [range, page, rowsPerPage, search, paymentMethodId, status]);

  const downloadPdf = useCallback(async (order: OwnerOrderRecord) => {
    setDownloadingOrderId(order.id);
    setDownloadError(null);
    try {
      await ownerPortalGateway.downloadInvoicePdf(order.id, order.invoiceNumber);
    } catch (cause) {
      console.error("Error descargando el PDF:", cause);
      setDownloadError("No se pudo descargar el PDF.");
    } finally {
      setDownloadingOrderId(null);
    }
  }, []);

  return {
    orders: result?.items ?? [],
    totalRows: result?.total ?? 0,
    paymentMethodOptions: result?.paymentMethodOptions ?? [],
    isLoading,
    error,
    searchInput,
    setSearchInput,
    applySearch: () => setSearch(searchInput.trim()),
    status,
    setStatus,
    paymentMethodId,
    setPaymentMethodId,
    page,
    setPage: (nextPage: number) => setSelection({ filters, page: nextPage }),
    rowsPerPage,
    setRowsPerPage,
    downloadPdf,
    downloadingOrderId,
    downloadError,
    clearDownloadError: () => setDownloadError(null),
  };
};
