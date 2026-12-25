import {
  Order,
  OrderStatus,
  OrderType,
  PaymentMethod,
  KitchenStatus,
  SelectedComboOptionItem,
} from "../model/order.types";
import { apiClient } from "../../../shared/api";
import type { KitchenModifierSelection } from "../../settings";
import type { SplitCheckoutOrderCommand } from "../model/order-command.types";
import { runWithPersistentPaymentAttempt } from "../model/paymentAttemptTracker";

interface BackendExtra {
  name: string;
  price?: number | string;
}

interface BackendComboSelection
  extends Omit<SelectedComboOptionItem, "extraPrice" | "extras"> {
  extraPrice?: number;
  extras?: BackendExtra[];
}

interface BackendItem {
  id?: string | number;
  productId?: string;
  categoryId?: string;
  name: string;
  price?: number | string;
  size: string;
  quantity: number | string;
  extras: BackendExtra[];
  note?: string;
  kitchenModifiers?: KitchenModifierSelection[];
  giftQuantity?: number;
  giftReason?: string;
  isSentToKitchen?: boolean;
  sentAt?: string | Date;
  kitchenStatus?: string;
  kitchenId?: string;
  requiresPreparation?: boolean;
  isCombo?: boolean;
  comboSelections?: BackendComboSelection[];
}

const toKitchenModifierPayload = (
  modifiers?: KitchenModifierSelection[],
): KitchenModifierSelection[] | undefined =>
  modifiers?.map(({ id, label, kind }) => ({ id, label, kind }));

export interface BackendOrder {
  id: string;
  items: BackendItem[];
  subTotal?: number | string | null;
  discountAmount?: number | string | null;
  taxAmount?: number | string | null;
  total?: number | string;
  customerTendered?: number | string | null;
  deliveryChange?: number | string | null;
  kitchenReadyAt?: string | Date | null;
  deliveryStartedAt?: string | Date | null;
  deliveredAt?: string | Date | null;
  status: string;
  timestamp: string | Date;
  updatedAt?: string | Date;
  paidAt?: string | Date | null;
  parentOrderId?: string | null;
  splitAccountName?: string | null;
  splitMode?: "items" | "equal" | "custom" | null;
  customerSnapshotName?: string;
  customerPhone?: string;
  customerRuc?: string;
  customerId?: string;
  customer?: { id?: string; name?: string; phone?: string | null };
  orderType?: string;
  customerAddress?: string;
  driverId?: string;
  waiterId?: string;
  waiterSnapshotName?: string;
  promotionSource?: string;
  promotionCode?: string;
  cuponId?: number | null;
  discountId?: number | null;
  happyHourId?: number | null;
  linkedTables?: string[];
  payments?: {
    method: string;
    amount: number | string;
    cashierId?: string;
    cashierSnapshotName?: string;
    reference?: string;
    methodConfigId?: string;
    methodSnapshotName?: string;
    methodType?: string;
    currency?: string;
    originalAmount?: number | string;
    exchangeRate?: number | string;
    commissionRate?: number | string;
    commissionAmount?: number | string;
  }[];
  cashierSnapshotName?: string;
  isSentToKitchen?: boolean;
  packagingRequested?: boolean;
  invoice?: { invoiceNumber: string; resolutionNumber?: string };
  invoiceNumber?: string;
  certificateSerials?: string[] | null;
  cancelReason?: string | null;
  cancellationReasonLabel?: string | null;
  cancelledAt?: string | Date | null;
}

