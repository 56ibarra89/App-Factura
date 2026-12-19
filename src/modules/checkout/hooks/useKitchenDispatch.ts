import { useCallback, useState } from "react";
import { requiresKitchenPreparation, type OrderItem } from "../../orders";
import { logService } from "../../audit";
import { printerDispatcherService } from "../../devices";
import type { RunExclusiveAction } from "./useExclusiveAction";

interface UseKitchenDispatchOptions {
  tableId: string | null;
  activeOrderId?: string;
  cart: OrderItem[];
  username: string;
  role: string | null;
  saveTableOrder(orderId?: string, tableId?: string): Promise<unknown>;
  markAsSentToKitchenByTable(
    tableId: string,
  ): Promise<OrderItem[] | undefined> | OrderItem[] | undefined;
  setCart(items: OrderItem[]): void;
  runExclusive: RunExclusiveAction;
  onConflict?: (error: unknown) => boolean;
}

export function useKitchenDispatch({
  tableId,
  activeOrderId,
  cart,
  username,
  role,
  saveTableOrder,
  markAsSentToKitchenByTable,
  setCart,
  runExclusive,
  onConflict,
}: UseKitchenDispatchOptions) {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSuccessOpen, setIsSuccessOpen] = useState(false);
  const [printWarning, setPrintWarning] = useState<string | null>(null);
  const [pendingPrintJobId, setPendingPrintJobId] = useState<string | null>(
    null,
  );
  const [isRetryingPrint, setIsRetryingPrint] = useState(false);

  const requestDispatch = useCallback(() => {
    if (tableId) {
      setIsConfirmOpen(true);
    }
  }, [tableId]);

  const cancelDispatch = useCallback(() => {
    setIsConfirmOpen(false);
  }, []);

  const closeSuccess = useCallback(() => {
    setIsSuccessOpen(false);
  }, []);

  const closePrintWarning = useCallback(() => {
    setPrintWarning(null);
  }, []);

  const retryPendingPrint = useCallback(async () => {
    const jobIdToRetry =
      pendingPrintJobId ?? printerDispatcherService.getPendingJobs()[0]?.jobId;
    if (!jobIdToRetry) return;
    setIsRetryingPrint(true);
    try {
      const result =
        await printerDispatcherService.retryPendingComanda(jobIdToRetry);
      if (result.success) {
        setPrintWarning(null);
        setPendingPrintJobId(null);
        setIsSuccessOpen(true);
      } else {
        setPrintWarning(
          result.error ||
            "El pedido sigue en KDS, pero la impresora de cocina aún no responde.",
        );
      }
    } catch (error) {
      setPrintWarning(
        error instanceof Error
          ? error.message
          : "No se pudo reimprimir la comanda pendiente.",
      );
    } finally {
      setIsRetryingPrint(false);
    }
  }, [pendingPrintJobId]);

  const confirmDispatch = useCallback(async () => {
    if (!tableId) return;

    try {
      await runExclusive(async () => {
        const savedResult = await saveTableOrder(activeOrderId, tableId);
        const resolvedOrderId =
          typeof savedResult === "string"
            ? savedResult
            : (savedResult as { orderId?: string } | undefined)?.orderId ??
              activeOrderId;
        const syncedItems = await markAsSentToKitchenByTable(tableId);

        const sentAt = Date.now();
        setCart(
          syncedItems ??
            cart.map((item) => {
              if (!requiresKitchenPreparation(item)) {
                return {
                  ...item,
                  isSentToKitchen: false,
                  sentAt: undefined,
                  kitchenStatus: undefined,
                };
              }

              return {
                ...item,
                isSentToKitchen: true,
                sentAt: item.isSentToKitchen ? item.sentAt : sentAt,
                kitchenStatus: item.isSentToKitchen
                  ? item.kitchenStatus
                  : "pending",
              };
            }),
        );

        logService.log(
          username,
          role,
          "KITCHEN_DISPATCH",
          `Pedido enviado a cocina para Mesa ${tableId.split("-M")[1]}`,
        );

        const previousSentTimes = new Set(
          cart.filter((item) => item.isSentToKitchen).map((item) => item.sentAt),
        );
        const kitchenItems = syncedItems
          ? syncedItems.filter(
              (item) =>
                requiresKitchenPreparation(item) &&
                item.isSentToKitchen &&
                !previousSentTimes.has(item.sentAt),
            )
          : cart.filter(
              (item) => requiresKitchenPreparation(item) && !item.isSentToKitchen,
            );
        if (kitchenItems.length > 0) {
          try {
            const printResult =
              await printerDispatcherService.printKitchenComanda({
                orderId: resolvedOrderId,
                tableNumber: tableId
                  ? tableId.replace("T-", "").replace("-M", " ")
                  : undefined,
                orderType: "MESA",
                waiterOrCashier: username,
                items: kitchenItems.map((k) => ({
                  name: k.name,
                  quantity: k.quantity,
                  size: k.size,
                  note: k.note,
                  kitchenModifiers: k.kitchenModifiers,
                  extras: k.extras,
                  isCombo: k.isCombo,
                  comboSelections: k.comboSelections?.filter(
                    (selection) => selection.requiresPreparation !== false,
                  ),
                })),
                timestamp: sentAt,
              });
            if (!printResult.success) {
              setPendingPrintJobId(printResult.jobId ?? null);
              setPrintWarning(
                printResult.error ||
                  "Pedido registrado en pantalla KDS, pero no se pudo imprimir la comanda física.",
              );
              setIsSuccessOpen(false);
            } else {
              setPendingPrintJobId(null);
              setPrintWarning(null);
              setIsSuccessOpen(true);
            }
          } catch (error) {
            console.error("No se pudo imprimir la comanda de cocina", error);
            const pendingJobs = printerDispatcherService.getPendingJobs();
            const latestPending = pendingJobs[pendingJobs.length - 1];
            setPendingPrintJobId(latestPending?.jobId ?? null);
            setPrintWarning(
              error instanceof Error
                ? error.message
                : "Pedido registrado en pantalla KDS, pero falló la impresión física de la comanda.",
            );
            setIsSuccessOpen(false);
          }
        } else {
          setIsSuccessOpen(true);
        }

        setIsConfirmOpen(false);
      });
    } catch (error) {
      if (onConflict?.(error)) {
        setIsConfirmOpen(false);
        return;
      }
      console.error("No se pudo enviar el pedido a cocina", error);
      throw error;
    }
  }, [
    activeOrderId,
    cart,
    markAsSentToKitchenByTable,
    onConflict,
    role,
    runExclusive,
    saveTableOrder,
    setCart,
    tableId,
    username,
  ]);

  return {
    isConfirmOpen,
    isSuccessOpen,
    printWarning,
    pendingPrintJobId,
    isRetryingPrint,
    requestDispatch,
    cancelDispatch,
    closeSuccess,
    closePrintWarning,
    retryPendingPrint,
    confirmDispatch,
  };
}
