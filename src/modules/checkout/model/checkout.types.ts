import type {
  OrderType,
  PaymentMethod,
  SplitPaymentAmounts,
  OrderPaymentDetail,
} from "../../orders";

export interface PackagingItem {
  name: string;
  price: number;
  quantity: number;
}

export interface CheckoutFormValues {
  attemptOrderId?: string;
  paymentMethod: PaymentMethod;
  splitAmounts?: SplitPaymentAmounts;
  payments: OrderPaymentDetail[];
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerRuc?: string;
  orderType: OrderType;
  customerAddress?: string;
  packagingItems: PackagingItem[];
  customerTendered?: number;
  driverId?: string;
  deliveryCost?: number;
  deliveryZoneId?: string;
  deliveryFeeOverrideReason?: string;
  deliveryZoneName?: string;
  deliveryDriverPayout?: number;
  isFreeDelivery?: boolean;
}
