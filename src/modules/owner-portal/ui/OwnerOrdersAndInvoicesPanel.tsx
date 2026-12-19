import type { ChangeEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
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
import {
  statusColors,
  statusLabels,
  type OrderStatus,
} from "../../orders";
import type { OwnerOrderRecord } from "../model/ownerPortal.types";

interface OwnerOrdersAndInvoicesPanelProps {
  mode: "orders" | "invoices";
  orders: OwnerOrderRecord[];
  totalRows: number;
  page: number;
  rowsPerPage: number;
  loading: boolean;
  error: string | null;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onApplySearch: () => void;
  selectedPaymentMethod: string;
  onPaymentMethodChange: (value: string) => void;
  paymentMethodOptions: Array<{ id: string; name: string }>;
  selectedStatus: "ALL" | OrderStatus;
  onStatusChange: (value: "ALL" | OrderStatus) => void;
  onPageChange: (event: unknown, nextPage: number) => void;
  onRowsPerPageChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onViewOrder: (order: OwnerOrderRecord) => void;
  onDownloadPdf: (order: OwnerOrderRecord) => void;
  downloadingOrderId: string | null;
}

const ALL_STATUS_OPTIONS: Array<{ value: "ALL" | OrderStatus; label: string }> = [
  { value: "ALL", label: "Todos los estados" },
  { value: "pending", label: "Pendiente" },
  { value: "preparing", label: "En preparación" },
  { value: "ready", label: "Listo" },
  { value: "delivered", label: "Entregado" },
  { value: "paid", label: "Cobrado / Facturado" },
  { value: "cancelled", label: "Anulado" },
];

const INVOICE_STATUS_OPTIONS: Array<{
  value: "ALL" | OrderStatus;
  label: string;
}> = [
  { value: "ALL", label: "Pagadas y Anuladas" },
  { value: "paid", label: "Pagadas" },
  { value: "cancelled", label: "Anuladas" },
];

export function OwnerOrdersAndInvoicesPanel({
  mode,
  orders,
  totalRows,
  page,
  rowsPerPage,
  loading,
  error,
  searchInput,
  onSearchInputChange,
  onApplySearch,
  selectedPaymentMethod,
  onPaymentMethodChange,
  paymentMethodOptions,
  selectedStatus,
  onStatusChange,
  onPageChange,
  onRowsPerPageChange,
  onViewOrder,
  onDownloadPdf,
  downloadingOrderId,
}: OwnerOrdersAndInvoicesPanelProps) {
  const theme = useTheme();
  const isCompactViewport = useMediaQuery(theme.breakpoints.down("md"));
  const statusOptions =
    mode === "invoices" ? INVOICE_STATUS_OPTIONS : ALL_STATUS_OPTIONS;

  return (
    <Stack spacing={2}>
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          borderRadius: 2,
          bgcolor: "background.paper",
        }}
      >
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={1.5}
          alignItems={{ xs: "stretch", md: "center" }}
        >
          <TextField
            size="small"
            fullWidth
            label="Buscar factura, cliente, cajero, mesa o ID"
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                onApplySearch();
              }
            }}
          />

          <FormControl size="small" sx={{ minWidth: { xs: "100%", md: 190 } }}>
            <InputLabel>Estado</InputLabel>
            <Select
              label="Estado"
              value={selectedStatus}
              onChange={(e) =>
                onStatusChange(e.target.value as "ALL" | OrderStatus)
              }
            >
              {statusOptions.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: { xs: "100%", md: 200 } }}>
            <InputLabel>Forma de pago</InputLabel>
            <Select
              label="Forma de pago"
              value={selectedPaymentMethod}
              onChange={(e) => onPaymentMethodChange(e.target.value)}
            >
              <MenuItem value="ALL">Todas las formas</MenuItem>
              {paymentMethodOptions.map((opt) => (
                <MenuItem key={opt.id} value={opt.id}>
                  {opt.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Button
            variant="contained"
            color="primary"
            startIcon={<SearchIcon />}
            onClick={onApplySearch}
            sx={{ minWidth: { xs: "100%", md: 130 }, py: 1 }}
          >
            Filtrar
          </Button>
        </Stack>
      </Paper>

      {error && (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          {error}
        </Alert>
      )}

      {loading ? (
        <Box display="flex" justifyContent="center" py={6}>
          <CircularProgress color="primary" />
        </Box>
      ) : orders.length === 0 ? (
        <Paper
          variant="outlined"
          sx={{ p: 4, textAlign: "center", borderRadius: 2 }}
        >
          <Typography color="text.secondary">
            No se encontraron {mode === "invoices" ? "facturas" : "pedidos"} con
            los filtros seleccionados.
          </Typography>
        </Paper>
      ) : isCompactViewport ? (
        /* Vista móvil adaptable en tarjetas para teléfono */
        <Stack spacing={1.5}>
          {orders.map((order) => {
            const displayDate = formatBusinessDateTime(
              order.paidAt ?? order.timestamp,
            );
            const cancelNote =
              order.cancellationReasonLabel || order.cancelReason;
            return (
              <Card
                key={order.id}
                variant="outlined"
                sx={{ borderRadius: 2, bgcolor: "background.paper" }}
              >
                <CardContent sx={{ pb: 1 }}>
                  <Box
                    display="flex"
                    justifyContent="space-between"
                    alignItems="center"
                    gap={1}
                    mb={1}
                  >
                    <Typography variant="subtitle1" fontWeight={700}>
                      {order.invoiceNumber
                        ? `Factura #${order.invoiceNumber}`
                        : `Pedido #${order.id.slice(0, 8)}`}
                    </Typography>
                    <Chip
                      size="small"
                      label={statusLabels[order.status] ?? order.status}
                      color={statusColors[order.status] ?? "default"}
                    />
                  </Box>

                  <Typography variant="caption" color="text.secondary" display="block">
                    {displayDate} ·{" "}
                    {order.tableId
                      ? `Mesa ${order.tableId}`
                      : (order.orderType ?? "llevar").toUpperCase()}
                  </Typography>

                  {order.customerName && (
                    <Typography variant="body2" mt={0.5}>
                      Cliente: <strong>{order.customerName}</strong>
                    </Typography>
                  )}

                  {order.status === "cancelled" && cancelNote && (
                    <Alert severity="error" sx={{ mt: 1, py: 0 }}>
                      <Typography variant="caption">
                        Anulación: {cancelNote}
                      </Typography>
                    </Alert>
                  )}

                  <Divider sx={{ my: 1.25 }} />

                  <Box
                    display="flex"
                    justifyContent="space-between"
                    alignItems="center"
                    gap={1}
                  >
                    <PaymentBreakdownCell invoice={order} />
                    <Typography
                      variant="h6"
                      fontWeight={800}
                      color={
                        order.status === "cancelled"
                          ? "text.secondary"
                          : "error.main"
                      }
                    >
                      C${order.total.toFixed(2)}
                    </Typography>
                  </Box>
                </CardContent>
                <CardActions sx={{ px: 2, pb: 1.5, pt: 0, gap: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<VisibilityIcon />}
                    onClick={() => onViewOrder(order)}
                  >
                    Detalle
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    color="error"
                    startIcon={<PictureAsPdfIcon />}
                    disabled={downloadingOrderId === order.id}
                    onClick={() => onDownloadPdf(order)}
                  >
                    {downloadingOrderId === order.id ? "Generando..." : "PDF"}
                  </Button>
                </CardActions>
              </Card>
            );
          })}
        </Stack>
      ) : (
        /* Vista tabular completa para escritorio y Electron */
        <TableContainer
          component={Paper}
          variant="outlined"
          sx={{ borderRadius: 2 }}
        >
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Factura / ID</TableCell>
                <TableCell>Fecha (Managua)</TableCell>
                <TableCell>Canal / Cliente</TableCell>
                <TableCell>Estado / Anulación</TableCell>
                <TableCell>Forma de Pago y Moneda</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell align="right">Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {orders.map((order) => {
                const cancelNote =
                  order.cancellationReasonLabel || order.cancelReason;
                return (
                  <TableRow key={order.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={700}>
                        {order.invoiceNumber || "Sin factura"}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {order.id.slice(0, 8)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {formatBusinessDateTime(
                          order.paidAt ?? order.timestamp,
                        )}
                      </Typography>
                      {order.cashierName && (
                        <Typography variant="caption" color="text.secondary">
                          Atendió: {order.cashierName}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {order.customerName || "Consumidor Final"}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {order.tableId
                          ? `Mesa ${order.tableId}`
                          : (order.orderType ?? "llevar").toUpperCase()}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={statusLabels[order.status] ?? order.status}
                        color={statusColors[order.status] ?? "default"}
                      />
                      {order.status === "cancelled" && cancelNote && (
                        <Typography
                          variant="caption"
                          color="error.main"
                          display="block"
                          mt={0.5}
                        >
                          Motivo: {cancelNote}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <PaymentBreakdownCell invoice={order} />
                    </TableCell>
                    <TableCell align="right">
                      <Typography
                        variant="body2"
                        fontWeight={700}
                        color={
                          order.status === "cancelled"
                            ? "text.secondary"
                            : "text.primary"
                        }
                      >
                        C${order.total.toFixed(2)}
                      </Typography>
                      {(order.discountAmount ?? 0) > 0 && (
                        <Typography variant="caption" color="success.main">
                          Desc. -C${(order.discountAmount ?? 0).toFixed(2)}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Stack
                        direction="row"
                        spacing={1}
                        justifyContent="flex-end"
                      >
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<VisibilityIcon />}
                          onClick={() => onViewOrder(order)}
                        >
                          Ver
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          color="error"
                          startIcon={<PictureAsPdfIcon />}
                          disabled={downloadingOrderId === order.id}
                          onClick={() => onDownloadPdf(order)}
                        >
                          {downloadingOrderId === order.id ? "..." : "PDF"}
                        </Button>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <TablePagination
          component="div"
          count={totalRows}
          page={page}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[10, 15, 25, 50]}
          labelRowsPerPage="Filas:"
          onPageChange={onPageChange}
          onRowsPerPageChange={onRowsPerPageChange}
        />
      </Paper>
    </Stack>
  );
}
