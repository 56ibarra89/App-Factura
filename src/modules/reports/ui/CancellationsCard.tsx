import { Typography } from "@mui/material";
import type { CancellationMetrics } from "../../settings";
import { shareByReason } from "../model/cancellations";
import type { MoneyFormatter } from "../model/reportFigures";
import { SalesShareCard } from "./SalesShareCard";

interface CancellationsCardProps {
  /** Ausente cuando no se pudieron consultar. */
  metrics?: CancellationMetrics;
  money: MoneyFormatter;
}

const countText = (count: number) => `${count} ${count === 1 ? "anulación" : "anulaciones"}`;

export function CancellationsCard({ metrics, money }: CancellationsCardProps) {
  const shares = metrics
    ? shareByReason(metrics).map(({ count, amount, ...share }) => ({
        ...share,
        detail: countText(count),
        amount: money(amount),
      }))
    : [];
  return (
    <SalesShareCard
      title="Anulaciones"
      wide
      shares={shares}
      emptyMessage={
        metrics
          ? "No hubo anulaciones en este período."
          : "No se pudieron consultar las anulaciones. Toca Actualizar para intentar de nuevo."
      }
      summary={
        metrics && (
          <>
            <Typography variant="h5" fontWeight={700} sx={{ fontVariantNumeric: "tabular-nums" }}>
              {countText(metrics.totalCancelledOrders)} por {money(metrics.totalAffectedAmount)}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Facturas anuladas y pedidos cancelados antes de cobrar. No se suman al total facturado.
            </Typography>
          </>
        )
      }
    />
  );
}
