import { getBusinessDateString } from "../../../shared/format";
import type { Correlativo } from "./fiscal.types";

const LOW_REMAINING_RATIO = 0.1;
const EXPIRATION_WARNING_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type RangeNumbers = Pick<Correlativo, "startNumber" | "endNumber" | "currentNumber">;

export interface RangeAlert {
  severity: "error" | "warning" | "info";
  message: string;
}

/** `currentNumber` es la próxima factura; un talonario agotado queda uno después del final. */
export const getRangeUsage = ({ startNumber, endNumber, currentNumber }: RangeNumbers) => ({
  total: endNumber - startNumber + 1,
  used: currentNumber - startNumber,
  remaining: Math.max(0, endNumber - currentNumber + 1),
});

const daysUntilExpiration = (expirationDate: Date, now: Date): number =>
  (Date.parse(getBusinessDateString(expirationDate)) -
    Date.parse(getBusinessDateString(now))) /
  DAY_MS;

const getUsableRangeAlerts = (range: Correlativo, now: Date): RangeAlert[] => {
  const name =
    range.status === "Reservado"
      ? `El talonario para emergencias ${range.resolutionNumber}`
      : `El talonario activo ${range.resolutionNumber}`;
  const { total, remaining } = getRangeUsage(range);
  const days = daysUntilExpiration(range.expirationDate, now);
  const alerts: RangeAlert[] = [];

  if (remaining === 0) {
    alerts.push({ severity: "error", message: `${name} ya no tiene facturas disponibles.` });
  } else if (remaining <= total * LOW_REMAINING_RATIO) {
    alerts.push({
      severity: "warning",
      message: `${name} tiene pocas facturas: quedan ${remaining} de ${total}.`,
    });
  }

  if (days < 0) {
    alerts.push({ severity: "error", message: `${name} ya venció y no se puede usar.` });
  } else if (days <= EXPIRATION_WARNING_DAYS) {
    const when = days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`;
    alerts.push({ severity: "warning", message: `${name} vence ${when}.` });
  }
  return alerts;
};

export const getRangeAlerts = (ranges: Correlativo[], now: Date = new Date()): RangeAlert[] => {
  const alerts: RangeAlert[] = [];
  if (!ranges.some(({ status }) => status === "Activo")) {
    alerts.push({
      severity: "error",
      message: "No hay un talonario activo. No se puede facturar hasta registrar uno autorizado.",
    });
  }
  for (const range of ranges) {
    if (range.status === "Activo" || range.status === "Reservado") {
      alerts.push(...getUsableRangeAlerts(range, now));
    }
  }
  if (!ranges.some(({ status }) => status === "Reservado")) {
    alerts.push({
      severity: "info",
      message:
        "No hay un talonario para emergencias. Si falla el servidor local, la nube no podrá facturar.",
    });
  }
  return alerts;
};
