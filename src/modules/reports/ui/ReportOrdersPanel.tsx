import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  CircularProgress,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import SearchIcon from "@mui/icons-material/Search";
import VisibilityIcon from "@mui/icons-material/Visibility";
import { formatBusinessDateTime } from "../../../shared/format";
import { PaymentBreakdownCell } from "../../invoices";
import { getPaymentDisplayName, statusColors, statusLabels } from "../../orders";
import { useReportOrders } from "../hooks/useReportOrders";
import type { OrderStatusFilter } from "../hooks/useReportOrders";
import { getRecordedPayments } from "../model/orderPayments";
import type { OwnerOrderRecord, OwnerOrderStatusCounts } from "../model/ownerPortal.types";
import type { MoneyFormatter } from "../model/reportFigures";
import type { ReportRange } from "../model/reportPeriod";
import { OrderDetailDialog } from "./OrderDetailDialog";

interface ReportOrdersPanelProps {
  range: ReportRange;
  /** Ausente mientras se consulta el resumen. */
  statusCounts?: OwnerOrderStatusCounts;
  money: MoneyFormatter;
  masked: boolean;
}

const STATUS_FILTERS: { value: OrderStatusFilter; count: keyof OwnerOrderStatusCounts; label: string }[] = [
  { value: "ALL", count: "total", label: "Todos" },
  { value: "pending", count: "pending", label: "Pendientes" },
  { value: "preparing", count: "preparing", label: "En preparación" },
  { value: "ready", count: "ready", label: "Listos" },
  { value: "delivered", count: "delivered", label: "Entregados" },
  { value: "paid", count: "paid", label: "Cobrados" },
  { value: "cancelled", count: "cancelled", label: "Anulados" },
];

const CHANNEL_LABELS: Record<string, string> = { delivery: "Delivery", llevar: "Para llevar", local: "En el local" };

const orderTitle = ({ invoiceNumber, id }: OwnerOrderRecord) =>
  invoiceNumber ? `Factura ${invoiceNumber}` : `Pedido ${id.slice(0, 8)}`;
const orderDate = ({ paidAt, timestamp }: OwnerOrderRecord) => formatBusinessDateTime(paidAt ?? timestamp);
const orderChannel = ({ tableId, orderType }: OwnerOrderRecord) =>
  tableId ? `Mesa ${tableId}` : CHANNEL_LABELS[orderType ?? "llevar"] ?? orderType;
const cancelNote = ({ status, cancellationReasonLabel, cancelReason }: OwnerOrderRecord) =>
  status === "cancelled" ? `Motivo: ${cancellationReasonLabel || cancelReason || "sin registrar"}` : "";