export function mapBackendOrderToFrontend(backendOrder: BackendOrder): Order {
  const hasMultiplePayments =
    backendOrder.payments && backendOrder.payments.length > 1;
  const rawPaymentMethod =
    backendOrder.payments && backendOrder.payments.length > 0
      ? backendOrder.payments[0].method.toUpperCase()
      : undefined;

  return {
    id: backendOrder.id,
    items: backendOrder.items.map((i: BackendItem) => ({
      id: i.id ? Number(i.id) : undefined,
      productId: i.productId,
      categoryId: i.categoryId,
      name: i.name,
      price: Number(i.price ?? 0),
      size: i.size.toLowerCase(),
      quantity: Number(i.quantity),
      extras: (i.extras || []).map((e: BackendExtra) => ({
        name: e.name,
        price: Number(e.price ?? 0),
      })),
      note: i.note,
      kitchenModifiers: toKitchenModifierPayload(i.kitchenModifiers),
      giftQuantity: i.giftQuantity,
      giftReason: i.giftReason,
      isSentToKitchen: i.isSentToKitchen,
      sentAt: i.sentAt ? new Date(i.sentAt).getTime() : undefined,
      kitchenStatus: i.kitchenStatus
        ? (i.kitchenStatus.toLowerCase() as KitchenStatus)
        : undefined,
      kitchenId: i.kitchenId,
      requiresPreparation: i.requiresPreparation,
      isCombo: Boolean(i.isCombo),
      comboSelections: i.comboSelections?.map((selection) => ({
        ...selection,
        extraPrice: Number(selection.extraPrice ?? 0),
        extras: selection.extras?.map((extra) => ({
          name: extra.name,
          price: Number(extra.price ?? 0),
        })),
      })),
    })),
    subTotal:
      backendOrder.subTotal !== null && backendOrder.subTotal !== undefined
        ? Number(backendOrder.subTotal)
        : undefined,
    discountAmount:
      backendOrder.discountAmount !== null &&
      backendOrder.discountAmount !== undefined
        ? Number(backendOrder.discountAmount)
        : undefined,
    taxAmount:
      backendOrder.taxAmount !== null && backendOrder.taxAmount !== undefined
        ? Number(backendOrder.taxAmount)
        : undefined,
    total: Number(backendOrder.total ?? 0),
    packagingRequested: backendOrder.packagingRequested,
    customerTendered:
      backendOrder.customerTendered !== null &&
      backendOrder.customerTendered !== undefined
        ? Number(backendOrder.customerTendered)
        : undefined,
    deliveryChange:
      backendOrder.deliveryChange !== null &&
      backendOrder.deliveryChange !== undefined
        ? Number(backendOrder.deliveryChange)
        : undefined,
    kitchenReadyAt: backendOrder.kitchenReadyAt
      ? new Date(backendOrder.kitchenReadyAt)
      : undefined,
    deliveryStartedAt: backendOrder.deliveryStartedAt
      ? new Date(backendOrder.deliveryStartedAt)
      : undefined,
    deliveredAt: backendOrder.deliveredAt
      ? new Date(backendOrder.deliveredAt)
      : undefined,
    status: backendOrder.status.toLowerCase() as OrderStatus,
    timestamp: new Date(backendOrder.timestamp),
    updatedAt: backendOrder.updatedAt
      ? new Date(backendOrder.updatedAt)
      : undefined,
    paidAt: backendOrder.paidAt ? new Date(backendOrder.paidAt) : undefined,
    parentOrderId: backendOrder.parentOrderId ?? undefined,
    splitAccountName: backendOrder.splitAccountName ?? undefined,
    splitMode: backendOrder.splitMode ?? undefined,
    customerName:
      backendOrder.customerSnapshotName ||
      backendOrder.customer?.name ||
      undefined,
    customerPhone:
      backendOrder.customerPhone || backendOrder.customer?.phone || undefined,
    customerRuc: backendOrder.customerRuc || undefined,
    customerId:
      backendOrder.customerId || backendOrder.customer?.id || undefined,
    orderType: backendOrder.orderType
      ? (backendOrder.orderType.toLowerCase() as OrderType)
      : undefined,
    customerAddress: backendOrder.customerAddress || undefined,
    driverId: backendOrder.driverId || undefined,
    waiterId: backendOrder.waiterId || undefined,
    waiterName: backendOrder.waiterSnapshotName || undefined,
    promotionSource: backendOrder.promotionSource
      ? (backendOrder.promotionSource as Order["promotionSource"])
      : undefined,
    promotionCode: backendOrder.promotionCode || undefined,
    couponId: backendOrder.cuponId ?? undefined,
    discountId: backendOrder.discountId ?? undefined,
    happyHourId: backendOrder.happyHourId ?? undefined,
    certificateSerials: Array.isArray(backendOrder.certificateSerials)
      ? backendOrder.certificateSerials
      : undefined,
    tableId:
      backendOrder.linkedTables && backendOrder.linkedTables.length > 0
        ? backendOrder.linkedTables[0]
        : undefined,
    linkedTables:
      backendOrder.linkedTables && backendOrder.linkedTables.length > 0
        ? backendOrder.linkedTables.filter(
            (id) => id !== backendOrder.linkedTables?.[0],
          )
        : backendOrder.linkedTables,
    splitAmounts: hasMultiplePayments
      ? {
          efectivo: (backendOrder.payments ?? [])
            .filter((p) => p.method.toUpperCase() === "EFECTIVO")
            .reduce((sum, p) => sum + Number(p.amount), 0),
          tarjeta: (backendOrder.payments ?? [])
            .filter((p) => p.method.toUpperCase() === "TARJETA")
            .reduce((sum, p) => sum + Number(p.amount), 0),
          app: (backendOrder.payments ?? [])
            .filter((p) => p.method.toUpperCase() === "APP")
            .reduce((sum, p) => sum + Number(p.amount), 0),
        }
      : undefined,
    payments: backendOrder.payments?.map((p) => ({
      method: p.method.toUpperCase() as "EFECTIVO" | "TARJETA" | "APP",
      amount: Number(p.amount),
      cashierSnapshotName: p.cashierSnapshotName,
      reference: p.reference,
      methodConfigId: p.methodConfigId,
      methodSnapshotName: p.methodSnapshotName,
      methodType: p.methodType,
      currency: p.currency,
      originalAmount:
        p.originalAmount === undefined ? undefined : Number(p.originalAmount),
      exchangeRate:
        p.exchangeRate === undefined ? undefined : Number(p.exchangeRate),
      commissionRate:
        p.commissionRate === undefined ? undefined : Number(p.commissionRate),
      commissionAmount:
        p.commissionAmount === undefined
          ? undefined
          : Number(p.commissionAmount),
    })),
    paymentMethod: (hasMultiplePayments ? "MIXTO" : rawPaymentMethod) as
      PaymentMethod | undefined,
    cashierName: backendOrder.cashierSnapshotName || undefined,
    isSentToKitchen: backendOrder.isSentToKitchen,
    invoiceNumber:
      backendOrder.invoice?.invoiceNumber ||
      backendOrder.invoiceNumber ||
      undefined,
    invoiceResolution: backendOrder.invoice?.resolutionNumber || undefined,
    cancelReason: backendOrder.cancelReason || undefined,
    cancellationReasonLabel: backendOrder.cancellationReasonLabel || undefined,
    cancelledAt: backendOrder.cancelledAt
      ? new Date(backendOrder.cancelledAt)
      : undefined,
  };
}

