import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Snackbar,
  Stack,
  Switch,
  FormControlLabel,
  TextField,
  Typography,
} from "@mui/material";
import type { OrderItem } from "../../orders";
import type { CheckoutFormValues } from "../model/checkout.types";
import type { Customer } from "../../customers";
import type { OrderType } from "../../orders";
import { PromocionesSelector, type AppliedPromotion } from "../../promotions";
import { buildSupplementalCartItems } from "../model/checkoutDomain";
import { normalizeCustomerRuc } from "../model/checkoutFormDomain";
import { useCheckoutDialog } from "../hooks/useCheckoutDialog";
import CustomerDeliverySection from "./CustomerDeliverySection";
import CustomerMatchDialog from "./CustomerMatchDialog";
import InvoiceSummary from "./InvoiceSummary";
import PackagingSection from "./PackagingSection";
import PaymentMethodSelector from "./PaymentMethodSelector";
import { TicketPrint } from "../../invoices";
import type { DeliveryZone } from "../../delivery";

interface FacturaPreviewDialogProps {
  open: boolean;
  cart: OrderItem[];
  promotion?: AppliedPromotion | null;
  subTotal: number;
  discountAmount?: number;
  taxAmount: number;
  total: number;
  invoiceNumber?: string;
  invoiceResolution?: string;
  onApplyPromotion?: (promotion: AppliedPromotion) => void;
  onRemovePromotion?: () => void;
  onClose: () => void;
  onConfirm: (values: CheckoutFormValues) => void | Promise<void>;
  onReloadConflict?: () => void | Promise<void>;
  reloadConflictLabel?: string;
  title?: string;
  confirmText?: string;
  isTableMode?: boolean;
  disableRestoreFocus?: boolean;
  disableEnforceFocus?: boolean;
  initialCustomer?: Customer | null;
  initialPhone?: string;
  initialAddress?: string;
  initialOrderType?: OrderType;
  initialDriverId?: string;
  initialDeliveryCost?: number;
  initialDeliveryZone?: DeliveryZone | null;
  initialCustomerTendered?: number;
  lockOrderType?: boolean;
  hideDeliveryOption?: boolean;
  cashierName?: string;
}

