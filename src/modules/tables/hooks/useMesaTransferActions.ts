import { useCallback } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { OrderCommands } from "../../orders";
import type {
  Mesa,
  TableSelectMode,
} from "../model/table.types";
import type { Order } from "../../orders";

interface UseMesaTransferActionsOptions {
  selectedMesaId: string | null;
  setSelectedMesaId: Dispatch<
    SetStateAction<string | null>
  >;
  activeOrder?: Order | null;
  mesas: Mesa[];
  refreshMesas(): Promise<void>;
  moveOrder: OrderCommands["moveOrder"];
  unirMesas: OrderCommands["unirMesas"];
  openTableSelect(mode: TableSelectMode): void;
}

export function useMesaTransferActions({
  selectedMesaId,
  setSelectedMesaId,
  activeOrder,
  mesas,
  refreshMesas,
  moveOrder,
  unirMesas,
  openTableSelect,
}: UseMesaTransferActionsOptions) {
  const handleUnirMesas = useCallback(() => {
    if (selectedMesaId) {
      openTableSelect("unir");
    }
  }, [openTableSelect, selectedMesaId]);

  const handleMoverPedido = useCallback(() => {
    if (selectedMesaId) {
      openTableSelect("mover");
    }
  }, [openTableSelect, selectedMesaId]);

  const handleTableSelectConfirm = useCallback(
    async (
      targetTableId: string | string[],
      mode: TableSelectMode,
      onDialogClose: () => void,
    ) => {
      if (!selectedMesaId) return;

      if (mode === "unir") {
        await unirMesas(selectedMesaId, targetTableId);
        await refreshMesas();
        onDialogClose();
        return;
      }

      const sourceTables: string[] = [];
      if (activeOrder) {
        if (activeOrder.tableId) {
          sourceTables.push(activeOrder.tableId);
        }
        if (activeOrder.linkedTables) {
          sourceTables.push(
            ...activeOrder.linkedTables,
          );
        }
      } else {
        sourceTables.push(selectedMesaId);
      }
      const uniqueSourceTables = Array.from(
        new Set(sourceTables),
      );

      let finalTarget = targetTableId;
      if (
        Array.isArray(targetTableId) &&
        targetTableId.length > uniqueSourceTables.length
      ) {
        finalTarget = targetTableId.slice(
          0,
          uniqueSourceTables.length,
        );
      }

      await moveOrder(selectedMesaId, finalTarget);

      const newTables = Array.isArray(finalTarget)
        ? finalTarget
        : [finalTarget];
      await refreshMesas();
      setSelectedMesaId(newTables[0]);
      onDialogClose();
    },
    [
      activeOrder,
      moveOrder,
      refreshMesas,
      selectedMesaId,
      setSelectedMesaId,
      unirMesas,
    ],
  );

  const getAvailableTables = useCallback(
    () =>
      mesas
        .filter(
          (mesa) =>
            mesa.estado === "disponible" &&
            mesa.id !== selectedMesaId,
        )
        .map((mesa) => ({
          id: mesa.id,
          label: `Planta ${mesa.floor} - Mesa ${
            mesa.id.split("-M")[1]
          }`,
        })),
    [mesas, selectedMesaId],
  );

  return {
    handleUnirMesas,
    handleMoverPedido,
    handleTableSelectConfirm,
    getAvailableTables,
  };
}
