import { Box, Card, CardContent, LinearProgress, Stack, Typography } from "@mui/material";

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
}

/** Reparto de las ventas: cada fila con su monto y su parte del total. */
export function SalesShareCard({ title, shares }: SalesShareCardProps) {
  return (
    <Card sx={{ borderRadius: 2, height: "100%" }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" fontWeight={700} sx={{ mb: 2 }}>{title}</Typography>
        {shares.length === 0 ? (
          <Typography variant="body2" color="text.secondary">Aparecerá con la primera venta.</Typography>
        ) : (
          <Stack spacing={2}>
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
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
