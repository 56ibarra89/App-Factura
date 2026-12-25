import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import {
  formatBusinessDateTime,
  formatItemName,
} from "../../../shared/format";
import {
  getOrderPaymentDetails,
  getPaymentDisplayName,
  statusColors,
  statusLabels,
} from "../../orders";
import type { OwnerOrderRecord } from "../model/ownerPortal.types";

interface OwnerOrderDetailDialogProps {
  order: OwnerOrderRecord | null;
  open: boolean;
  onClose: () => void;
  onDownloadPdf: (order: OwnerOrderRecord) => void;
  downloadingPdf: boolean;
}

export function OwnerOrderDetailDialog({
  order,
  open,
  onClose,
  onDownloadPdf,
  downloadingPdf,
}: OwnerOrderDetailDialogProps) {
  if (!order) return null;

  const subTotal =
    order.subTotal ??
    order.items.reduce(
      (sum, item) =>
        sum + item.price * Math.max(0, item.quantity - (item.giftQuantity ?? 0)),
      0,
    );
  const discountAmount = order.discountAmount ?? 0;
  const taxAmount = order.taxAmount ?? 0;
  const paymentDetails = getOrderPaymentDetails(order);
  const cancelReason = order.cancellationReasonLabel || order.cancelReason;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          flexWrap="wrap"
          gap={1}
        >
          <Typography variant="h6" fontWeight={700}>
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
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Box>
            <Typography variant="body2" color="text.secondary">
              Fecha (America/Managua):{" "}
              <strong>
                {formatBusinessDateTime(order.paidAt ?? order.timestamp)}
              </strong>
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Canal:{" "}
              <strong>
                {order.tableId
                  ? `Mesa ${order.tableId}`
                  : (order.orderType ?? "llevar").toUpperCase()}
              </strong>
              {order.cashierName ? ` · Atendió: ${order.cashierName}` : ""}
            </Typography>
            {order.customerName && (
              <Typography variant="body2" color="text.secondary">
                Cliente: <strong>{order.customerName}</strong>
                {order.customerPhone ? ` (${order.customerPhone})` : ""}
              </Typography>
            )}
            {order.customerRuc && (
              <Typography variant="body2" color="text.secondary">
                RUC del cliente: {order.customerRuc}
              </Typography>
            )}
            {order.customerAddress && (
              <Typography variant="body2" color="text.secondary">
                Dirección: {order.customerAddress}
              </Typography>
            )}
          </Box>

          {order.status === "cancelled" && (
            <Alert severity="error" sx={{ borderRadius: 2 }}>
              <Typography variant="body2" fontWeight={700}>
                Factura / Pedido Anulado
              </Typography>
              <Typography variant="caption" display="block">
                Motivo: {cancelReason || "No especificado"}
              </Typography>
              {order.cancelledAt && (
                <Typography variant="caption" display="block">
                  Fecha de anulación: {formatBusinessDateTime(order.cancelledAt)}
                </Typography>
              )}
            </Alert>
          )}

          <Divider />

          <Typography variant="subtitle2" fontWeight={700}>
            Partidas ({order.items.length})
          </Typography>
          <List disablePadding>
            {order.items.map((item, idx) => {
              const billableQty = Math.max(
                0,
                item.quantity - (item.giftQuantity ?? 0),
              );
              const lineTotal = item.price * billableQty;
              return (
                <ListItem
                  key={`${item.id ?? item.name}-${idx}`}
                  disableGutters
                  sx={{ py: 0.75 }}
                >
                  <ListItemText
                    primary={
                      <Box display="flex" justifyContent="space-between" gap={1}>
                        <Typography variant="body2" fontWeight={600}>
                          {item.quantity}x {formatItemName(item.name, item.size)}
                        </Typography>
                        <Typography variant="body2" fontWeight={600}>
                          C${lineTotal.toFixed(2)}
                        </Typography>
                      </Box>
                    }
                    secondary={
                      <Box component="span" display="flex" flexDirection="column">
                        {item.comboSelections?.map((sel, sIdx) => (
                          <Typography
                            key={`combo-${sIdx}`}
                            component="span"
                            variant="caption"
                            color="text.secondary"
                          >
                            - {sel.quantity}x {sel.productName}
                            {sel.size && sel.size !== "único"
                              ? ` (${sel.size})`
                              : ""}
                          </Typography>
                        ))}
                        {item.extras?.length > 0 && (
                          <Typography
                            component="span"
                            variant="caption"
                            color="primary.main"
                          >
                            Extras:{" "}
                            {item.extras
                              .map((e) => `${e.name} (+C$${e.price.toFixed(2)})`)
                              .join(", ")}
                          </Typography>
                        )}
                        {(item.giftQuantity ?? 0) > 0 && (
                          <Typography
                            component="span"
                            variant="caption"
                            color="success.main"
                          >
                            Regalía: {item.giftQuantity} und (-C$
                            {(item.price * (item.giftQuantity ?? 0)).toFixed(2)})
                          </Typography>
                        )}
                        {item.note && (
                          <Typography
                            component="span"
                            variant="caption"
                            color="text.secondary"
                          >
                            Nota: {item.note}
                          </Typography>
                        )}
                      </Box>
                    }
                  />
                </ListItem>
              );
            })}
          </List>

          <Divider />

          <Stack spacing={0.5}>
            <Box display="flex" justifyContent="space-between">
              <Typography variant="body2">Subtotal:</Typography>
              <Typography variant="body2">C${subTotal.toFixed(2)}</Typography>
            </Box>
            {discountAmount > 0 && (
              <Box display="flex" justifyContent="space-between">
                <Typography variant="body2" color="success.main">
                  Descuentos:
                </Typography>
                <Typography variant="body2" color="success.main">
                  -C${discountAmount.toFixed(2)}
                </Typography>
              </Box>
            )}
            <Box display="flex" justifyContent="space-between">
              <Typography variant="body2">Impuestos:</Typography>
              <Typography variant="body2">C${taxAmount.toFixed(2)}</Typography>
            </Box>
            <Box display="flex" justifyContent="space-between" pt={0.5}>
              <Typography variant="subtitle1" fontWeight={800}>
                Total:
              </Typography>
              <Typography
                variant="subtitle1"
                fontWeight={800}
                color="error.main"
              >
                C${order.total.toFixed(2)}
              </Typography>
            </Box>
          </Stack>

          <Divider />

          <Box>
            <Typography variant="subtitle2" fontWeight={700} gutterBottom>
              Formas de pago y monedas
            </Typography>
            {paymentDetails.length === 0 ? (
              <Typography variant="caption" color="text.secondary">
                Sin pagos registrados.
              </Typography>
            ) : (
              <Stack spacing={0.5}>
                {paymentDetails.map((pay, idx) => {
                  const currency = (pay.currency || "NIO").toUpperCase();
                  return (
                    <Box
                      key={`pay-${idx}`}
                      display="flex"
                      justifyContent="space-between"
                      gap={1}
                    >
                      <Typography variant="body2">
                        {getPaymentDisplayName(pay)} ({currency})
                        {pay.reference ? ` · Ref: ${pay.reference}` : ""}
                      </Typography>
                      <Typography variant="body2" fontWeight={600}>
                        C${pay.amount.toFixed(2)}
                        {currency === "USD" && pay.originalAmount !== undefined
                          ? ` (US$${pay.originalAmount.toFixed(2)})`
                          : ""}
                      </Typography>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
        <Button
          variant="contained"
          color="error"
          startIcon={<PictureAsPdfIcon />}
          disabled={downloadingPdf}
          onClick={() => onDownloadPdf(order)}
        >
          {downloadingPdf ? "Generando PDF..." : "Descargar PDF"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
