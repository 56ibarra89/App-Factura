import { useCallback, useEffect, useRef, useState } from "react";
import { voidWastePolicyGateway } from "../../settings";
import type { CancellationMetrics } from "../../settings";
import { salesReportsGateway } from "../api/salesReportsGateway";
import { resolveReportPeriod } from "../model/reportPeriod";
import type { DayComparison, ReportPeriod, ReportPeriodType, ReportRange } from "../model/reportPeriod";
import type { SalesReportData } from "../model/salesReport.types";

export interface LoadedSalesReport {
  period: ReportPeriod;
  data: SalesReportData;
  /** Período anterior completo. */
  previous?: SalesReportData;
  /** Lo comparable: el anterior hasta este momento, o completo si ya terminó. */
  comparable?: SalesReportData;
  /** Ausente si no se pudieron consultar. */
  cancellations?: CancellationMetrics;
  updatedAt: Date;
}

export const useSalesReport = (
  type: ReportPeriodType,
  customStart: string,
  customEnd: string,
  dayComparison: DayComparison,
) => {
  const [report, setReport] = useState<LoadedSalesReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const activeRequest = useRef<AbortController | null>(null);

  const refetch = useCallback(async () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setError(null);

    const resolved = resolveReportPeriod({ type, customStart, customEnd, dayComparison });
    if ("error" in resolved) {
      setReport(null);
      setIsLoading(false);
      setError(resolved.error);
      return;
    }

    const { period } = resolved;
    const controller = new AbortController();
    activeRequest.current = controller;
    setIsLoading(true);
    const load = ({ start, end }: ReportRange) =>
      salesReportsGateway.getSalesReport(start, end, controller.signal);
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
      const [data, previous, previousToDate, cancellations] = await Promise.all([
        load(period.range),
        optional(period.previous && load(period.previous)),
        optional(period.previousToDate && load(period.previousToDate)),
        optional(voidWastePolicyGateway.loadMetrics(period.range.start, period.range.end, controller.signal)),
      ]);
      if (activeRequest.current !== controller) return;
      setReport({
        period,
        data,
        previous,
        comparable: period.previousToDate ? previousToDate : previous,
        cancellations,
        updatedAt: new Date(),
      });
    } catch (err) {
      if (activeRequest.current !== controller) return;
      console.error("Error cargando reporte:", err);
      setError("No se pudo cargar el reporte.");
    } finally {
      if (activeRequest.current === controller) setIsLoading(false);
    }
  }, [type, customStart, customEnd, dayComparison]);

  useEffect(() => {
    setReport(null);
    void refetch();
    return () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [refetch]);

  return { report, isLoading, error, refetch };
};
