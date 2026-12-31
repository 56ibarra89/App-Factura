import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { buildChartPoints, findPeak, isHourlyTimeline, isMonthlyTimeline } from "../model/reportFigures";
import type { MoneyFormatter, SalesChartPoint } from "../model/reportFigures";
import type { SalesByTime } from "../model/salesReport.types";

interface SalesChartProps {
  current: SalesByTime[];
  previous?: SalesByTime[];
  currentLegend?: string;
  previousLegend?: string;
  money: MoneyFormatter;
  masked: boolean;
}

const LegendItem = ({ color, label }: { color: string; label: string }) => (
  <Stack direction="row" spacing={0.75} alignItems="center">
    <Box sx={{ width: 12, height: 12, borderRadius: 0.5, bgcolor: color }} />
    <Typography variant="body2" color="text.secondary">{label}</Typography>
  </Stack>
);

const ordersText = (count: number) => `${count} ${count === 1 ? "factura" : "facturas"}`;

export function SalesChart({
  current,
  previous,
  currentLegend = "Ventas",
  previousLegend = "Período anterior",
  money,
  masked,
}: SalesChartProps) {
  const { palette } = useTheme();
  const points = buildChartPoints(current, previous);
  const hourly = isHourlyTimeline(current);
  const peak = findPeak(points);
  const hasPrevious = points.some((point) => (point.previousOrdersCount ?? 0) > 0);
  const previousColor = palette.grey[500];
  const [title, peakName] = hourly
    ? ["Ventas por hora", "Hora más fuerte"]
    : isMonthlyTimeline(current)
      ? ["Ventas por mes", "Mes más fuerte"]
      : ["Ventas por día", "Día más fuerte"];
  const summary = peak
    ? `${peakName}: ${peak.label}, con ${money(peak.sales)}`
    : hasPrevious
      ? `${previousLegend}, como referencia`
      : "";

  return (
    <Card sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 3 }}>
        <Box display="flex" flexWrap="wrap" justifyContent="space-between" gap={1}>
          <Typography variant="h6" fontWeight={700}>{title}</Typography>
          {hasPrevious && (
            <Stack direction="row" spacing={2}>
              {peak && <LegendItem color="primary.main" label={currentLegend} />}
              <LegendItem color={previousColor} label={previousLegend} />
            </Stack>
          )}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2, minHeight: 20 }}>
          {summary}
        </Typography>

        {points.length === 0 ? (
          <Typography color="text.secondary" textAlign="center" sx={{ py: 6 }}>
            La gráfica aparecerá con la primera venta.
          </Typography>
        ) : (
          <Box role="img" aria-label={`${title}. ${summary}`} width="100%" height={{ xs: 260, md: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke={palette.divider} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: palette.text.secondary }}
                  minTickGap={12}
                />
                <YAxis
                  width={masked ? 24 : 88}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: palette.text.secondary }}
                  tickFormatter={(value: number) => (masked ? "" : `C$${value.toLocaleString("en-US")}`)}
                />
                <Tooltip
                  cursor={{ fill: palette.action.hover }}
                  content={({ active, payload }) => {
                    const point = active ? (payload?.[0]?.payload as SalesChartPoint | undefined) : undefined;
                    if (!point) return null;
                    const showDates = point.previousLabel !== point.label;
                    return (
                      <Card sx={{ borderRadius: 2, p: 1.5 }}>
                        {!showDates && <Typography variant="subtitle2" fontWeight={700}>{point.label}</Typography>}
                        {peak && (
                          <Typography variant="body2">
                            {showDates ? point.label : currentLegend}: <b>{money(point.sales)}</b> · {ordersText(point.ordersCount)}
                          </Typography>
                        )}
                        {hasPrevious && point.previousSales !== undefined && (
                          <Typography variant="body2" color="text.secondary">
                            {showDates ? point.previousLabel : previousLegend}: {money(point.previousSales)} · {ordersText(point.previousOrdersCount ?? 0)}
                          </Typography>
                        )}
                      </Card>
                    );
                  }}
                />
                {peak && (
                  <Bar dataKey="sales" fill={palette.primary.main} radius={[4, 4, 0, 0]} barSize={24} isAnimationActive={false} />
                )}
                {hasPrevious && (
                  <Bar dataKey="previousSales" fill={previousColor} radius={[4, 4, 0, 0]} barSize={24} isAnimationActive={false} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