export async function fetchOrdersFromBackend(): Promise<Order[]> {
  const data = await apiClient("/orders?scope=todayOrActive");
  return data.map(mapBackendOrderToFrontend);
}

export async function fetchOrderById(orderId: string): Promise<Order> {
  const data: BackendOrder = await apiClient(`/orders/${orderId}`);
  return mapBackendOrderToFrontend(data);
}

export async function fetchOrderHistory(query: {
  startDate: Date;
  endDate: Date;
  page: number;
  pageSize: number;
  search?: string;
  paymentMethodId?: string;
  view?: "all" | "invoices";
  statuses?: OrderStatus[];
}): Promise<{
  items: Order[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  paymentMethodOptions: Array<{ id: string; name: string }>;
}> {
  const params = new URLSearchParams({
    startDate: query.startDate.toISOString(),
    endDate: query.endDate.toISOString(),
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.paymentMethodId && query.paymentMethodId !== "ALL") {
    params.set("paymentMethodId", query.paymentMethodId);
  }
  if (query.view) params.set("view", query.view);
  if (query.statuses?.length) {
    params.set("statuses", query.statuses.join(","));
  }

  const response: {
    items: BackendOrder[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    paymentMethodOptions: Array<{ id: string; name: string }>;
  } = await apiClient(`/orders/history?${params.toString()}`);
  return {
    ...response,
    items: response.items.map(mapBackendOrderToFrontend),
  };
}

export async function syncAddOrderToBackend(order: Order): Promise<Order> {
  const payload = {
    id: order.id,
    items: order.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      price: i.price,
      size: i.size.toLowerCase() === "unico" ? "único" : i.size.toLowerCase(),
      quantity: i.quantity,
      extras: i.extras
        ? i.extras.map((e) => ({ name: e.name, price: e.price }))
        : [],
      note: i.note,
      kitchenModifiers: toKitchenModifierPayload(i.kitchenModifiers),
      giftQuantity: i.giftQuantity || 0,
      giftReason: i.giftReason,
      isSentToKitchen: !!i.isSentToKitchen,
      sentAt: i.sentAt ? new Date(i.sentAt).getTime() : undefined,
      kitchenStatus: i.kitchenStatus,
      kitchenId: i.kitchenId,
      isCombo: Boolean(i.isCombo),
      comboSelections: i.comboSelections || undefined,
    })),
    total: order.total,
    subTotal: order.subTotal,
    taxAmount: order.taxAmount,
    discountAmount: order.discountAmount,
    status: order.status.toLowerCase(),
    customerId: order.customerId,
    customerSnapshotName: order.customerName,
    customerPhone: order.customerPhone,
    customerRuc: order.customerRuc,
    orderType: order.orderType ? order.orderType.toLowerCase() : undefined,
    customerAddress: order.customerAddress,
    deliveryZoneId: order.deliveryZoneId,
    deliveryFeeOverrideReason: order.deliveryFeeOverrideReason,
    driverId: order.driverId,
    customerTendered: order.customerTendered,
    deliveryChange: order.deliveryChange,
    promotionCode: order.promotionCode,
    cuponId: order.couponId,
    promotionSource: order.promotionSource,
    discountId: order.discountId,
    happyHourId: order.happyHourId,
    certificateSerials: order.certificateSerials,
    isSentToKitchen: order.isSentToKitchen,
    linkedTables:
      order.linkedTables && order.linkedTables.length > 0
        ? Array.from(
            new Set([
              ...(order.tableId ? [order.tableId] : []),
              ...order.linkedTables,
            ]),
          )
        : order.tableId
          ? [order.tableId]
          : undefined,
    payments: order.payments?.length
      ? order.payments
      : order.paymentMethod
        ? order.paymentMethod === "MIXTO" && order.splitAmounts
          ? [
              { method: "EFECTIVO", amount: order.splitAmounts.efectivo || 0 },
              { method: "TARJETA", amount: order.splitAmounts.tarjeta || 0 },
              { method: "APP", amount: order.splitAmounts.app || 0 },
            ].filter((p) => p.amount > 0)
          : [
              {
                method: order.paymentMethod.toUpperCase(),
                amount: order.total,
              },
            ]
        : undefined,
  };

  const isImmediatePaidSale =
    order.orderType !== "delivery" &&
    (order.status.toLowerCase() === "paid" ||
      Boolean(payload.payments && payload.payments.length > 0));

  if (isImmediatePaidSale) {
    return runWithPersistentPaymentAttempt(
      {
        operation: "CREATE_PAID",
        targetOrderId: order.id || "quick-sale",
        payments: payload.payments,
        itemsCount: payload.items.length,
      },
      async (paymentAttemptId) => {
        const response = await apiClient("/orders", {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            paymentAttemptId,
          }),
        });
        return mapBackendOrderToFrontend(response);
      },
    );
  }

  const response = await apiClient("/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return mapBackendOrderToFrontend(response);
}

