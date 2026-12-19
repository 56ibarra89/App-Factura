import { Box, Chip, Grid, Paper, Stack, Typography } from "@mui/material";
import AttachMoneyIcon from "@mui/icons-material/AttachMoney";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import CurrencyExchangeIcon from "@mui/icons-material/CurrencyExchange";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import PointOfSaleIcon from "@mui/icons-material/PointOfSale";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import { StatCard } from "../../reports";
import {
  formatCurrencyBreakdownPrimaryValue,
  formatCurrencyBreakdownSubtitle,
  formatCurrencyBreakdownTitle,
} from "../model/ownerFreshnessDomain";
import type {
  OwnerCurrencyTotal,
  OwnerOrderStatusCounts,
} from "../model/ownerPortal.types";

interface OwnerCurrencySummaryCardsProps {
  totalSales: number;
  totalOrders: number;
  totalDiscounts: number;
  discountedOrdersCount: number;
  currencyTotals: OwnerCurrencyTotal[];
  statusCounts: OwnerOrderStatusCounts;
  masked?: boolean;
  onSelectStatusFilter?: (
    status: "pending" | "preparing" | "ready" | "delivered" | "paid" | "cancelled",
  ) => void;
}

export function OwnerCurrencySummaryCards({
  totalSales,
  totalOrders,
  totalDiscounts,
  discountedOrdersCount,
  currencyTotals,
  statusCounts,
  masked = false,
  onSelectStatusFilter,
}: OwnerCurrencySummaryCardsProps) {
  const averageTicket = totalOrders > 0 ? totalSales / totalOrders : 0;

  return (
    <Stack spacing={2.5}>
      <Grid container spacing={2.5} alignItems="stretch">
        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} display="flex">
          <StatCard
            title="Total Facturado"
            value={`C$${totalSales.toFixed(2)}`}
            icon={<PointOfSaleIcon fontSize="large" />}
            subtitle={`${totalOrders} venta${totalOrders === 1 ? "" : "s"} cobrada${totalOrders === 1 ? "" : "s"}`}
            color="error.main"
            iconColor="error.main"
            masked={masked}
          />
        </Grid>

        {currencyTotals.map((entry) => (
          <Grid
            key={entry.currency}
            size={{ xs: 12, sm: 6, md: 4, lg: 3 }}
            display="flex"
          >
            <StatCard
              title={formatCurrencyBreakdownTitle(entry)}
              value={formatCurrencyBreakdownPrimaryValue(entry)}
              icon={
                entry.currency === "USD" ? (
                  <CurrencyExchangeIcon fontSize="large" />
                ) : (
                  <AttachMoneyIcon fontSize="large" />
                )
              }
              subtitle={formatCurrencyBreakdownSubtitle(entry)}
              color={entry.currency === "USD" ? "info.main" : "success.main"}
              iconColor={entry.currency === "USD" ? "info.main" : "success.main"}
              masked={masked}
            />
          </Grid>
        ))}

        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} display="flex">
          <StatCard
            title="Ticket Promedio"
            value={`C$${averageTicket.toFixed(2)}`}
            icon={<ReceiptLongIcon fontSize="large" />}
            subtitle="Promedio por venta cobrada"
            color="primary.main"
            iconColor="primary.main"
            masked={masked}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} display="flex">
          <StatCard
            title="Descuentos Aplicados"
            value={`C$${totalDiscounts.toFixed(2)}`}
            icon={<LocalOfferIcon fontSize="large" />}
            subtitle={
              discountedOrdersCount === 0
                ? "Sin descuentos en el período"
                : `${discountedOrdersCount} venta${discountedOrdersCount === 1 ? "" : "s"} con descuento`
            }
            color="warning.main"
            iconColor="warning.main"
            masked={masked}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} display="flex">
          <StatCard
            title="Pedidos / Facturas Anuladas"
            value={statusCounts.cancelled}
            icon={<CancelOutlinedIcon fontSize="large" />}
            subtitle="Toca un estado abajo para ver el listado"
            color="text.primary"
            iconColor="error.main"
          />
        </Grid>
      </Grid>

      <Paper
        variant="outlined"
        sx={{
          p: 2,
          borderRadius: 2,
          bgcolor: "background.paper",
        }}
      >
        <Box
          display="flex"
          alignItems="center"
          justifyContent="space-between"
          flexWrap="wrap"
          gap={1.5}
        >
          <Typography variant="subtitle2" fontWeight={700}>
            Estado de pedidos en el período ({statusCounts.total})
          </Typography>
          <Box display="flex" flexWrap="wrap" gap={1}>
            <Chip
              label={`Pendientes: ${statusCounts.pending}`}
              color="warning"
              variant="outlined"
              onClick={
                onSelectStatusFilter
                  ? () => onSelectStatusFilter("pending")
                  : undefined
              }
            />
            <Chip
              label={`En preparación: ${statusCounts.preparing}`}
              color="info"
              variant="outlined"
              onClick={
                onSelectStatusFilter
                  ? () => onSelectStatusFilter("preparing")
                  : undefined
              }
            />
            <Chip
              label={`Listos: ${statusCounts.ready}`}
              color="secondary"
              variant="outlined"
              onClick={
                onSelectStatusFilter
                  ? () => onSelectStatusFilter("ready")
                  : undefined
              }
            />
            <Chip
              label={`Entregados: ${statusCounts.delivered}`}
              color="primary"
              variant="outlined"
              onClick={
                onSelectStatusFilter
                  ? () => onSelectStatusFilter("delivered")
                  : undefined
              }
            />
            <Chip
              label={`Cobrados: ${statusCounts.paid}`}
              color="success"
              variant="filled"
              onClick={
                onSelectStatusFilter
                  ? () => onSelectStatusFilter("paid")
                  : undefined
              }
            />
            <Chip
              label={`Anulados: ${statusCounts.cancelled}`}
              color="error"
              variant="outlined"
              onClick={
                onSelectStatusFilter
                  ? () => onSelectStatusFilter("cancelled")
                  : undefined
              }
            />
          </Box>
        </Box>
      </Paper>
    </Stack>
  );
}
