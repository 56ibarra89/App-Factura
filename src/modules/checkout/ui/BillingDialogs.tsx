import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Snackbar,
  Typography,
} from "@mui/material";
import { ConfirmDialog } from "../../../shared/ui";
import ExtrasDialog from "./ExtrasDialog";
import FacturaPreviewDialog from "./FacturaPreviewDialog";
import SelectSizeDialog from "./SelectSizeDialog";
import { ComboSelectionDialog } from "./ComboSelectionDialog";
import type { OrderItem, OrderItemInput } from "../../orders";
import type { CheckoutFormValues } from "../model/checkout.types";
import {
  getTableConflictActionLabel,
  type TableOrderConflictState,
} from "../model/tableOrderConflict";
import type { Customer } from "../../customers";
import type {
  Product,
  ProductPrice,
  ProductSize,
  SelectedExtra,
} from "../../catalog";
import {
  CertificadoDialog,
  type AppliedPromotion,
  type RedeemableCertificate,
} from "../../promotions";

import type { DeliveryZone } from "../../delivery";

interface SelectedProduct {
  name: string;
  prices: ProductPrice[];
}

interface PendingProduct {
  product: Product;
  size: ProductSize;
}

interface ProductDialogs {
  selectedProduct: SelectedProduct | null;
  selectedComboProduct?: { product: Product; kitchenId?: string } | null;
  pendingItem: PendingProduct | null;
  closeSizeDialog(): void;
  closeComboDialog?(): void;
  confirmCombo?(item: OrderItemInput): void;
  selectSize(selected: {
    name: string;
    price: number;
    size: ProductSize;
  }): void;
  cancelExtras(): void;
  confirmExtras(
    selectedExtras: SelectedExtra[],
    note?: string,
  ): void;
}

interface InvoiceDialog {
  open: boolean;
  cart: OrderItem[];
  promotion: AppliedPromotion | null;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  tableId: string | null;
  isCheckoutMode: boolean;
  hasActiveOrder: boolean;
  initialCustomer: Customer | null;
  initialPhone: string;
  initialAddress?: string;
  initialDriverId?: string;
  initialDeliveryCost?: number;
  initialDeliveryZone?: DeliveryZone | null;
  initialCustomerTendered?: number;
  invoiceNumber?: string;
  invoiceResolution?: string;
  cashierName?: string;
  close(): void;
  confirm(form: CheckoutFormValues): void | Promise<void>;
  onReloadConflict?: () => void | Promise<void>;
  reloadConflictLabel?: string;
  applyPromotion(promotion: AppliedPromotion): void;
  removePromotion(): void;
}

interface KitchenDialogs {
  confirmOpen: boolean;
  successOpen: boolean;
  printWarning?: string | null;
  pendingPrintJobId?: string | null;
  retryingPrint?: boolean;
  cancel(): void;
  confirm(): void | Promise<void>;
  closeSuccess(): void;
  closePrintWarning?(): void;
  retryPrint?(): void | Promise<void>;
}

interface CertificateDialog {
  open: boolean;
  close(): void;
  apply(
    certificate: RedeemableCertificate,
    selectedSizes?: Record<string, string>,
  ): void;
}

interface TableConflictDialogProps {
  state: TableOrderConflictState | null;
  canOpenExistingOrder: boolean;
  reloading?: boolean;
  onReload(): void | Promise<void>;
  onBackToTables(): void;
  onDismiss(): void;
}

interface BillingDialogsProps {
  products: ProductDialogs;
  invoice: InvoiceDialog;
  kitchen: KitchenDialogs;
  certificate: CertificateDialog;
  tableConflict?: TableConflictDialogProps;
}

const getInvoiceTitle = ({
  tableId,
  isCheckoutMode,
}: Pick<InvoiceDialog, "tableId" | "isCheckoutMode">) => {
  if (!tableId) return "Resumen de Factura";
  return isCheckoutMode
    ? `Cerrar Cuenta Mesa ${tableId}`
    : `Pedido Mesa ${tableId}`;
};

const getConfirmText = ({
  tableId,
  isCheckoutMode,
  hasActiveOrder,
}: Pick<
  InvoiceDialog,
  "tableId" | "isCheckoutMode" | "hasActiveOrder"
>) => {
  if (!tableId) return "Confirmar pedido";
  if (isCheckoutMode) return "Finalizar y Cobrar";
  return hasActiveOrder ? "Actualizar Mesa" : "Abrir Mesa";
};