/** Los pedidos y facturas que forman los números del reporte. */
export function ReportOrdersPanel({ range, statusCounts, money, masked }: ReportOrdersPanelProps) {
  const isCompact = useMediaQuery(useTheme().breakpoints.down("md"));
  const [selectedOrder, setSelectedOrder] = useState<OwnerOrderRecord | null>(null);
  const list = useReportOrders(range);

  const payments = (order: OwnerOrderRecord) => {
    const recorded = getRecordedPayments(order);
    if (recorded.length === 0) return <Typography variant="body2" color="text.secondary">Sin cobrar</Typography>;
    return masked ? (
      <Typography variant="body2">{recorded.map(getPaymentDisplayName).join(", ")}</Typography>
    ) : (
      <PaymentBreakdownCell invoice={order} />
    );
  };
  const status = (order: OwnerOrderRecord) => (
    <Chip size="small" label={statusLabels[order.status] ?? order.status} color={statusColors[order.status] ?? "default"} />
  );
  const actions = (order: OwnerOrderRecord) => (
    <>
      <Button size="small" startIcon={<VisibilityIcon />} onClick={() => setSelectedOrder(order)}>
        Ver
      </Button>
      <Button
        size="small"
        startIcon={<PictureAsPdfIcon />}
        disabled={list.downloadingOrderId === order.id}
        onClick={() => void list.downloadPdf(order)}
      >
        PDF
      </Button>
    </>
  );

  return (
    <Stack spacing={2}>
      <Stack direction="row" flexWrap="wrap" gap={1} role="group" aria-label="Estado de los pedidos">
        {STATUS_FILTERS.map(({ value, count, label }) => {
          const selected = list.status === value;
          return (
            <Chip
              key={value}
              label={statusCounts ? `${label}: ${statusCounts[count]}` : label}
              color={selected ? "primary" : "default"}
              variant={selected ? "filled" : "outlined"}
              aria-pressed={selected}
              onClick={() => list.setStatus(value)}
            />
          );
        })}
      </Stack>

      <Stack
        component="form"
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
        onSubmit={(event) => {
          event.preventDefault();
          list.applySearch();
        }}
      >
        <TextField
          size="small"
          fullWidth
          label="Buscar factura, cliente, cajero o mesa"
          value={list.searchInput}
          onChange={(event) => list.setSearchInput(event.target.value)}
        />
        <TextField
          select
          size="small"
          label="Forma de pago"
          value={list.paymentMethodId}
          onChange={(event) => list.setPaymentMethodId(event.target.value)}
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="ALL">Todas</MenuItem>
          {list.paymentMethodOptions.map(({ id, name }) => (
            <MenuItem key={id} value={id}>{name}</MenuItem>
          ))}
        </TextField>
        <Button type="submit" variant="contained" startIcon={<SearchIcon />} sx={{ minWidth: 130 }}>
          Buscar
        </Button>
      </Stack>

      {list.error ? (
        <Alert severity="error" sx={{ borderRadius: 2 }}>{list.error}</Alert>
      ) : list.isLoading ? (
        <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>
      ) : list.orders.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: "center", borderRadius: 2 }}>
          <Typography color="text.secondary">No hay pedidos con estos filtros.</Typography>
        </Paper>
      ) : isCompact ? (
        list.orders.map((order) => (
          <Card key={order.id} sx={{ borderRadius: 2 }}>
            <CardContent sx={{ pb: 1 }}>
              <Box display="flex" justifyContent="space-between" alignItems="center" gap={1}>
                <Typography variant="subtitle1" fontWeight={700}>{orderTitle(order)}</Typography>
                {status(order)}
              </Box>
              <Typography variant="body2" color="text.secondary">
                {orderDate(order)} · {orderChannel(order)}
              </Typography>
              {order.customerName && <Typography variant="body2">{order.customerName}</Typography>}
              {cancelNote(order) && <Typography variant="body2" color="error.main">{cancelNote(order)}</Typography>}
              <Box display="flex" justifyContent="space-between" alignItems="center" gap={1} mt={1}>
                {payments(order)}
                <Typography variant="h6" fontWeight={700} noWrap>{money(order.total)}</Typography>
              </Box>
            </CardContent>
            <CardActions sx={{ px: 1.5 }}>{actions(order)}</CardActions>
          </Card>
        ))
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Factura o pedido</TableCell>
                <TableCell>Fecha</TableCell>
                <TableCell>Cliente</TableCell>
                <TableCell>Estado</TableCell>
                <TableCell>Forma de pago</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {list.orders.map((order) => (
                <TableRow key={order.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={700}>{orderTitle(order)}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{orderDate(order)}</Typography>
                    {order.cashierName && (
                      <Typography variant="caption" color="text.secondary">Atendió: {order.cashierName}</Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{order.customerName || "Consumidor final"}</Typography>
                    <Typography variant="caption" color="text.secondary">{orderChannel(order)}</Typography>
                  </TableCell>
                  <TableCell>
                    {status(order)}
                    {cancelNote(order) && (
                      <Typography variant="caption" color="error.main" display="block">{cancelNote(order)}</Typography>
                    )}
                  </TableCell>
                  <TableCell>{payments(order)}</TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" fontWeight={700} noWrap sx={{ fontVariantNumeric: "tabular-nums" }}>
                      {money(order.total)}
                    </Typography>
                    {(order.discountAmount ?? 0) > 0 && (
                      <Typography variant="caption" color="text.secondary" noWrap>
                        Descuento: {money(order.discountAmount ?? 0)}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>{actions(order)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <TablePagination
        component="div"
        count={list.totalRows}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        rowsPerPageOptions={[15, 25, 50]}
        labelRowsPerPage="Filas:"
        labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
        onPageChange={(_, nextPage) => list.setPage(nextPage)}
        onRowsPerPageChange={(event) => list.setRowsPerPage(Number(event.target.value))}
      />

      {selectedOrder && (
        <OrderDetailDialog
          order={selectedOrder}
          money={money}
          onClose={() => setSelectedOrder(null)}
          onDownloadPdf={(order) => void list.downloadPdf(order)}
          downloadingPdf={list.downloadingOrderId === selectedOrder.id}
        />
      )}
      <Snackbar open={Boolean(list.downloadError)} autoHideDuration={6000} onClose={list.clearDownloadError}>
        <Alert severity="error" onClose={list.clearDownloadError}>{list.downloadError}</Alert>
      </Snackbar>
    </Stack>
  );
}
