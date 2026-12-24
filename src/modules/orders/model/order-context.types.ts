import type { OrderItem, OrderPromotionSelection } from "./order.types";
import type {
  CreateOrderCommand,
  FinalizeOrderCommand,
  IssuedInvoice,
  OrderCreationResult,
  SplitCheckoutOrderCommand,
} from "./order-command.types";
import type { Order, OrderStatus } from "./order.types";

export interface OrderQueries {
  orders: Order[];
  getOrderByTable(tableId: string): Order | undefined;
}

export interface OrderCommands {
  addOrder(command: CreateOrderCommand): Promise<OrderCreationResult>;
  refreshOrders?(): Promise<Order[]>;
  updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    cancelReason?: string,
    adminPin?: string,
    sentAt?: number,
    kitchenId?: string,
    itemId?: number | string,
    cancelReasonId?: string,
    expectedUpdatedAt?: string,
  ): Promise<void>;
  removeOrder(orderId: string): void;
  clearHistory(): Promise<void>;
  updateOrderItems(
    orderId: string,
    items: OrderItem[],
    total: number,
    subTotal?: number,
    taxAmount?: number,
    discountAmount?: number,
    promotion?: OrderPromotionSelection,
    expectedUpdatedAt?: string,
  ): Promise<Order | void>;
  finalizeOrder(
    orderId: string,
    command: FinalizeOrderCommand,
  ): Promise<IssuedInvoice | void>;
  splitCheckoutOrder(
    parentOrderId: string,
    command: SplitCheckoutOrderCommand,
  ): Promise<IssuedInvoice | void>;
  markAsSentToKitchen(orderId: string): Promise<void>;
  markAsSentToKitchenByTable(tableId: string): Promise<OrderItem[] | undefined>;
  moveOrder(
    sourceTableId: string,
    destinationTableId: string | string[],
  ): Promise<void> | void;
  unirMesas(
    sourceTableId: string,
    destinationTableId: string | string[],
  ): Promise<void> | void;
  assignOrderWaiter(orderId: string, waiterId: string): Promise<void>;
}

export type OrderContextValue = OrderQueries & OrderCommands;
