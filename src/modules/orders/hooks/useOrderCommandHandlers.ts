import { useMemo } from "react";
import type { MutableRefObject } from "react";
import type { OrderPreferencesGateway } from "../api/orderPreferencesGateway";
import type {
  CurrentOrdersGateway,
  OrderCreationGateway,
  OrderFinalizationGateway,
  OrderItemsGateway,
  OrderStatusGateway,
  OrderTablesGateway,
  OrderWaiterGateway,
} from "../api/ordersGateway";
import type { OrderCommands } from "../model/order-context.types";
import type { Order } from "../model/order.types";
import { useOrderCollectionCommands } from "./commands/useOrderCollectionCommands";
import { useOrderContentCommands } from "./commands/useOrderContentCommands";
import { useOrderFinalizationCommand } from "./commands/useOrderFinalizationCommand";
import { useOrderStatusCommands } from "./commands/useOrderStatusCommands";
import { useOrderTableCommands } from "./commands/useOrderTableCommands";
import type { OrderStateUpdater } from "./useOrderStore";

interface UseOrderCommandHandlersOptions {
  username: string | null;
  canReadOrders?: boolean;
  ordersRef: MutableRefObject<Order[]>;
  updateOrders(updater: OrderStateUpdater): void;
  currentOrdersGateway?: CurrentOrdersGateway;
  creationGateway: OrderCreationGateway;
  statusGateway: OrderStatusGateway;
  itemsGateway: OrderItemsGateway;
  finalizationGateway: OrderFinalizationGateway;
  tablesGateway: OrderTablesGateway;
  waiterGateway: OrderWaiterGateway;
  preferencesGateway: OrderPreferencesGateway;
}

export function useOrderCommandHandlers({
  username,
  canReadOrders = true,
  ordersRef,
  updateOrders,
  currentOrdersGateway,
  creationGateway,
  statusGateway,
  itemsGateway,
  finalizationGateway,
  tablesGateway,
  waiterGateway,
  preferencesGateway,
}: UseOrderCommandHandlersOptions): OrderCommands {
  const collection = useOrderCollectionCommands({
    username,
    canReadOrders,
    ordersRef,
    updateOrders,
    gateway: creationGateway,
    currentOrdersGateway,
    preferencesGateway,
  });
  const status = useOrderStatusCommands({
    ordersRef,
    updateOrders,
    statusGateway,
    itemsGateway,
  });
  const content = useOrderContentCommands({
    ordersRef,
    updateOrders,
    gateway: itemsGateway,
  });
  const finalization = useOrderFinalizationCommand({
    ordersRef,
    updateOrders,
    itemsGateway,
    finalizationGateway,
  });
  const tables = useOrderTableCommands({
    username,
    updateOrders,
    creationGateway,
    tablesGateway,
    waiterGateway,
  });
  const {
    addOrder,
    refreshOrders,
    removeOrder,
    clearHistory,
  } = collection;
  const {
    updateOrderStatus,
    markAsSentToKitchen,
    markAsSentToKitchenByTable,
  } = status;
  const { updateOrderItems } = content;
  const { finalizeOrder, splitCheckoutOrder } = finalization;
  const { moveOrder, unirMesas, assignOrderWaiter } = tables;

  return useMemo(
    () => ({
      addOrder,
      refreshOrders,
      updateOrderStatus,
      removeOrder,
      clearHistory,
      updateOrderItems,
      finalizeOrder,
      splitCheckoutOrder,
      markAsSentToKitchen,
      markAsSentToKitchenByTable,
      moveOrder,
      unirMesas,
      assignOrderWaiter,
    }),
    [
      addOrder,
      assignOrderWaiter,
      clearHistory,
      finalizeOrder,
      splitCheckoutOrder,
      markAsSentToKitchen,
      markAsSentToKitchenByTable,
      moveOrder,
      refreshOrders,
      removeOrder,
      unirMesas,
      updateOrderItems,
      updateOrderStatus,
    ],
  );
}