export default function FacturaPreviewDialog({
  open,
  cart,
  promotion,
  subTotal,
  discountAmount = 0,
  taxAmount,
  total,
  onApplyPromotion,
  onRemovePromotion,
  onClose,
  onConfirm,
  onReloadConflict,
  reloadConflictLabel = "Recargar cuenta",
  title = "Resumen de Factura",
  confirmText = "Confirmar pedido",
  isTableMode = false,
  disableRestoreFocus = false,
  disableEnforceFocus = false,
  initialCustomer = null,
  initialPhone = "",
  initialAddress = "",
  initialOrderType = "local",
  initialDriverId = "",
  initialDeliveryCost = 0,
  initialDeliveryZone,
  initialCustomerTendered,
  lockOrderType = false,
  hideDeliveryOption = false,
  invoiceNumber,
  invoiceResolution,
  cashierName,
}: FacturaPreviewDialogProps) {
  const isPrintRetry = Boolean(invoiceNumber);
  const checkout = useCheckoutDialog({
    open,
    items: cart,
    total,
    orderSubTotal: subTotal,
    promotion,
    fallbackDiscountAmount: promotion ? undefined : discountAmount,
    isTableMode,
    initialCustomer,
    initialPhone,
    initialAddress,
    initialOrderType,
    initialDriverId,
    initialDeliveryCost,
    initialDeliveryZone,
    initialCustomerTendered,
    isPrintRetry,
    onConfirm,
  });
  const checkoutBusy = checkout.isSubmitting || checkout.isSavingCustomer;
  const supplementalCart = buildSupplementalCartItems(
    checkout.packagingItems,
    checkout.orderType === "delivery" ? checkout.deliveryCost : undefined,
    checkout.orderType === "delivery" ? checkout.selectedZone?.name : undefined,
    checkout.orderType === "delivery" ? checkout.driverPayout : undefined,
    checkout.orderType === "delivery" ? checkout.isFreeDelivery : false,
    checkout.hasManualDelivery,
  );
  const printableCart = [...cart, ...supplementalCart];

  return (
    <>
      <Dialog
        open={open}
        onClose={checkoutBusy ? undefined : onClose}
        maxWidth="sm"
        fullWidth
        disableRestoreFocus={disableRestoreFocus}
        disableEnforceFocus={disableEnforceFocus}
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogContent
          sx={isPrintRetry ? { pointerEvents: "none", opacity: 0.8 } : undefined}
        >
          {isPrintRetry && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              La factura ya fue emitida y registrada. Reintenta la impresión o cierra esta ventana para continuar.
            </Alert>
          )}
          <InvoiceSummary
            cart={cart}
            subTotal={subTotal}
            discountAmount={discountAmount}
            taxAmount={taxAmount}
            extraCostsTax={checkout.extraCostsTax}
            totalPackagingCost={checkout.totalPackagingCost}
            deliveryCost={checkout.deliveryCost}
            showDeliveryCost={checkout.orderType === "delivery"}
            finalTotal={checkout.finalTotal}
            finalTotalSecondary={checkout.finalTotalSecondary}
            exchangeRate={checkout.exchangeRate}
            config={checkout.config}
          />

          {onApplyPromotion && onRemovePromotion && (
            <PromocionesSelector
              currentPromotion={promotion ?? null}
              onApply={onApplyPromotion}
              onRemove={onRemovePromotion}
            />
          )}

          {!isTableMode && (
            <>
              <Divider sx={{ my: 2 }} />
              <Box
                component="fieldset"
                disabled={checkoutBusy || isPrintRetry}
                sx={{ minWidth: 0, m: 0, p: 0, border: 0 }}
              >
                <CustomerDeliverySection
                  customerName={checkout.customerName}
                  onCustomerNameChange={checkout.setCustomerName}
                  customerPhone={checkout.customerPhone}
                  onCustomerPhoneChange={checkout.setCustomerPhone}
                  customerRuc={checkout.customerRuc}
                  onCustomerRucChange={checkout.setCustomerRuc}
                  missingNameForRuc={checkout.missingNameForRuc}
                  onCustomerSelect={checkout.handleCustomerSelect}
                  canSearchCustomers={checkout.canReadCustomers}
                  savedPhones={checkout.savedPhones}
                  orderType={checkout.orderType}
                  onOrderTypeChange={checkout.setOrderType}
                  lockOrderType={lockOrderType}
                  hideDeliveryOption={hideDeliveryOption}
                  customerAddress={checkout.customerAddress}
                  onCustomerAddressChange={checkout.setCustomerAddress}
                  savedAddresses={checkout.savedAddresses}
                  drivers={checkout.drivers}
                  driverStats={checkout.driverStats}
                  selectedDriverId={checkout.selectedDriverId}
                  onDriverChange={checkout.setSelectedDriverId}
                  deliveryCost={checkout.deliveryCost}
                  onDeliveryCostChange={checkout.setDeliveryCost}
                  deliveryPrices={checkout.deliveryPrices}
                  subTotal={checkout.deliveryPromotionSubtotal}
                  selectedZone={checkout.selectedZone}
                  onZoneChange={checkout.setSelectedZone}
                  activeZones={checkout.activeZones}
                  deliveryRules={checkout.deliveryRules}
                  isFreeDelivery={checkout.isFreeDelivery}
                  manualDelivery={checkout.hasManualDelivery}
                />
                {checkout.canSaveCustomer && (
                  <Stack spacing={0.5} sx={{ mt: -1, mb: 2, alignItems: "flex-start" }}>
                    <Typography variant="caption" color="text.secondary">
                      Estos datos se usan en el pedido. Guarda la ficha si quieres conservarlos para futuras ventas.
                      {checkout.selectedCustomer && checkout.newProfilePhone && " El nuevo teléfono quedará como principal."}
                    </Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={checkoutBusy}
                      onClick={() => void checkout.handleSaveCustomer()}
                    >
                      {checkout.isSavingCustomer
                        ? "Guardando..."
                        : checkout.selectedCustomer ? "Guardar datos en la ficha" : "Crear ficha de cliente"}
                    </Button>
                  </Stack>
                )}
              </Box>
              {checkout.orderType === "delivery" && checkout.canOverrideDelivery && (
                <Stack spacing={1} sx={{ mt: 2 }}>
                  <FormControlLabel
                    control={<Switch
                      checked={checkout.hasManualDelivery}
                      disabled={checkout.isSubmitting}
                      onChange={(_, checked) => checkout.setDeliveryOverride(
                        checked ? { amount: String(checkout.deliveryCost), reason: "" } : null,
                      )}
                    />}
                    label="Autorizar tarifa de envío manual"
                  />
                  {checkout.deliveryOverride && (
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                      <TextField
                        label="Tarifa autorizada (C$)"
                        type="number"
                        size="small"
                        inputProps={{ min: 0, step: 0.01 }}
                        value={checkout.deliveryOverride.amount}
                        disabled={checkout.isSubmitting}
                        onChange={(event) => {
                          const amount = event.target.value;
                          checkout.setDeliveryOverride((current) => current && { ...current, amount });
                        }}
                      />
                      <TextField
                        label="Motivo de autorización"
                        size="small"
                        fullWidth
                        required
                        inputProps={{ maxLength: 250 }}
                        value={checkout.deliveryOverride.reason}
                        disabled={checkout.isSubmitting}
                        onChange={(event) => {
                          const reason = event.target.value;
                          checkout.setDeliveryOverride((current) => current && { ...current, reason });
                        }}
                      />
                    </Stack>
                  )}
                </Stack>
              )}
              {(checkout.orderType === "llevar" ||
                checkout.orderType === "delivery") && (
                <PackagingSection
                  packaging={checkout.packagingConfig}
                  quantities={checkout.packagingQuantities}
                  onChange={(name, quantity) =>
                    checkout.setPackagingQuantities((current) => ({
                      ...current,
                      [name]: quantity,
                    }))
                  }
                />
              )}
              <Divider sx={{ my: 2 }} />
              <PaymentMethodSelector
                total={checkout.finalTotal}
                methods={checkout.methods}
                paymentMethod={checkout.paymentMethod}
                setPaymentMethod={checkout.setPaymentMethod}
                selectedMethodId={checkout.selectedMethodId}
                setSelectedMethodId={checkout.setSelectedMethodId}
                mixedMethodIds={checkout.mixedMethodIds}
                setMixedMethodIds={checkout.setMixedMethodIds}
                paymentReferences={checkout.paymentReferences}
                setPaymentReferences={checkout.setPaymentReferences}
                mixedAmounts={checkout.mixedAmounts}
                setMixedAmounts={checkout.setMixedAmounts}
                receivedLocal={checkout.receivedLocal}
                setReceivedLocal={checkout.setReceivedLocal}
                receivedSecondary={checkout.receivedSecondary}
                setReceivedSecondary={checkout.setReceivedSecondary}
                currencySymbol={checkout.config.currencySymbol}
                secondaryCurrencySymbol={
                  checkout.config.secondaryCurrencySymbol
                }
                exchangeRate={checkout.exchangeRate}
              />
            </>
          )}
          {checkout.submitError && (
            <Alert
              severity="error"
              sx={{ mt: 2 }}
              action={
                checkout.isConflictError && onReloadConflict ? (
                  <Button
                    color="inherit"
                    size="small"
                    variant="outlined"
                    disabled={checkoutBusy}
                    onClick={() => {
                      void onReloadConflict();
                    }}
                    sx={{ fontWeight: 700, textTransform: "none", whiteSpace: "nowrap" }}
                  >
                    {reloadConflictLabel}
                  </Button>
                ) : undefined
              }
            >
              {checkout.submitError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ "@media print": { display: "none" } }}>
          <Button
            onClick={onClose}
            disabled={checkoutBusy}
            sx={{ color: "error.main" }}
          >
            {isPrintRetry ? "Cerrar" : "Cancelar"}
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => void checkout.handleConfirm()}
            disabled={checkoutBusy || (!isPrintRetry && !checkout.canConfirm)}
          >
            {checkout.isSubmitting
              ? "Procesando..."
              : isPrintRetry
                ? "Reintentar impresión"
                : confirmText}
          </Button>
        </DialogActions>
      </Dialog>

      <CustomerMatchDialog
        open={checkout.matchDialogOpen}
        canSearchCustomers={checkout.canReadCustomers}
        onConfirmAsNew={() => void checkout.handleSaveCustomer(true)}
        onCancel={() => checkout.setMatchDialogOpen(false)}
      />

      <Snackbar
        open={checkout.toastOpen}
        autoHideDuration={3000}
        onClose={() => checkout.setToastOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={() => checkout.setToastOpen(false)}
          severity="success"
          variant="filled"
          sx={{ width: "100%" }}
        >
          ¡Cliente guardado exitosamente!
        </Alert>
      </Snackbar>

      <TicketPrint
        cart={printableCart}
        subTotal={subTotal + checkout.extraCostsSubtotal}
        discountAmount={discountAmount}
        taxAmount={taxAmount + checkout.extraCostsTax}
        total={checkout.finalTotal}
        customerName={checkout.customerName}
        customerRuc={normalizeCustomerRuc(checkout.customerRuc)}
        customerAddress={checkout.customerAddress}
        orderType={checkout.orderType}
        invoiceNumber={invoiceNumber}
        invoiceResolution={invoiceResolution}
        cashierName={cashierName}
      />
    </>
  );
}