export async function syncUpdateOrderStatus(
  orderId: string,
  status: OrderStatus,
  cancelReason?: string,
  adminPin?: string,
  sentAt?: number,
  kitchenId?: string,
  itemId?: number | string,
  cancelReasonId?: string,
  expectedUpdatedAt?: string,
): Promise<Order | undefined> {
  const response = await apiClient(`/orders/${orderId}/status`, {
    method: "PATCH",
    body: JSON.stringify({
      status: status.toLowerCase(),
      ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
      ...(sentAt ? { sentAt } : {}),
      ...(kitchenId ? { kitchenId } : {}),
      ...(typeof itemId === "number" ? { itemId } : {}),
      ...(adminPin ? { adminPin } : {}),
      ...(cancelReason ? { cancelReason } : {}),
      ...(cancelReasonId ? { cancelReasonId } : {}),
    }),
  });
  return response && typeof response === "object"
    ? mapBackendOrderToFrontend(response)
    : undefined;
}

export async function syncStartDelivery(orderId: string): Promise<void> {
  await apiClient(`/orders/${orderId}/start-delivery`, {
    method: "PATCH",
  });
}

export async function syncUpdateOrderItems(order: Order) {
  const response = await apiClient(`/orders/${order.id}/items`, {
    method: "PATCH",
    body: JSON.stringify({
      expectedUpdatedAt: order.updatedAt?.toISOString(),
      items: order.items.map((i) => ({
        ...(typeof i.id === "number" ? { id: i.id } : {}),
        productId: i.productId,
        name: i.name,
        price: i.price,
        size: i.size.toLowerCase() === "unico" ? "único" : i.size.toLowerCase(),
        quantity: i.quantity,
        extras: i.extras
          ? i.extras.map((e) => ({ name: e.name, price: e.price }))
          : [],
        note: i.note,
        kitchenModifiers: toKitchenModifierPayload(i.kitchenModifiers),
        giftQuantity: i.giftQuantity || 0,
        giftReason: i.giftReason,
        isSentToKitchen: !!i.isSentToKitchen,
        sentAt: i.sentAt ? new Date(i.sentAt).getTime() : undefined,
        kitchenStatus: i.kitchenStatus,
        kitchenId: i.kitchenId,
        isCombo: Boolean(i.isCombo),
        comboSelections: i.comboSelections || undefined,
      })),
      total: order.total,
      subTotal: order.subTotal,
      taxAmount: order.taxAmount,
      discountAmount: order.discountAmount,
      promotionSource: order.promotionSource,
      promotionCode: order.promotionCode,
      cuponId: order.couponId,
      discountId: order.discountId,
      happyHourId: order.happyHourId,
      isSentToKitchen: order.isSentToKitchen,
      certificateSerials: order.certificateSerials,
    }),
  });
  return mapBackendOrderToFrontend(response);
}

