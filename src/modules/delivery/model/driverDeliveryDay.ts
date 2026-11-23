import { getBusinessDateString } from "../../../shared/format";
import type { Order } from "../../orders";

export function isDeliveryVisibleOnDate(order: Order, businessDate: string): boolean {
  if (order.orderType !== "delivery" || order.status === "cancelled") return false;
  if (order.status !== "paid") return true;

  const paymentDate = order.paidAt ?? order.timestamp;
  return Number.isFinite(paymentDate.getTime()) &&
    getBusinessDateString(paymentDate) === businessDate;
}
