import type { CancellationMetrics } from "../../settings";

export interface CancellationReasonShare {
  key: string;
  label: string;
  count: number;
  amount: number;
  percentage: number;
}

/** Motivos de anulación con su parte del monto anulado. */
export function shareByReason({ byReason, totalAffectedAmount }: CancellationMetrics): CancellationReasonShare[] {
  return byReason.map(({ reasonId = "legacy", label, count, amount }) => ({
    key: reasonId,
    label: reasonId === "legacy" || !label ? "Sin motivo registrado" : label,
    count,
    amount,
    percentage: totalAffectedAmount > 0 ? (amount / totalAffectedAmount) * 100 : 0,
  }));
}