export async function syncFinalizeOrder(order: Order): Promise<Order> {
  const paymentsPayload = order.payments?.length
    ? order.payments
    : order.paymentMethod === "MIXTO" && order.splitAmounts
      ? [
          { method: "EFECTIVO", amount: order.splitAmounts.efectivo || 0 },
          { method: "TARJETA", amount: order.splitAmounts.tarjeta || 0 },
          { method: "APP", amount: order.splitAmounts.app || 0 },
        ].filter((p) => p.amount > 0)
      : [
          {
            method: order.paymentMethod?.toUpperCase() || "EFECTIVO",
            amount: order.total,
          },
        ];

  return runWithPersistentPaymentAttempt(
    {
      operation: "FINALIZE",
      targetOrderId: order.id,
      payments: paymentsPayload,
    },
    async (paymentAttemptId) => {
      const response = await apiClient(`/orders/${order.id}/finalize`, {
        method: "PATCH",
        body: JSON.stringify({
          paymentAttemptId,
          expectedUpdatedAt: order.updatedAt?.toISOString(),
          payments: paymentsPayload,
          customerId: order.customerId,
          customerSnapshotName: order.customerName,
          customerPhone: order.customerPhone,
          customerRuc: order.customerRuc,
          orderType: order.orderType?.toLowerCase(),
          customerAddress: order.customerAddress,
          subTotal: order.subTotal,
          taxAmount: order.taxAmount,
          discountAmount: order.discountAmount,
          finalTotal: order.total,
          promotionCode: order.promotionCode,
          cuponId: order.couponId,
          promotionSource: order.promotionSource,
          discountId: order.discountId,
          happyHourId: order.happyHourId,
          certificateSerials: order.certificateSerials,
        }),
      });
      return mapBackendOrderToFrontend(response);
    },
  );
}

