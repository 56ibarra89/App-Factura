import { Box, Card, CardContent, Typography } from "@mui/material";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import type { LoadedSalesReport } from "../hooks/useSalesReport";
import { averageTicket, describeTrend } from "../model/reportFigures";
import type { MoneyFormatter } from "../model/reportFigures";

interface MetricProps {
  label: string;
  value: string;
  detail?: string;
}

const Metric = ({ label, value, detail }: MetricProps) => (
  <Box>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Typography variant="h5" fontWeight={700} sx={{ fontVariantNumeric: "tabular-nums" }}>
      {value}
    </Typography>
    <Typography variant="caption" color="text.secondary">{detail ?? "\u00a0"}</Typography>
  </Box>
);

const TREND_COLORS = { up: "success.main", down: "error.main", same: "text.secondary" } as const;

interface SalesSummaryCardProps {
  report: LoadedSalesReport;
  money: MoneyFormatter;
}

export function SalesSummaryCard({ report, money }: SalesSummaryCardProps) {
  const { data, previous, comparable, period } = report;
  const isEmpty = data.totalOrders === 0;
  const trend = comparable && !isEmpty
    ? describeTrend(data.totalSales, comparable.totalSales, period.comparisonLabel)
    : undefined;
  const comparison = period.comparisonLabel.charAt(0).toUpperCase() + period.comparisonLabel.slice(1);
  const hasComparison = !isEmpty && comparable && comparable.totalOrders > 0;

  return (
    <Card sx={{ borderRadius: 2 }}>
      <CardContent
        sx={{
          p: 3,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          columnGap: { xs: 4, lg: 8 },
          rowGap: 3,
        }}
      >
        <Box sx={{ flex: "1 1 280px" }}>
          <Typography variant="body1" color="text.secondary">Total facturado</Typography>
          <Typography
            variant="h3"
            fontWeight={800}
            sx={{ letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}
          >
            {money(data.totalSales)}
          </Typography>
          {isEmpty ? (
            <Typography variant="body1" color="text.secondary">
              {period.emptyMessage}
              {previous && previous.totalOrders > 0 &&
                ` ${period.previousLegend}: ${money(previous.totalSales)} en total.`}
            </Typography>
          ) : trend ? (
            <Typography
              variant="body1"
              fontWeight={600}
              sx={{ color: TREND_COLORS[trend.direction], display: "flex", alignItems: "center", gap: 0.75 }}
            >
              {trend.direction === "up" && <TrendingUpIcon fontSize="small" />}
              {trend.direction === "down" && <TrendingDownIcon fontSize="small" />}
              {trend.text}
            </Typography>
          ) : null}
        </Box>
        <Metric
          label="Facturas cobradas"
          value={String(data.totalOrders)}
          detail={hasComparison ? `${comparison}: ${comparable.totalOrders}` : undefined}
        />
        <Metric
          label="Ticket promedio"
          value={isEmpty ? "—" : money(averageTicket(data))}
          detail={hasComparison ? `${comparison}: ${money(averageTicket(comparable))}` : undefined}
        />
        <Metric
          label="Descuentos"
          value={isEmpty ? "—" : money(data.totalDiscounts)}
          detail={
            isEmpty
              ? undefined
              : data.discountedOrdersCount === 0
                ? "Sin descuentos aplicados"
                : `En ${data.discountedOrdersCount} ${data.discountedOrdersCount === 1 ? "orden" : "órdenes"}`
          }
        />
      </CardContent>
    </Card>
  );
}
