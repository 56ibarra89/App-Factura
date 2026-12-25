import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { CheckoutFormValues } from "../model/checkout.types";
import type { IssuedInvoice, Order, OrderCreationResult } from "../../orders";
import { receiptPrinter, type ReceiptPrinter } from "../../../shared/printing";
import { printerDispatcherService } from "../../devices";
import { ApiClientError, getApiBaseUrl } from "../../../shared/api";
import { localStore } from "../../../shared/storage";
import type { RunExclusiveAction } from "./useExclusiveAction";

interface UseBillingFlowOptions {
  username: string;
  tableId: string | null;
  isCheckoutMode: boolean;
  isPreviewOpen: boolean;
  activeOrder?: Order | null;
  deliveryDriverId?: string;
  fromDeliveryPage?: boolean;
  confirmInvoice(form: CheckoutFormValues): Promise<OrderCreationResult>;
  sendOrderToKitchen(orderId: string): Promise<void>;
  saveTableOrder(orderId?: string, tableId?: string): Promise<unknown>;
  finalizeTableOrder(
    orderId: string,
    form: CheckoutFormValues,
  ): Promise<IssuedInvoice | void>;
  clearCart(): void;
  resetDelivery(): void;
  closePreview(): void;
  runExclusive: RunExclusiveAction;
  printer?: ReceiptPrinter;
}

type PendingPrint = OrderCreationResult & {
  isCash: boolean;
  printed: boolean;
  sendToKitchen: boolean;
  drawerOpened: boolean;
  afterPath: string;
};

export function useBillingFlow({
  username,
  tableId,
  isCheckoutMode,
  isPreviewOpen,
  activeOrder,
  deliveryDriverId,
  fromDeliveryPage = false,
  confirmInvoice,
  sendOrderToKitchen,
  saveTableOrder,
  finalizeTableOrder,
  clearCart,
  resetDelivery,
  closePreview,
  runExclusive,
  printer = receiptPrinter,
}: UseBillingFlowOptions) {
  const navigate = useNavigate();
  const [createdInvoice, setCreatedInvoice] = useState<
    IssuedInvoice | undefined
  >();
  const pendingPrintRef = useRef<PendingPrint | null>(null);

  useEffect(() => {
    // Al cerrar la vista previa tras un fallo de impresión después de emitir el cobro,
    // finalizamos la limpieza del carrito/cliente y navegamos para no dejar la orden cobrada en pantalla.
    if (!isPreviewOpen) {
      const pending = pendingPrintRef.current;
      pendingPrintRef.current = null;
      setCreatedInvoice(undefined);
      if (pending) {
        if (pending.sendToKitchen) {
          pending.sendToKitchen = false;
          void sendOrderToKitchen(pending.orderId).catch(() => {});
        }
        clearCart();
        if (pending.afterPath !== "/mesas") {
          resetDelivery();
        }
        navigate(pending.afterPath);
      }
    }
  }, [clearCart, isPreviewOpen, navigate, resetDelivery, sendOrderToKitchen]);

  const completeAndPrint = useCallback(
    async (pending: PendingPrint) => {
      const { orderId, invoiceNumber, invoiceResolution, isCash } = pending;
      setCreatedInvoice({
        invoiceNumber: invoiceNumber || `PED-${orderId.slice(-6).toUpperCase()}`,
        invoiceResolution,
      });

      if (pending.sendToKitchen) {
        await sendOrderToKitchen(orderId);
        pending.sendToKitchen = false;
      }

      const cashierPrinter = await printerDispatcherService.getCashierPrinter();

      if (isCash && !pending.drawerOpened) {
        pending.drawerOpened = true;
        void printerDispatcherService.openCashDrawer(cashierPrinter);
      }

      if (!pending.printed) {
        await printer.print({
          renderDelayMs: 500,
          settleDelayMs: 500,
          deviceName: cashierPrinter?.windowsDeviceName,
        });
        pending.printed = true;
      }

      pendingPrintRef.current = null;
      clearCart();
      closePreview();
      if (pending.afterPath !== "/mesas") {
        resetDelivery();
      }
      navigate(pending.afterPath);
    },
    [clearCart, closePreview, navigate, printer, resetDelivery, sendOrderToKitchen],
  );

  const handleFinalConfirm = useCallback(
    async (form: CheckoutFormValues) => {
      const isCash =
        form.payments?.some((payment) => payment.method === "EFECTIVO") ??
        form.paymentMethod === "EFECTIVO";

      await runExclusive(async () => {
        if (pendingPrintRef.current) {
          await completeAndPrint(pendingPrintRef.current);
          return;
        }

        if (tableId) {
          if (isCheckoutMode && activeOrder) {
            const invoice = await finalizeTableOrder(
              activeOrder.id,
              form,
            );
            if (!invoice?.invoiceNumber) {
              throw new Error("El backend no devolvió un número de factura.");
            }

            pendingPrintRef.current = {
              orderId: activeOrder.id,
              invoiceNumber: invoice.invoiceNumber,
              invoiceResolution: invoice.invoiceResolution,
              isCash,
              printed: false,
              sendToKitchen: false,
              drawerOpened: false,
              afterPath: "/mesas",
            };
            await completeAndPrint(pendingPrintRef.current);
            return;
          }

          await saveTableOrder(activeOrder?.id, tableId);
          clearCart();
          closePreview();
          navigate("/mesas");
          return;
        }

        const attemptKey = `checkout:attempt:${getApiBaseUrl()}:${username}`;
        const attemptOrderId = localStore.getItem(attemptKey) ??
          `ORD-${crypto.randomUUID()}`;
        localStore.setItem(attemptKey, attemptOrderId);

        let createdOrder: OrderCreationResult;
        try {
          createdOrder = await confirmInvoice({
            ...form,
            attemptOrderId,
            driverId: form.driverId || deliveryDriverId,
          });
        } catch (error) {
          if (
            error instanceof ApiClientError &&
            error.status === 409 &&
            error.code === "CHECKOUT_ATTEMPT_ALREADY_RECORDED" &&
            localStore.getItem(attemptKey) === attemptOrderId
          ) {
            localStore.removeItem(attemptKey);
          }
          throw error;
        }
        const isPendingDelivery = form.orderType === "delivery";
        if (!isPendingDelivery && !createdOrder.invoiceNumber) {
          throw new Error("El backend no devolvió un número de factura.");
        }
        if (localStore.getItem(attemptKey) === attemptOrderId) {
          localStore.removeItem(attemptKey);
        }
        pendingPrintRef.current = {
          ...createdOrder,
          isCash: isCash && !isPendingDelivery,
          printed: false,
          sendToKitchen: true,
          drawerOpened: false,
          afterPath: fromDeliveryPage ? "/delivery" : "/home",
        };

        await completeAndPrint(pendingPrintRef.current);
      });
    },
    [
      activeOrder,
      clearCart,
      closePreview,
      completeAndPrint,
      confirmInvoice,
      deliveryDriverId,
      finalizeTableOrder,
      fromDeliveryPage,
      isCheckoutMode,
      navigate,
      runExclusive,
      saveTableOrder,
      tableId,
      username,
    ],
  );

  return {
    createdInvoice,
    handleFinalConfirm,
  };
}
