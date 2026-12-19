import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import { getBusinessDateString } from "../../../shared/format";
import type { OrderStatus } from "../../orders";
import {
  ownerPortalGateway,
  type OwnerPortalGateway,
} from "../api/ownerPortalGateway";
import { resolveOwnerDateRange } from "../model/ownerFreshnessDomain";
import type {
  OwnerCapacitySummary,
  OwnerDatePreset,
  OwnerOrderRecord,
  OwnerOverviewData,
  OwnerPortalTab,
} from "../model/ownerPortal.types";

export function useOwnerPortal(
  gateway: OwnerPortalGateway = ownerPortalGateway,
) {
  const [datePreset, setDatePreset] = useState<OwnerDatePreset>("today");
  const [customStart, setCustomStart] = useState<string>(() =>
    getBusinessDateString(),
  );
  const [customEnd, setCustomEnd] = useState<string>(() =>
    getBusinessDateString(),
  );
  const [activeTab, setActiveTabState] = useState<OwnerPortalTab>("summary");
  const [privacyMode, setPrivacyMode] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedPaymentMethod, setSelectedPaymentMethodState] =
    useState("ALL");
  const [selectedStatus, setSelectedStatusState] = useState<"ALL" | OrderStatus>(
    "ALL",
  );
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [overview, setOverview] = useState<OwnerOverviewData | null>(null);
  const [capacity, setCapacity] = useState<OwnerCapacitySummary | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [orders, setOrders] = useState<OwnerOrderRecord[]>([]);
  const [totalOrdersRows, setTotalOrdersRows] = useState(0);
  const [paymentMethodOptions, setPaymentMethodOptions] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<OwnerOrderRecord | null>(
    null,
  );
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(
    null,
  );
  const [pdfFeedbackError, setPdfFeedbackError] = useState<string | null>(null);

  const { startDate, endDate, dateError } = useMemo(
    () => resolveOwnerDateRange(datePreset, customStart, customEnd),
    [customEnd, customStart, datePreset],
  );

  // Carga de resumen comercial, frescura y capacidad (sin sondeos periódicos para cuidar horas Eco)
  useEffect(() => {
    if (!startDate || !endDate) {
      setOverview(null);
      return;
    }

    const controller = new AbortController();
    setOverviewLoading(true);
    setOverviewError(null);

    void Promise.all([
      gateway.getOverview(startDate, endDate, controller.signal),
      gateway.getCapacity(controller.signal).catch(() => null),
    ])
      .then(([overviewRes, capacityRes]) => {
        if (controller.signal.aborted) return;
        setOverview(overviewRes);
        if (capacityRes) {
          setCapacity(capacityRes);
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          cause instanceof Error
            ? cause.message
            : "No se pudo cargar el resumen de consulta.";
        setOverviewError(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setOverviewLoading(false);
        }
      });

    return () => controller.abort();
  }, [endDate, gateway, refreshNonce, startDate]);

  // Carga paginada de pedidos o facturas según la pestaña activa
  useEffect(() => {
    if (!startDate || !endDate || activeTab === "summary") {
      return;
    }

    const controller = new AbortController();
    setOrdersLoading(true);
    setOrdersError(null);

    const view = activeTab === "invoices" ? "invoices" : "all";
    const statuses =
      selectedStatus === "ALL" ? undefined : [selectedStatus];

    void gateway
      .listOrders(
        {
          startDate,
          endDate,
          page: page + 1,
          pageSize: rowsPerPage,
          search: appliedSearch || undefined,
          paymentMethodId: selectedPaymentMethod,
          view,
          statuses,
        },
        controller.signal,
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setOrders(res.items);
        setTotalOrdersRows(res.total);
        setPaymentMethodOptions(res.paymentMethodOptions);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          cause instanceof Error
            ? cause.message
            : "No se pudo consultar el historial.";
        setOrdersError(message);
        setOrders([]);
        setTotalOrdersRows(0);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setOrdersLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    activeTab,
    appliedSearch,
    endDate,
    gateway,
    page,
    refreshNonce,
    rowsPerPage,
    selectedPaymentMethod,
    selectedStatus,
    startDate,
  ]);

  const setActiveTab = useCallback((nextTab: OwnerPortalTab) => {
    setActiveTabState(nextTab);
    setPage(0);
  }, []);

  const handleApplySearch = useCallback(() => {
    setPage(0);
    setAppliedSearch(searchInput.trim());
  }, [searchInput]);

  const setSelectedPaymentMethod = useCallback((value: string) => {
    setSelectedPaymentMethodState(value);
    setPage(0);
  }, []);

  const setSelectedStatus = useCallback((value: "ALL" | OrderStatus) => {
    setSelectedStatusState(value);
    setPage(0);
  }, []);

  const changePage = useCallback((_event: unknown, nextPage: number) => {
    setPage(nextPage);
  }, []);

  const changeRowsPerPage = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setRowsPerPage(Number.parseInt(event.target.value, 10));
      setPage(0);
    },
    [],
  );

  const handleManualRefresh = useCallback(() => {
    setRefreshNonce((current) => current + 1);
  }, []);

  const handleDownloadPdf = useCallback(
    async (order: OwnerOrderRecord) => {
      setDownloadingOrderId(order.id);
      setPdfFeedbackError(null);
      try {
        await gateway.downloadInvoicePdf(order.id, order.invoiceNumber);
      } catch (cause: unknown) {
        const message =
          cause instanceof Error
            ? cause.message
            : "No se pudo descargar el PDF de la factura.";
        setPdfFeedbackError(message);
      } finally {
        setDownloadingOrderId(null);
      }
    },
    [gateway],
  );

  return {
    datePreset,
    setDatePreset,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    startDate,
    endDate,
    dateError,
    activeTab,
    setActiveTab,
    privacyMode,
    setPrivacyMode,
    overview,
    capacity,
    overviewLoading,
    overviewError,
    orders,
    totalOrdersRows,
    paymentMethodOptions,
    ordersLoading,
    ordersError,
    searchInput,
    setSearchInput,
    handleApplySearch,
    selectedPaymentMethod,
    setSelectedPaymentMethod,
    selectedStatus,
    setSelectedStatus,
    page,
    rowsPerPage,
    changePage,
    changeRowsPerPage,
    selectedOrder,
    setSelectedOrder,
    downloadingOrderId,
    pdfFeedbackError,
    setPdfFeedbackError,
    handleDownloadPdf,
    handleManualRefresh,
  };
}