export default function BillingDialogs({
  products,
  invoice,
  kitchen,
  certificate,
  tableConflict,
}: BillingDialogsProps) {
  return (
    <>
      {products.selectedProduct && (
        <SelectSizeDialog
          open
          productName={products.selectedProduct.name}
          prices={products.selectedProduct.prices}
          onClose={products.closeSizeDialog}
          onSelect={products.selectSize}
        />
      )}

      {products.pendingItem && (
        <ExtrasDialog
          open
          productName={products.pendingItem.product.name}
          size={products.pendingItem.size}
          extras={products.pendingItem.product.extras || []}
          onClose={products.cancelExtras}
          onConfirm={products.confirmExtras}
        />
      )}

      {products.selectedComboProduct && (
        <ComboSelectionDialog
          open={Boolean(products.selectedComboProduct)}
          comboProduct={products.selectedComboProduct.product}
          kitchenId={products.selectedComboProduct.kitchenId}
          onClose={products.closeComboDialog || (() => {})}
          onConfirm={products.confirmCombo || (() => {})}
        />
      )}

      <FacturaPreviewDialog
        open={invoice.open}
        cart={invoice.cart}
        promotion={invoice.promotion}
        subTotal={invoice.subTotal}
        discountAmount={invoice.discountAmount}
        taxAmount={invoice.taxAmount}
        total={invoice.total}
        onApplyPromotion={invoice.applyPromotion}
        onRemovePromotion={invoice.removePromotion}
        onClose={invoice.close}
        onConfirm={invoice.confirm}
        onReloadConflict={invoice.onReloadConflict}
        reloadConflictLabel={invoice.reloadConflictLabel}
        title={getInvoiceTitle(invoice)}
        confirmText={getConfirmText(invoice)}
        isTableMode={!!invoice.tableId && !invoice.isCheckoutMode}
        disableRestoreFocus
        disableEnforceFocus
        initialCustomer={invoice.initialCustomer}
        initialPhone={invoice.initialPhone}
        initialAddress={invoice.initialAddress}
        initialOrderType={
          invoice.initialCustomer || invoice.initialPhone || invoice.initialAddress
            ? "delivery"
            : undefined
        }
        lockOrderType={
          !!(invoice.initialCustomer || invoice.initialPhone || invoice.initialAddress)
        }
        initialDriverId={invoice.initialDriverId}
        initialDeliveryCost={invoice.initialDeliveryCost}
        initialDeliveryZone={invoice.initialDeliveryZone}
        initialCustomerTendered={invoice.initialCustomerTendered}
        invoiceNumber={invoice.invoiceNumber}
        invoiceResolution={invoice.invoiceResolution}
        cashierName={invoice.cashierName}
      />

      {tableConflict?.state && (
        <Dialog
          open
          onClose={tableConflict.reloading ? undefined : tableConflict.onDismiss}
          maxWidth="xs"
          fullWidth
          disableRestoreFocus
          disableEnforceFocus
        >
          <DialogTitle>
            {tableConflict.state.kind === "table-occupied"
              ? "Mesa abierta en otra terminal"
              : "Cuenta actualizada en otra terminal"}
          </DialogTitle>
          <DialogContent>
            <Alert severity="warning" sx={{ mb: 2 }}>
              {tableConflict.state.message}
            </Alert>
            <Typography variant="body2" color="text.secondary">
              {tableConflict.state.kind === "table-occupied"
                ? "Solo se permite una cuenta activa por mesa. Puedes abrir la cuenta confirmada con tus permisos o volver al plano de mesas."
                : "Para evitar sobrescribir cambios confirmados en el servidor, recarga la cuenta antes de editar, enviar a cocina o cobrar."}
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button
              onClick={tableConflict.onBackToTables}
              disabled={Boolean(tableConflict.reloading)}
              color="inherit"
            >
              Volver a Mesas
            </Button>
            {tableConflict.canOpenExistingOrder && (
              <Button
                variant="contained"
                color="primary"
                disabled={Boolean(tableConflict.reloading)}
                onClick={() => {
                  void tableConflict.onReload();
                }}
              >
                {tableConflict.reloading
                  ? "Recargando..."
                  : getTableConflictActionLabel(tableConflict.state.kind)}
              </Button>
            )}
          </DialogActions>
        </Dialog>
      )}

      <Snackbar
        open={kitchen.successOpen}
        autoHideDuration={3000}
        onClose={kitchen.closeSuccess}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "center",
        }}
      >
        <Alert
          onClose={kitchen.closeSuccess}
          severity="success"
          variant="filled"
          sx={{
            width: "100%",
            borderRadius: 3,
            fontWeight: "bold",
          }}
        >
          Pedido enviado a cocina (KDS e impresora) correctamente
        </Alert>
      </Snackbar>

      <Snackbar
        open={Boolean(kitchen.printWarning)}
        onClose={kitchen.closePrintWarning}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "center",
        }}
      >
        <Alert
          onClose={kitchen.closePrintWarning}
          severity="warning"
          variant="filled"
          action={
            kitchen.retryPrint ? (
              <Button
                color="inherit"
                size="small"
                disabled={Boolean(kitchen.retryingPrint)}
                onClick={() => {
                  void kitchen.retryPrint?.();
                }}
                sx={{ fontWeight: "bold", textTransform: "none" }}
              >
                {kitchen.retryingPrint ? "Reintentando..." : "Reintentar comanda"}
              </Button>
            ) : undefined
          }
          sx={{
            width: "100%",
            borderRadius: 3,
            fontWeight: "bold",
          }}
        >
          {`KDS actualizado, comanda física pendiente: ${kitchen.printWarning}`}
        </Alert>
      </Snackbar>

      <ConfirmDialog
        open={kitchen.confirmOpen}
        title="Enviar a Cocina"
        message="¿Estás seguro de que quieres enviar este pedido a cocina? Asegúrate de que todos los productos sean correctos."
        onClose={kitchen.cancel}
        onConfirm={kitchen.confirm}
        disableRestoreFocus
        disableEnforceFocus
      />

      <CertificadoDialog
        open={certificate.open}
        onClose={certificate.close}
        onApply={certificate.apply}
      />
    </>
  );
}
