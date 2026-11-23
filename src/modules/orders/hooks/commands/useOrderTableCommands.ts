import { useCallback } from "react";
import {
  createOrder,
  orderMutations,
} from "../../model/orderDomain";
import type {
  OrderCreationGateway,
  OrderTablesGateway,
  OrderWaiterGateway,
} from "../../api/ordersGateway";
import type { OrderCommands } from "../../model/order-context.types";
import type { Order } from "../../model/order.types";
import type { OrderStateUpdater } from "../useOrderStore";
import {
  shouldApplyOrderUpdateResponse,
  shouldRollbackOrderUpdate,
} from "../../model/orderCommandReconciliation";

interface UseOrderTableCommandsOptions {
  username: string | null;
  updateOrders(updater: OrderStateUpdater): void;
  creationGateway: OrderCreationGateway;
  tablesGateway: OrderTablesGateway;
  waiterGateway: OrderWaiterGateway;
}

const getTablesToSynchronize = (
  order: Order,
): string[] =>
  Array.from(
    new Set([
      ...(order.tableId ? [order.tableId] : []),
      ...(order.linkedTables ?? []),
    ]),
  );

export function useOrderTableCommands({
  username,
  updateOrders,
  creationGateway,
  tablesGateway,
  waiterGateway,
}: UseOrderTableCommandsOptions) {
  const persistTableAssignment = useCallback(
    async (optimistic: Order, previous?: Order) => {
      try {
        const result = await tablesGateway.updateTables(
          optimistic.id,
          getTablesToSynchronize(optimistic),
        );
        updateOrders((current) =>
          current.map((order) =>
            order.id === optimistic.id &&
            shouldApplyOrderUpdateResponse(order, optimistic, result)
              ? result
              : order,
          ),
        );
      } catch (error) {
        if (previous) {
          updateOrders((current) =>
            current.map((order) =>
              shouldRollbackOrderUpdate(order, optimistic) ? previous : order,
            ),
          );
        }
        throw error;
      }
    },
    [tablesGateway, updateOrders],
  );

  const moveOrder = useCallback<
    OrderCommands["moveOrder"]
  >(
    async (sourceTableId, destinationTableId) => {
      let modifiedOrder: Order | undefined;
      let previousOrder: Order | undefined;

      updateOrders((current) => {
        const result = orderMutations.moveOrder(
          current,
          sourceTableId,
          destinationTableId,
        );
        modifiedOrder = result.modified;
        if (modifiedOrder) {
          previousOrder = current.find(
            (order) => order.id === modifiedOrder?.id,
          );
        }
        return result.orders;
      });

      if (!modifiedOrder) throw new Error("La mesa de origen ya no tiene una orden activa.");
      await persistTableAssignment(modifiedOrder, previousOrder);
    },
    [persistTableAssignment, updateOrders],
  );

  const unirMesas = useCallback<
    OrderCommands["unirMesas"]
  >(
    async (sourceTableId, destinationTableId) => {
      let modifiedOrder: Order | undefined;
      let previousOrder: Order | undefined;
      let isNewOrder = false;

      updateOrders((current) => {
        const result = orderMutations.unirMesas(
          current,
          sourceTableId,
          destinationTableId,
        );
        let { modified } = result;
        let nextOrders = result.orders;

        if (modified) {
          previousOrder = current.find(
            (order) => order.id === modified?.id,
          );
        } else {
          modified = createOrder({
            items: [],
            total: 0,
            tableId: sourceTableId,
            username: username || "admin",
            orderType: "local",
          });
          modified.linkedTables = Array.isArray(
            destinationTableId,
          )
            ? destinationTableId
            : [destinationTableId];
          nextOrders = [modified, ...nextOrders];
          isNewOrder = true;
        }

        modifiedOrder = modified;
        return nextOrders;
      });

      if (!modifiedOrder) return;
      const targetOrder = modifiedOrder;
      if (isNewOrder) {
        try {
          const persistedOrder = await creationGateway.create(targetOrder);
          if (persistedOrder && typeof persistedOrder === "object") {
            updateOrders((current) =>
              current.map((order) =>
                  order.id === targetOrder.id &&
                  shouldApplyOrderUpdateResponse(order, targetOrder, persistedOrder)
                  ? {
                      ...order,
                      ...persistedOrder,
                    }
                  : order,
              ),
            );
          }
        } catch (error: unknown) {
          console.error(
            "Error creating linked table order",
            error,
          );
          updateOrders((current) =>
            current.filter(
                (order) => !shouldRollbackOrderUpdate(order, targetOrder),
            ),
          );
          throw error;
        }
        return;
      }

      await persistTableAssignment(targetOrder, previousOrder);
    },
    [
      creationGateway,
      persistTableAssignment,
      updateOrders,
      username,
    ],
  );

  const assignOrderWaiter = useCallback<
    OrderCommands["assignOrderWaiter"]
  >(
    async (orderId, waiterId) => {
      const updated = await waiterGateway.assignWaiter(orderId, waiterId);
      updateOrders((current) =>
        current.map((order) =>
          order.id === orderId
            ? {
                ...order,
                waiterId: updated.waiterId,
                waiterName: updated.waiterName,
                updatedAt: updated.updatedAt ?? order.updatedAt,
              }
            : order,
        ),
      );
    },
    [updateOrders, waiterGateway],
  );

  return {
    moveOrder,
    unirMesas,
    assignOrderWaiter,
  };
}