export async function syncSplitCheckoutOrder(
  parentOrderId: string,
  command: SplitCheckoutOrderCommand,
): Promise<{ paidOrder: Order; parentOrder: Order }> {
  const paymentsPayload = command.payments?.length
    ? command.payments
    : command.paymentMethod === "MIXTO" && command.splitAmounts
      ? [
          { method: "EFECTIVO", amount: command.splitAmounts.efectivo || 0 },
          { method: "TARJETA", amount: command.splitAmounts.tarjeta || 0 },
          { method: "APP", amount: command.splitAmounts.app || 0 },
        ].filter((p) => p.amount > 0)
      : [
          {
            method: command.paymentMethod?.toUpperCase() || "EFECTIVO",
            amount: command.total,
          },
        ];

  return runWithPersistentPaymentAttempt(
    {
      operation: "SPLIT_CHECKOUT",
      targetOrderId: `${parentOrderId}:${command.mode}:${command.accountName}`,
      payments: paymentsPayload,
      mode: command.mode,
      accountName: command.accountName,
      subAccountAmount: command.subAccountAmount,
      itemsCount: command.items.length,
    },
    async (paymentAttemptId) => {
      const response: { paidOrder: BackendOrder; parentOrder: BackendOrder } =
        await apiClient(`/orders/${parentOrderId}/split-checkout`, {
          method: "POST",
          body: JSON.stringify({
            paymentAttemptId,
            expectedUpdatedAt: command.expectedUpdatedAt,
            mode: command.mode,
            accountName: command.accountName,
            subAccountAmount: command.subAccountAmount,
            items: command.items.map((i) => ({
              ...(typeof i.id === "number" ? { id: i.id } : {}),
              productId: i.productId,
              name: i.name,
              price: i.price,
              size:
                i.size.toLowerCase() === "unico"
                  ? "único"
                  : i.size.toLowerCase(),
              quantity: i.quantity,
              extras: i.extras
                ? i.extras.map((e) => ({ name: e.name, price: e.price }))
                : [],
              note: i.note,
              kitchenModifiers: toKitchenModifierPayload(i.kitchenModifiers),
              giftQuantity: i.giftQuantity || 0,
              giftReason: i.giftReason,
              isSentToKitchen: !!i.isSentToKitchen,
              sentAt: i.sentAt ? new Date(i.sentAt).getTime() : undefined,
              kitchenStatus: i.kitchenStatus,
              kitchenId: i.kitchenId,
              isCombo: Boolean(i.isCombo),
              comboSelections: i.comboSelections || undefined,
            })),
            payments: paymentsPayload,
            customerId: command.customerId,
            customerSnapshotName: command.customerName,
            customerPhone: command.customerPhone,
            customerRuc: command.customerRuc,
            orderType: command.orderType?.toLowerCase(),
            customerAddress: command.customerAddress,
            subTotal: command.subTotal,
            taxAmount: command.taxAmount,
            discountAmount: command.discountAmount,
            finalTotal: command.total,
            promotionCode: command.promotionCode,
            cuponId: command.couponId,
            promotionSource: command.promotionSource,
            discountId: command.discountId,
            happyHourId: command.happyHourId,
            certificateSerials: command.certificateSerials,
          }),
        });

      return {
        paidOrder: mapBackendOrderToFrontend(response.paidOrder),
        parentOrder: mapBackendOrderToFrontend(response.parentOrder),
      };
    },
  );
}

export async function syncUpdateTables(
  orderId: string,
  linkedTables: string[],
) {
  const response = await apiClient(`/orders/${orderId}/tables`, {
    method: "PATCH",
    body: JSON.stringify({ tableIds: linkedTables }),
  });
  return mapBackendOrderToFrontend(response);
}

export async function syncAssignOrderWaiter(
  orderId: string,
  waiterId: string,
): Promise<Order> {
  const response = await apiClient(`/orders/${orderId}/waiter`, {
    method: "PATCH",
    body: JSON.stringify({ waiterId }),
  });
  return mapBackendOrderToFrontend(response);
}
