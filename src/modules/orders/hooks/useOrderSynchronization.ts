import { useEffect } from "react";
import type { MutableRefObject } from "react";
import type { Order } from "../model/order.types";
import type { CurrentOrdersGateway } from "../api/ordersGateway";
import type { OrderPreferencesGateway } from "../api/orderPreferencesGateway";
import type { OrderStateUpdater } from "./useOrderStore";
import type {
  OrderRealtimeEvent,
  OrdersRealtimeGateway,
} from "../api/ordersRealtimeGateway";

const RECENT_LOCAL_ORDER_WINDOW_MS = 15_000;

function sanitizeLinkedTables(order: Order): Order {
  if (!order.tableId || !order.linkedTables?.includes(order.tableId)) {
    return order;
  }

  return {
    ...order,
    linkedTables: order.linkedTables.filter(
      (tableId) => tableId !== order.tableId,
    ),
  };
}

function getOrderVersionTimestamp(order: Order): number | null {
  if (!order.updatedAt) return null;
  const time = new Date(order.updatedAt).getTime();
  return Number.isFinite(time) ? time : null;
}

function isLocalOrderNewer(localOrder: Order, incomingOrder: Order): boolean {
  const localVersion = getOrderVersionTimestamp(localOrder);
  const incomingVersion = getOrderVersionTimestamp(incomingOrder);
  if (localVersion !== null && incomingVersion !== null) {
    return localVersion > incomingVersion;
  }
  return false;
}

function resolveSynchronizedTableState(
  localOrder: Order | undefined,
  incomingOrder: Order,
): Order {
  const sanitizedIncoming = sanitizeLinkedTables(incomingOrder);
  if (!localOrder) {
    return sanitizedIncoming;
  }

  // Solo conservar mesas locales si el payload entrante omitió por completo
  // la información de mesas (tanto linkedTables como tableId ausentes).
  // Si linkedTables viene como [] o con elementos, el servidor ya confirmó la
  // asignación real (incluyendo desvinculación o movimiento a una sola mesa).
  const hasExplicitTableState =
    incomingOrder.linkedTables !== undefined ||
    incomingOrder.tableId !== undefined;

  if (hasExplicitTableState) {
    if (
      Array.isArray(incomingOrder.linkedTables) &&
      incomingOrder.linkedTables.length === 0 &&
      incomingOrder.tableId === undefined
    ) {
      return {
        ...sanitizedIncoming,
        tableId: undefined,
        linkedTables: [],
      };
    }
    return sanitizedIncoming;
  }

  return sanitizeLinkedTables({
    ...sanitizedIncoming,
    tableId: localOrder.tableId,
    linkedTables: localOrder.linkedTables,
  });
}

export function reconcileOrders(
  currentOrders: readonly Order[],
  backendOrders: readonly Order[],
  hiddenOrderIds: readonly string[],
  now = Date.now(),
  ordersAtRequestStart?: ReadonlyMap<string, Order>,
): Order[] {
  const localOrderById = new Map(
    currentOrders.map((order) => [order.id, order] as const),
  );

  const mergedOrders = backendOrders.map((rawBackendOrder) => {
    const localOrder = localOrderById.get(rawBackendOrder.id);
    if (!localOrder) {
      return sanitizeLinkedTables(rawBackendOrder);
    }

    if (
      isLocalOrderNewer(localOrder, rawBackendOrder) ||
      (ordersAtRequestStart &&
        localOrder !== ordersAtRequestStart.get(localOrder.id) &&
        !isLocalOrderNewer(rawBackendOrder, localOrder))
    ) {
      return localOrder;
    }

    return resolveSynchronizedTableState(localOrder, rawBackendOrder);
  });

  const backendOrderIds = new Set(backendOrders.map((order) => order.id));
  const recentLocalOrders = currentOrders.filter(
    (order) =>
      !backendOrderIds.has(order.id) &&
      ((ordersAtRequestStart && order !== ordersAtRequestStart.get(order.id)) ||
        now - new Date(order.timestamp).getTime() < RECENT_LOCAL_ORDER_WINDOW_MS),
  );
  const hiddenIds = new Set(hiddenOrderIds);

  return [...mergedOrders, ...recentLocalOrders].filter(
    (order) => !hiddenIds.has(order.id),
  );
}

export function reconcileRealtimeOrder(
  currentOrders: readonly Order[],
  realtimeOrder: Order,
  hiddenOrderIds: readonly string[],
): Order[] {
  const hiddenIds = new Set(hiddenOrderIds);
  if (hiddenIds.has(realtimeOrder.id)) {
    return currentOrders.filter((order) => order.id !== realtimeOrder.id);
  }

  const localOrder = currentOrders.find(
    (order) => order.id === realtimeOrder.id,
  );

  if (localOrder && isLocalOrderNewer(localOrder, realtimeOrder)) {
    return [...currentOrders];
  }

  const mergedOrder = resolveSynchronizedTableState(localOrder, realtimeOrder);

  if (!localOrder) {
    return [mergedOrder, ...currentOrders];
  }

  return currentOrders.map((order) =>
    order.id === mergedOrder.id ? mergedOrder : order,
  );
}

