import { formatBusinessDateTime } from "../../../shared/format";
import type {
  OwnerCapacitySummary,
  OwnerFreshnessSummary,
} from "./ownerPortal.types";

export interface FreshnessPresentation {
  severity: "success" | "warning" | "info" | "error";
  modeBadgeLabel: string;
  statusBadgeLabel: string;
  lastUpdatedText: string;
  headline: string;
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

/** El servidor local siempre está al día: sólo hay algo que avisar fuera de él. */
export function shouldSurfaceFreshness(
  freshness: OwnerFreshnessSummary | null,
): freshness is OwnerFreshnessSummary {
  return Boolean(freshness && freshness.operationalMode !== "local");
}

export function shouldSurfaceCapacityWarning(
  capacity: OwnerCapacitySummary | null,
): boolean {
  return Boolean(capacity && capacity.alertLevel !== "OK");
}
