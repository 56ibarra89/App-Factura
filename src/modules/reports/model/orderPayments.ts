import { getOrderPaymentDetails } from "../../orders";
import type { OrderPaymentDetail } from "../../orders";
import type { OwnerOrderRecord } from "./ownerPortal.types";

/** Pagos de un pedido. Sin cobrar no hay ninguno, aunque los datos antiguos se lean como efectivo. */
export function getRecordedPayments(order: OwnerOrderRecord): OrderPaymentDetail[] {
  const wasCharged = order.status === "paid" || Boolean(order.paidAt || order.invoiceNumber || order.payments?.length);
  return wasCharged ? getOrderPaymentDetails(order) : [];
}
