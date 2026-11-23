import { useCallback } from "react";
import type {
  OrderCommands,
  OrderQueries,
} from "../../orders";
import type { MesaEstado } from "../model/table.types";

interface UseMesaOrderActionsOptions {
  selectedMesaId: string | null;
  selectedMesaStatus: MesaEstado | null;
  isTableBlocked(tableId: string): boolean;
  getOrderByTable: OrderQueries["getOrderByTable"];
  setTableStatus(
    tableId: string,
    status: MesaEstado,
  ): Promise<void>;
  updateOrderStatus: OrderCommands["updateOrderStatus"];
}

export function useMesaOrderActions({
  selectedMesaId,
  selectedMesaStatus,
  isTableBlocked,
  getOrderByTable,
  setTableStatus,
  updateOrderStatus,
}: UseMesaOrderActionsOptions) {
  const openOrderEditor = useCallback(() => {
    if (!selectedMesaId) return;

    window.location.hash = `/facturacion?tableId=${encodeURIComponent(selectedMesaId)}`;
  }, [selectedMesaId]);

  const handleToggleOccupancy = useCallback(async () => {
    if (!selectedMesaId) return;
    if (selectedMesaStatus === "reservado") {
      openOrderEditor();
      return;
    }

    if (isTableBlocked(selectedMesaId)) {
      window.alert(
        "No se puede liberar la mesa porque hay cuentas pendientes o pedidos sin entregar.",
      );
      return;
    }

    if (selectedMesaStatus === "ocupado") {
      const activeOrder =
        getOrderByTable(selectedMesaId);
      if (
        activeOrder &&
        (!activeOrder.items ||
          activeOrder.items.length === 0)
      ) {
        try {
          await updateOrderStatus(
            activeOrder.id,
            "cancelled",
            "Mesa liberada sin consumo",
            undefined,
            undefined,
            undefined,
            undefined,
            "error-comanda-mesero",
            activeOrder.updatedAt?.toISOString(),
          );
        } catch (error: unknown) {
          window.alert(
            error instanceof Error
              ? `No se pudo anular la orden vacía: ${error.message}`
              : "No se pudo anular la orden vacía. La mesa permanece ocupada.",
          );
          return;
        }
      }

      try {
        await setTableStatus(selectedMesaId, "disponible");
      } catch (error: unknown) {
        window.alert(
          error instanceof Error
            ? `No se pudo liberar la mesa: ${error.message}`
            : "No se pudo liberar la mesa. Inténtalo nuevamente.",
        );
      }
      return;
    }

    openOrderEditor();
    window.setTimeout(() => {
      void setTableStatus(selectedMesaId, "ocupado").catch(
        (error: unknown) => {
          console.error("Error ocupando mesa:", error);
          window.alert(
            error instanceof Error && error.message.trim().length > 0
              ? `No se pudo ocupar la mesa: ${error.message}`
              : "No se pudo ocupar la mesa.",
          );
        },
      );
    }, 0);
  }, [
    getOrderByTable,
    isTableBlocked,
    openOrderEditor,
    selectedMesaId,
    selectedMesaStatus,
    setTableStatus,
    updateOrderStatus,
  ]);

  return {
    handleEditOrder: openOrderEditor,
    handleToggleOccupancy,
  };
}
