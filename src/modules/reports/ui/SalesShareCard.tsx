import type { ReactNode } from "react";
import { Box, Card, CardContent, LinearProgress, Typography } from "@mui/material";

export interface SalesShare {
  key: string;
  label: string;
  detail: string;
  amount: string;
  percentage: number;
}

interface SalesShareCardProps {
  title: string;
  shares: SalesShare[];
  /** Resumen sobre las filas; sólo se muestra si hay alguna. */
  summary?: ReactNode;
  emptyMessage?: string;
  /** Reparte las filas en columnas cuando la tarjeta ocupa todo el ancho. */
  wide?: boolean;
}

/** Reparto de las ventas: cada fila con su monto y su parte del total. */
export function SalesShareCard({
  title,
  shares,
  summary,
  emptyMessage = "Aparecerá con la primera venta.",
  wide = false,
}: SalesShareCardProps) {
  return (
    <Card sx={{ borderRadius: 2, height: "100%" }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" fontWeight={700} sx={{ mb: summary && shares.length > 0 ? 1 : 2 }}>{title}</Typography>
        {shares.length === 0 ? (
          <Typography variant="body2" color="text.secondary">{emptyMessage}</Typography>
        ) : (
          <>
            {summary}
            <Box
              display="grid"
              columnGap={6}
              rowGap={2}
              gridTemplateColumns={wide ? "repeat(auto-fill, minmax(280px, 1fr))" : "minmax(0, 1fr)"}
            >
              {shares.map(({ key, label, detail, amount, percentage }) => (
                <Box key={key}>
                  <Box display="flex" justifyContent="space-between" gap={2}>
                    <Typography variant="body1" fontWeight={600}>{label}</Typography>
                    <Typography variant="body1" fontWeight={600} sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      {amount}
                    </Typography>
                  </Box>
                  <Box display="flex" justifyContent="space-between" gap={2}>
                    <Typography variant="body2" color="text.secondary">{detail}</Typography>
                    <Typography variant="body2" color="text.secondary">{percentage.toFixed(0)}%</Typography>
                  </Box>
                  <LinearProgress
                    aria-label={label}
                    variant="determinate"
                    value={Math.min(100, Math.max(0, percentage))}
                    sx={{ mt: 0.75, height: 6, borderRadius: 3, bgcolor: "action.hover" }}
                  />
                </Box>
              ))}
            </Box>
          </>
        )}
      </CardContent>
    </Card>
  );
}
