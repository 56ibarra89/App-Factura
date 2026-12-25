import type {
  Order,
  OrderItem,
  OrderPromotionSelection,
  OrderType,
  PaymentMethod,
  OrderPaymentDetail,
} from "./order.types";

export interface SplitPaymentAmounts {
  efectivo: number;
  tarjeta: number;
  app?: number;
}

export interface OrderTotals {
  total: number;
  subTotal?: number;
  taxAmount?: number;
  discountAmount?: number;
}

export interface CreateOrderCommand
  extends OrderTotals, OrderPromotionSelection {
  id?: string;
  items: OrderItem[];
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerRuc?: string;
  orderType?: OrderType;
  customerAddress?: string;
  deliveryZoneId?: string;
  deliveryFeeOverrideReason?: string;
  tableId?: string;
  paymentMethod?: PaymentMethod;
  splitAmounts?: SplitPaymentAmounts;
  payments?: OrderPaymentDetail[];
  certificateSerials?: string[];
  driverId?: string;
  customerTendered?: number;
  isSentToKitchen?: boolean;
}

export type IssuedInvoice = Pick<Order, "invoiceNumber" | "invoiceResolution">;

export interface OrderCreationResult extends IssuedInvoice {
  orderId: string;
}

export interface SplitCheckoutOrderCommand extends FinalizeOrderCommand {
  mode: "items" | "equal" | "custom";
  accountName: string;
  items: OrderItem[];
  subAccountAmount?: number;
}

export interface FinalizeOrderCommand
  extends OrderTotals, OrderPromotionSelection {
  expectedUpdatedAt?: string;
  paymentMethod: PaymentMethod;
  splitAmounts?: SplitPaymentAmounts;
  payments?: OrderPaymentDetail[];
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerRuc?: string;
  orderType?: OrderType;
  customerAddress?: string;
  certificateSerials?: string[];
}
