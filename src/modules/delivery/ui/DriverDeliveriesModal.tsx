import React, { useState, useEffect, useCallback, useRef } from "react";
import { ApiClientError } from "../../../shared/api";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  CircularProgress,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Divider,
  Snackbar,
  Alert,
  Chip,
} from "@mui/material";
import AttachMoneyIcon from "@mui/icons-material/AttachMoney";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import TwoWheelerIcon from "@mui/icons-material/TwoWheeler";
import ChangeCircleIcon from "@mui/icons-material/ChangeCircle";
import type { DeliveryDriver } from "../model/delivery.types";
import {
  statusLabels,
  statusColors,
  getOrderPaymentDetails,
  type Order,
  type OrderPaymentDetail,
} from "../../orders";
import { PERMISSIONS, useAuth } from "../../auth";
import {
  deliveryGateway,
  type DeliveryGateway,
} from "../api/deliveryGateway";
import { apiClient } from "../../../shared/api";
import { getBusinessDateString } from "../../../shared/format";
import { isDeliveryVisibleOnDate } from "../model/driverDeliveryDay";
import { PaymentConfirmationDialog } from "./PaymentConfirmationDialog";

interface DriverDeliveriesModalProps {
  open: boolean;
  onClose: () => void;
  gateway?: DeliveryGateway;
}

function getOrderDeliveryInfo(order: Order): {
  customerDeliveryFee: number;
  driverPayout: number;
} {
  const deliveryItem = order.items?.find((i) =>
    i.name.toLowerCase().startsWith("delivery")
  );

  const customerDeliveryFee = deliveryItem ? deliveryItem.price : 0;
  let driverPayout = customerDeliveryFee;

  if (deliveryItem?.note) {
    const match = deliveryItem.note.match(/Pago Motorizado:\s*C?\$?([\d.]+)/i);
    if (match && match[1]) {
      const parsed = parseFloat(match[1]);
      if (!isNaN(parsed)) {
        driverPayout = parsed;
      }
    }
  }

  return { customerDeliveryFee, driverPayout };
}

