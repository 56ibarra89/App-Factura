import {
  formatBusinessDateTime,
  getBusinessDateString,
  getBusinessMonthStartString,
  parseBusinessDayEnd,
  parseBusinessDayStart,
  shiftBusinessDateString,
} from "../../../shared/format";
import type {
  OwnerCapacitySummary,
  OwnerCurrencyTotal,
  OwnerDatePreset,
  OwnerFreshnessSummary,
} from "./ownerPortal.types";

export interface FreshnessPresentation {
  severity: "success" | "warning" | "info" | "error";
  modeBadgeLabel: string;
  statusBadgeLabel: string;
  lastUpdatedText: string;
  headline: string;
}

export function resolveOwnerDateRange(
  preset: OwnerDatePreset,
  customStart: string,
  customEnd: string,
  referenceDate: Date = new Date(),
): { startDate: Date | null; endDate: Date | null; dateError: string | null } {
  const todayYmd = getBusinessDateString(referenceDate);

  if (preset === "today") {
    return {
      startDate: parseBusinessDayStart(todayYmd),
      endDate: parseBusinessDayEnd(todayYmd),
      dateError: null,
    };
  }

  if (preset === "week") {
    const [y, m, d] = todayYmd.split("-").map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d));
    const dayOfWeek = utc.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const weekStartYmd = shiftBusinessDateString(todayYmd, diffToMonday);
    const weekEndYmd = shiftBusinessDateString(weekStartYmd, 6);
    return {
      startDate: parseBusinessDayStart(weekStartYmd),
      endDate: parseBusinessDayEnd(weekEndYmd),
      dateError: null,
    };
  }

  if (preset === "month") {
    const monthStartYmd = getBusinessMonthStartString(referenceDate);
    return {
      startDate: parseBusinessDayStart(monthStartYmd),
      endDate: parseBusinessDayEnd(todayYmd),
      dateError: null,
    };
  }

  if (preset === "twelve_months") {
    // 365 días comerciales dentro del límite de 366 días del backend
    const startYmd = shiftBusinessDateString(todayYmd, -365);
    return {
      startDate: parseBusinessDayStart(startYmd),
      endDate: parseBusinessDayEnd(todayYmd),
      dateError: null,
    };
  }

  const start = parseBusinessDayStart(customStart.trim());
  const end = parseBusinessDayEnd(customEnd.trim());
  if (!start || !end) {
    return {
      startDate: null,
      endDate: null,
      dateError: "Selecciona ambas fechas en formato válido (YYYY-MM-DD).",
    };
  }
  if (start > end) {
    return {
      startDate: null,
      endDate: null,
      dateError: "La fecha inicial no puede ser mayor que la fecha final.",
    };
  }
  const diffDays = (end.getTime() - start.getTime()) / 86_400_000;
  if (diffDays > 366) {
    return {
      startDate: null,
      endDate: null,
      dateError: "El rango máximo por consulta es de 12 meses (366 días).",
    };
  }
  return { startDate: start, endDate: end, dateError: null };
}

export function describeOwnerFreshness(
  freshness: OwnerFreshnessSummary | null,
): FreshnessPresentation {
  if (!freshness) {
    return {
      severity: "info",
      modeBadgeLabel: "Verificando servidor",
      statusBadgeLabel: "Cargando",
      lastUpdatedText: "Consultando estado...",
      headline: "Verificando última actualización confirmada.",
    };
  }

  const modeBadgeLabel =
    freshness.operationalMode === "local"
      ? "Servidor Local"
      : freshness.operationalMode === "cloud_primary"
        ? "Solo Nube"
        : freshness.operationalMode === "contingency"
        ? "Contingencia en Nube"
        : freshness.operationalMode === "recovery"
          ? "Recuperación (Escritura Bloqueada)"
          : freshness.operationalMode === "fenced_isolated"
            ? "Servidor Local Aislado"
            : freshness.operationalMode === "uncertain_blocked"
              ? "Autoridad Pendiente de Verificación"
              : "Consulta Remota (Solo Lectura)";

  const lastUpdatedText = freshness.lastConfirmedBatchAt
    ? `Última confirmación: ${formatBusinessDateTime(freshness.lastConfirmedBatchAt)}`
    : "Sin confirmación registrada";

  if (
    freshness.operationalMode === "local" ||
    freshness.operationalMode === "cloud_primary"
  ) {
    return {
      severity: "success",
      modeBadgeLabel,
      statusBadgeLabel: "En vivo",
      lastUpdatedText: `${freshness.operationalMode === "local" ? "Servidor local" : "Nube"} al día (${formatBusinessDateTime(freshness.serverTimestamp)})`,
      headline: freshness.notice,
    };
  }

  if (freshness.hasPendingGaps || freshness.hasActiveSyncError) {
    return {
      severity: "error",
      modeBadgeLabel,
      statusBadgeLabel: "Con pendientes",
      lastUpdatedText,
      headline: freshness.notice,
    };
  }

  if (freshness.freshnessStatus === "UP_TO_DATE") {
    return {
      severity: "success",
      modeBadgeLabel,
      statusBadgeLabel: freshness.meetsSixtySecondTarget
        ? "Al día (<= 60s)"
        : "Al día",
      lastUpdatedText,
      headline: freshness.notice,
    };
  }

  if (freshness.freshnessStatus === "DELAYED") {
    return {
      severity: "warning",
      modeBadgeLabel,
      statusBadgeLabel: "Posible atraso",
      lastUpdatedText,
      headline: freshness.notice,
    };
  }

  return {
    severity: "warning",
    modeBadgeLabel,
    statusBadgeLabel: "Frescura desconocida",
    lastUpdatedText,
    headline: freshness.notice,
  };
}

export function formatCurrencyBreakdownTitle(entry: OwnerCurrencyTotal): string {
  if (entry.currency === "USD") return "Cobros en Dólares (USD)";
  if (entry.currency === "NIO") return "Cobros en Córdobas (NIO)";
  return `Cobros en ${entry.currency}`;
}

export function formatCurrencyBreakdownPrimaryValue(
  entry: OwnerCurrencyTotal,
): string {
  if (entry.currency === "USD" && entry.originalAmount !== null) {
    return `US$${entry.originalAmount.toFixed(2)}`;
  }
  return `C$${entry.baseAmountNio.toFixed(2)}`;
}

export function formatCurrencyBreakdownSubtitle(
  entry: OwnerCurrencyTotal,
): string {
  const txText = `${entry.transactionCount} pago${entry.transactionCount === 1 ? "" : "s"}`;
  if (entry.currency === "USD") {
    return `${txText} · Equiv. C$${entry.baseAmountNio.toFixed(2)}`;
  }
  return txText;
}

export function shouldSurfaceCapacityWarning(
  capacity: OwnerCapacitySummary | null,
): boolean {
  return Boolean(capacity && capacity.alertLevel !== "OK");
}