interface UseOrderSynchronizationOptions {
  isLoggedIn: boolean;
  canReadHiddenOrders?: boolean;
  ordersRef: MutableRefObject<Order[]>;
  updateOrders: (updater: OrderStateUpdater) => void;
  gateway: CurrentOrdersGateway;
  preferencesGateway: OrderPreferencesGateway;
  realtimeGateway: OrdersRealtimeGateway;
  pollIntervalMs?: number;
}

export function useOrderSynchronization({
  isLoggedIn,
  canReadHiddenOrders = true,
  ordersRef,
  updateOrders,
  gateway,
  preferencesGateway,
  realtimeGateway,
  pollIntervalMs = 10_000,
}: UseOrderSynchronizationOptions): void {
  useEffect(() => {
    if (!isLoggedIn) {
      updateOrders(() => []);
      return;
    }

    let active = true;
    let loading = false;
    let reloadRequested = false;
    let preferencesWarningShown = false;
    let realtimeWarningShown = false;
    let hiddenOrderIds: string[] = [];
    let fallbackIntervalId: number | undefined;
    let pendingRealtimeOrders: Map<string, Order> | undefined;

    const loadOrders = async () => {
      if (loading) {
        reloadRequested = true;
        return;
      }
      loading = true;
      reloadRequested = false;
      const realtimeEntriesByOrderId = new Map<string, Order>();
      const ordersAtRequestStart = new Map(
        ordersRef.current.map((order) => [order.id, order] as const),
      );
      pendingRealtimeOrders = realtimeEntriesByOrderId;

      try {
        const hiddenOrderIdsPromise = canReadHiddenOrders
          ? preferencesGateway
              .getHiddenOrderIds()
              .catch(() => {
                if (!preferencesWarningShown) {
                  console.warn(
                    "Preferencias de órdenes ocultas no disponibles.",
                  );
                  preferencesWarningShown = true;
                }
                return hiddenOrderIds;
              })
          : Promise.resolve([] as string[]);
        const [backendOrders, loadedHiddenOrderIds] = await Promise.all([
          gateway.listCurrent(),
          hiddenOrderIdsPromise,
        ]);

        if (!active) return;
        hiddenOrderIds = loadedHiddenOrderIds;

        const effectiveOrders = new Map(
          backendOrders.map((order) => [order.id, order] as const),
        );
        for (const [id, realtimeOrder] of realtimeEntriesByOrderId) {
          const httpOrder = effectiveOrders.get(id);
          if (!httpOrder || !isLocalOrderNewer(httpOrder, realtimeOrder)) {
            effectiveOrders.set(id, realtimeOrder);
          }
        }

        updateOrders((current) =>
          reconcileOrders(
            current,
            [...effectiveOrders.values()],
            loadedHiddenOrderIds,
            Date.now(),
            ordersAtRequestStart,
          ),
        );
      } catch (error: unknown) {
        console.error("Failed to load orders from backend", error);
      } finally {
        pendingRealtimeOrders = undefined;
        loading = false;
        if (active && reloadRequested) {
          reloadRequested = false;
          void loadOrders();
        }
      }
    };

    const stopFallbackPolling = () => {
      if (fallbackIntervalId === undefined) return;
      window.clearInterval(fallbackIntervalId);
      fallbackIntervalId = undefined;
    };

    const startFallbackPolling = () => {
      if (!active || fallbackIntervalId !== undefined) return;
      void loadOrders();
      fallbackIntervalId = window.setInterval(
        () => void loadOrders(),
        pollIntervalMs,
      );
    };

    const handleRealtimeOrder = ({ order }: OrderRealtimeEvent) => {
      if (!active) return;
      const buffered = pendingRealtimeOrders?.get(order.id);
      if (
        pendingRealtimeOrders &&
        (!buffered || !isLocalOrderNewer(buffered, order))
      ) {
        pendingRealtimeOrders.set(
          order.id,
          resolveSynchronizedTableState(buffered, order),
        );
      }
      updateOrders((current) =>
        reconcileRealtimeOrder(current, order, hiddenOrderIds),
      );
    };

    const unsubscribe = realtimeGateway.subscribe({
      onOrderChanged: handleRealtimeOrder,
      onConnect: () => {
        realtimeWarningShown = false;
        stopFallbackPolling();
        void loadOrders();
      },
      onDisconnect: startFallbackPolling,
      onError: (error) => {
        if (!realtimeWarningShown) {
          console.warn(
            "Conexion de ordenes en tiempo real no disponible; usando polling temporal.",
            error.message,
          );
          realtimeWarningShown = true;
        }
        startFallbackPolling();
      },
    });

    void loadOrders();

    return () => {
      active = false;
      pendingRealtimeOrders?.clear();
      pendingRealtimeOrders = undefined;
      stopFallbackPolling();
      unsubscribe();
    };
  }, [
    canReadHiddenOrders,
    gateway,
    isLoggedIn,
    ordersRef,
    pollIntervalMs,
    preferencesGateway,
    realtimeGateway,
    updateOrders,
  ]);
}
