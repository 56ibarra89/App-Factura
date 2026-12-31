import { useCallback, useEffect, useRef, useState } from "react";
import { voidWastePolicyGateway } from "../../settings";
import type { CancellationMetrics } from "../../settings";
import { ownerPortalGateway } from "../api/ownerPortalGateway";
import { salesReportsGateway } from "../api/salesReportsGateway";
import type { OwnerCapacitySummary, OwnerOverviewData } from "../model/ownerPortal.types";
import { resolveReportPeriod } from "../model/reportPeriod";
import type { DayComparison, ReportPeriod, ReportPeriodType, ReportRange } from "../model/reportPeriod";
import type { SalesReportData } from "../model/salesReport.types";

export interface ReportAccess {
  /** `reports.read`: incluye las anulaciones por motivo. */
  canReadReports: boolean;
  /** `owner.read`: incluye pedidos, facturas y estado de los datos. */
  canReadOrders: boolean;
}

export interface LoadedSalesReport {
  period: ReportPeriod;
  data: SalesReportData;
  /** Período anterior completo. */
  previous?: SalesReportData;
  /** Lo comparable: el anterior hasta este momento, o completo si ya terminó. */
  comparable?: SalesReportData;
  /** Sólo con `owner.read`. */
  overview?: Omit<OwnerOverviewData, "salesReport">;
  capacity?: OwnerCapacitySummary;
  /** Ausente si no se pudieron consultar. */
  cancellations?: CancellationMetrics;
  updatedAt: Date;
}

export const useSalesReport = (
  type: ReportPeriodType,
  customStart: string,
  customEnd: string,
  dayComparison: DayComparison,
  { canReadReports, canReadOrders }: ReportAccess,
) => {
  const [report, setReport] = useState<LoadedSalesReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Se conoce antes que sus datos: lo usa también la lista de pedidos. */
  const [period, setPeriod] = useState<ReportPeriod | null>(null);
  const activeRequest = useRef<AbortController | null>(null);

  const refetch = useCallback(async () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setError(null);

    const resolved = resolveReportPeriod({ type, customStart, customEnd, dayComparison });
    if ("error" in resolved) {
      setPeriod(null);
      setReport(null);
      setIsLoading(false);
      setError(resolved.error);
      return;
    }

    const { period } = resolved;
    setPeriod(period);
    const controller = new AbortController();
    activeRequest.current = controller;
    setIsLoading(true);
    const loadOverview = ({ start, end }: ReportRange) =>
      ownerPortalGateway.getOverview(start, end, controller.signal);
    // El rol de sólo consulta no puede leer /reports: sus ventas llegan por /owner.
    const loadSales = async (range: ReportRange) =>
      canReadReports
        ? salesReportsGateway.getSalesReport(range.start, range.end, controller.signal)
        : (await loadOverview(range)).salesReport;
    const loadCurrent = async (range: ReportRange) => {
      if (!canReadOrders) return { data: await loadSales(range) };
      const { salesReport, ...overview } = await loadOverview(range);
      return { data: salesReport, overview };
    };
    // La comparación y las anulaciones son complementos: si fallan, el reporte se muestra sin ellas.
    const optional = async <T>(request?: Promise<T>) => {
      try {
        return await request;
      } catch (err) {
        if (!controller.signal.aborted) console.error("Error cargando un complemento del reporte:", err);
        return undefined;
      }
    };

    try {
      const [current, previous, previousToDate, cancellations, capacity] = await Promise.all([
        loadCurrent(period.range),
        optional(period.previous && loadSales(period.previous)),
        optional(period.previousToDate && loadSales(period.previousToDate)),
        optional(
          canReadReports
            ? voidWastePolicyGateway.loadMetrics(period.range.start, period.range.end, controller.signal)
            : undefined,
        ),
        optional(canReadOrders ? ownerPortalGateway.getCapacity(controller.signal) : undefined),
      ]);
      if (activeRequest.current !== controller) return;
      setReport({
        period,
        ...current,
        previous,
        comparable: period.previousToDate ? previousToDate : previous,
        cancellations,
        capacity,
        updatedAt: new Date(),
      });
    } catch (err) {
      if (activeRequest.current !== controller) return;
      console.error("Error cargando reporte:", err);
      setError("No se pudo cargar el reporte.");
    } finally {
      if (activeRequest.current === controller) setIsLoading(false);
    }
  }, [type, customStart, customEnd, dayComparison, canReadReports, canReadOrders]);

  useEffect(() => {
    setReport(null);
    void refetch();
    return () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [refetch]);

  return { period, report, isLoading, error, refetch };
};