export default function DriverDeliveriesModal({
  open,
  onClose,
  gateway = deliveryGateway,
}: DriverDeliveriesModalProps) {
  const { hasPermission } = useAuth();
  const [drivers, setDrivers] = useState<DeliveryDriver[]>([]);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [businessDate, setBusinessDate] = useState(() => getBusinessDateString());
  const ordersRequestRef = useRef(0);
  const activeDriverIdRef = useRef<string | null>(null);

  const fetchDrivers = useCallback(async () => {
    setLoadingDrivers(true);
    try {
      const usersList: DeliveryDriver[] = await apiClient("/users/directory");
      const motorizados = usersList.filter((u) => u.role === "motorizado");
      const listToUse = motorizados.length > 0 ? motorizados : usersList;
      setDrivers(listToUse);
      if (listToUse.length > 0) {
        activeDriverIdRef.current = listToUse[0].id;
        setSelectedDriverId(listToUse[0].id);
      } else {
        activeDriverIdRef.current = null;
        setSelectedDriverId(null);
      }
    } catch (e) {
      console.error(e);
      setErrorMessage("No se pudo cargar el directorio de motorizados.");
    } finally {
      setLoadingDrivers(false);
    }
  }, []);

  const fetchOrders = useCallback(async (driverId: string) => {
    const requestId = ++ordersRequestRef.current;
    activeDriverIdRef.current = driverId;
    setLoadingOrders(true);
    setErrorMessage(null);
    try {
      const data = await gateway.getDriverOrdersToday(driverId, businessDate);
      if (
        requestId !== ordersRequestRef.current ||
        activeDriverIdRef.current !== driverId
      ) {
        return;
      }
      setOrders(data.filter((order) => order.driverId === driverId));
    } catch (e) {
      if (
        requestId !== ordersRequestRef.current ||
        activeDriverIdRef.current !== driverId
      ) {
        return;
      }
      console.error(e);
      setOrders([]);
      setErrorMessage("No se pudieron cargar las entregas del motorizado.");
    } finally {
      if (
        requestId === ordersRequestRef.current &&
        activeDriverIdRef.current === driverId
      ) {
        setLoadingOrders(false);
      }
    }
  }, [businessDate, gateway]);

  useEffect(() => {
    if (!open) return;
    const updateBusinessDate = () => setBusinessDate(getBusinessDateString());
    updateBusinessDate();
    const timer = window.setInterval(updateBusinessDate, 30_000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (open) {
      void fetchDrivers();
    } else {
      ordersRequestRef.current += 1;
      activeDriverIdRef.current = null;
      setSelectedDriverId(null);
      setOrders([]);
    }
  }, [open, fetchDrivers]);

  useEffect(() => {
    if (open && selectedDriverId) {
      setOrders([]);
      void fetchOrders(selectedDriverId);
    }
  }, [open, selectedDriverId, fetchOrders]);

  const handleMarkAsPaid = async (
    payments: OrderPaymentDetail[],
    paymentMethodLabel: string,
  ) => {
    if (!payingOrder) return;
    setErrorMessage(null);
    try {
      await gateway.finalizeOrder(
        payingOrder.id,
        paymentMethodLabel,
        payingOrder.total,
        undefined,
        payments,
        payingOrder.certificateSerials,
        payingOrder.updatedAt,
      );
      setPayingOrder(null);
      if (selectedDriverId) {
        await fetchOrders(selectedDriverId);
      }
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.status === 409 && selectedDriverId) {
        await fetchOrders(selectedDriverId);
        setPayingOrder(null);
      }
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : "No se pudo marcar la orden como pagada.";
      setErrorMessage(message);
      throw err instanceof Error ? err : new Error(message);
    }
  };

  const renderPaymentMethodChip = (order: Order) => {
    const method = (order.paymentMethod || "EFECTIVO").toUpperCase();

    if (method === "MIXTO") {
      return (
        <Box display="flex" flexDirection="column" alignItems="center">
          <Chip
            label="Mixto"
            size="small"
            color="info"
            sx={{ fontWeight: "bold" }}
          />
          {order.splitAmounts && (
            <Typography
              variant="caption"
              color="text.secondary"
              display="block"
              sx={{ mt: 0.3, whiteSpace: "nowrap", fontSize: "0.72rem" }}
            >
              Efec: C${(order.splitAmounts.efectivo || 0).toFixed(2)} | Tarj: C$
              {(order.splitAmounts.tarjeta || 0).toFixed(2)}
              {order.splitAmounts.app !== undefined && order.splitAmounts.app > 0
                ? ` | App: C$${order.splitAmounts.app.toFixed(2)}`
                : ""}
            </Typography>
          )}
        </Box>
      );
    }

    if (method === "TARJETA") {
      return (
        <Chip
          label="Tarjeta"
          size="small"
          color="secondary"
          sx={{ fontWeight: "bold" }}
        />
      );
    }

    if (method === "APP") {
      return (
        <Chip
          label="App"
          size="small"
          color="warning"
          sx={{ fontWeight: "bold" }}
        />
      );
    }

    return (
      <Chip
        label="Efectivo"
        size="small"
        color="success"
        variant="filled"
        sx={{ fontWeight: "bold" }}
      />
    );
  };

  const visibleOrders = orders.filter((order) => isDeliveryVisibleOnDate(order, businessDate));
  const completedOrders = visibleOrders.filter((order) => order.status === "paid");
  const totalRevenue = completedOrders.reduce((acc, o) => acc + o.total, 0);
  const totalCashCollected = completedOrders.reduce(
    (total, order) =>
      total +
      getOrderPaymentDetails(order)
        .filter((payment) => payment.method === "EFECTIVO")
        .reduce((sum, payment) => sum + payment.amount, 0),
    0,
  );

  const totalDeliveryFees = completedOrders.reduce((acc, o) => {
    return acc + getOrderDeliveryInfo(o).customerDeliveryFee;
  }, 0);

  const totalProductsRevenue = Math.max(0, totalRevenue - totalDeliveryFees);

  const totalDriverPayout = completedOrders.reduce((acc, o) => {
    return acc + getOrderDeliveryInfo(o).driverPayout;
  }, 0);

  const totalChangeGiven = completedOrders.reduce((acc, o) => acc + (o.deliveryChange || 0), 0);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ fontWeight: "bold" }}>Liquidación y Control de Motorizados</DialogTitle>
      <Divider />
      <DialogContent sx={{ display: "flex", height: "600px", p: 0 }}>
        {/* Lista de Motorizados */}
        <Box sx={{ width: "240px", borderRight: 1, borderColor: "divider", overflowY: "auto" }}>
          <Typography variant="subtitle2" sx={{ p: 2, pb: 1, color: "text.secondary", fontWeight: "bold" }}>
            Motorizados
          </Typography>
          {loadingDrivers ? (
            <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
              <CircularProgress size={24} />
            </Box>
          ) : (
            <List disablePadding>
              {drivers.map((driver) => (
                <ListItem key={driver.id} disablePadding>
                  <ListItemButton
                    selected={selectedDriverId === driver.id}
                    onClick={() => setSelectedDriverId(driver.id)}
                  >
                    <ListItemText
                      primary={`${driver.firstName} ${driver.lastName}`.trim() || driver.username}
                      primaryTypographyProps={{
                        fontWeight: selectedDriverId === driver.id ? "bold" : "normal",
                        color: selectedDriverId === driver.id ? "primary.main" : "text.primary",
                      }}
                    />
                  </ListItemButton>
                </ListItem>
              ))}
              {drivers.length === 0 && (
                <Typography variant="body2" sx={{ p: 2, color: "text.secondary" }}>
                  No hay motorizados registrados.
                </Typography>
              )}
            </List>
          )}
        </Box>

        {/* Tabla de órdenes a la derecha */}
        <Box sx={{ flex: 1, p: 2.5, display: "flex", flexDirection: "column", bgcolor: "background.default", overflow: "hidden" }}>
          {selectedDriverId ? (
            <>
              <Typography variant="h6" gutterBottom fontWeight="bold">
                Entregas pendientes y cobros de hoy
              </Typography>
              <Box sx={{ flex: 1, overflowY: "auto", mb: 2 }}>
                {loadingOrders ? (
                  <Box display="flex" justifyContent="center" py={6}>
                    <CircularProgress size={28} />
                  </Box>
                ) : (
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small" stickyHeader>
                      <TableHead>
                        <TableRow>
                          <TableCell><b>ID Orden</b></TableCell>
                          <TableCell><b>Estado</b></TableCell>
                          <TableCell><b>Detalles</b></TableCell>
                          <TableCell align="center"><b>Método de Pago</b></TableCell>
                          <TableCell align="right"><b>Total Pedido</b></TableCell>
                          <TableCell align="right"><b>Comisión Rep.</b></TableCell>
                          <TableCell align="right"><b>Paga con</b></TableCell>
                          <TableCell align="right"><b>Vuelto</b></TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {visibleOrders.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} align="center" sx={{ py: 4 }}>
                              No hay entregas para mostrar.
                            </TableCell>
                          </TableRow>
                        ) : (
                          visibleOrders.map((order) => {
                            const deliveryInfo = getOrderDeliveryInfo(order);
                            return (
                              <TableRow key={order.id}>
                                <TableCell>{order.invoiceNumber || order.id.slice(-6)}</TableCell>
                                <TableCell>
                                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                    <Chip
                                      label={statusLabels[order.status] || order.status}
                                      color={statusColors[order.status] || "default"}
                                      size="small"
                                      sx={{ fontWeight: "bold" }}
                                    />
                                    {order.status === "delivered" &&
                                      hasPermission(PERMISSIONS.ORDERS_FINALIZE) && (
                                      <Button
                                        variant="outlined"
                                        size="small"
                                        color="success"
                                        onClick={() => setPayingOrder(order)}
                                        sx={{ fontWeight: "bold" }}
                                      >
                                        Cobrar
                                      </Button>
                                    )}
                                  </Box>
                                </TableCell>
                                <TableCell>
                                  {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                                </TableCell>
                                <TableCell align="center">
                                  {renderPaymentMethodChip(order)}
                                </TableCell>
                                <TableCell align="right" sx={{ fontWeight: "bold" }}>
                                  C${order.total.toFixed(2)}
                                </TableCell>
                                <TableCell align="right" sx={{ color: "success.main", fontWeight: "bold" }}>
                                  C${deliveryInfo.driverPayout.toFixed(2)}
                                </TableCell>
                                <TableCell align="right">
                                  {order.customerTendered ? `C$${order.customerTendered.toFixed(2)}` : "-"}
                                </TableCell>
                                <TableCell align="right" sx={{ color: "error.main", fontWeight: "bold" }}>
                                  {order.deliveryChange ? `C$${order.deliveryChange.toFixed(2)}` : "-"}
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </Box>

              {/* Panel de Liquidación Financiera Cuádruple */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: 1.5,
                  p: 1.5,
                  bgcolor: "background.paper",
                  borderRadius: 2,
                  border: 1,
                  borderColor: "divider",
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      bgcolor: "primary.light",
                      color: "primary.contrastText",
                      display: "flex",
                    }}
                  >
                    <AttachMoneyIcon fontSize="small" />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight="bold">
                      TOTAL RECAUDADO
                    </Typography>
                    <Typography variant="subtitle1" fontWeight="900" color="primary.main" lineHeight={1.2}>
                      C${totalRevenue.toFixed(2)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block">
                      Efec: C${totalCashCollected.toFixed(2)}
                    </Typography>
                  </Box>
                </Box>

                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      bgcolor: "info.light",
                      color: "info.contrastText",
                      display: "flex",
                    }}
                  >
                    <RestaurantIcon fontSize="small" />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight="bold">
                      VENTA NETA PRODUCTOS
                    </Typography>
                    <Typography variant="subtitle1" fontWeight="900" color="info.main" lineHeight={1.2}>
                      C${totalProductsRevenue.toFixed(2)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block">
                      Caja Restaurante
                    </Typography>
                  </Box>
                </Box>

                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      bgcolor: "success.light",
                      color: "success.contrastText",
                      display: "flex",
                    }}
                  >
                    <TwoWheelerIcon fontSize="small" />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight="bold">
                      FLETES MOTORIZADO
                    </Typography>
                    <Typography variant="subtitle1" fontWeight="900" color="success.main" lineHeight={1.2}>
                      C${totalDriverPayout.toFixed(2)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block">
                      {completedOrders.length} entregas
                    </Typography>
                  </Box>
                </Box>

                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      bgcolor: "error.light",
                      color: "error.contrastText",
                      display: "flex",
                    }}
                  >
                    <ChangeCircleIcon fontSize="small" />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight="bold">
                      VUELTO ENTREGADO
                    </Typography>
                    <Typography variant="subtitle1" fontWeight="900" color="error.main" lineHeight={1.2}>
                      C${totalChangeGiven.toFixed(2)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block">
                      A clientes
                    </Typography>
                  </Box>
                </Box>
              </Box>
            </>
          ) : (
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
              <Typography color="text.secondary">
                Seleccione un motorizado para ver sus entregas.
              </Typography>
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose} variant="contained" color="error" disableElevation sx={{ fontWeight: "bold" }}>
          Cerrar
        </Button>
      </DialogActions>

      <Snackbar
        open={Boolean(errorMessage)}
        autoHideDuration={4000}
        onClose={() => setErrorMessage(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity="error" onClose={() => setErrorMessage(null)}>
          {errorMessage}
        </Alert>
      </Snackbar>
      <PaymentConfirmationDialog
        open={Boolean(payingOrder)}
        order={payingOrder}
        onClose={() => setPayingOrder(null)}
        onConfirm={handleMarkAsPaid}
      />
    </Dialog>
  );
}
