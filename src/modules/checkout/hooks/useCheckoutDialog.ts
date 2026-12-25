import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { customerRepository, type Customer } from "../../customers";
import { ApiClientError } from "../../../shared/api";
import type { CheckoutFormValues } from "../model/checkout.types";
import { isConflictHttpError } from "../model/tableOrderConflict";
import type { OrderItem, OrderType } from "../../orders";
import type { AppliedPromotion } from "../../promotions";
import { checkoutGateway, type CheckoutGateway } from "../api/checkoutGateway";
import {
  canSubmitCheckout,
  getCheckoutCustomerContact,
  getCheckoutCustomerProfileChanges,
  isCustomerNameMissingForRuc,
  normalizeCustomerRuc,
} from "../model/checkoutFormDomain";
import { buildSupplementalCartItems } from "../model/checkoutDomain";
import { calculateCartTotals, calculateDeliveryPromotionSubtotal } from "../model/cartTotals";
import { useCheckoutPayment } from "./useCheckoutPayment";
import { useCustomerDeliveryForm } from "./useCustomerDeliveryForm";
import { usePackagingSelection } from "./usePackagingSelection";
import { useGeneralSettings, useTaxConfig } from "../../settings";
import { PERMISSIONS, useAuth } from "../../auth";
import type { DeliveryZone } from "../../delivery";

interface UseCheckoutDialogOptions {
  open: boolean;
  items: OrderItem[];
  total: number;
  orderSubTotal?: number;
  promotion?: AppliedPromotion | null;
  fallbackDiscountAmount?: number;
  isTableMode: boolean;
  initialCustomer: Customer | null;
  initialPhone: string;
  initialAddress?: string;
  initialOrderType: OrderType;
  initialDriverId: string;
  initialDeliveryCost: number;
  initialDeliveryZone?: DeliveryZone | null;
  initialCustomerTendered?: number;
  isPrintRetry?: boolean;
  onConfirm: (values: CheckoutFormValues) => void | Promise<void>;
  gateway?: CheckoutGateway;
}

export function useCheckoutDialog({
  open,
  items,
  total,
  promotion,
  fallbackDiscountAmount,
  isTableMode,
  initialCustomer,
  initialPhone,
  initialAddress,
  initialOrderType,
  initialDriverId,
  initialDeliveryCost,
  initialDeliveryZone,
  initialCustomerTendered,
  isPrintRetry = false,
  onConfirm,
  gateway = checkoutGateway,
}: UseCheckoutDialogOptions) {
  const [toastOpen, setToastOpen] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [isConflictError, setIsConflictError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [deliveryOverride, setDeliveryOverride] = useState<{ amount: string; reason: string } | null>(null);
  const submissionLock = useRef(false);
  const [matchDialogOpen, setMatchDialogOpen] = useState(false);

  const { config } = useGeneralSettings();
  const { taxes, isExonerated } = useTaxConfig();
  const { hasPermission, role } = useAuth();
  const canOverrideDelivery = !isTableMode && (role === "admin" || role === "cajero_principal");
  const canReadCustomers = hasPermission(PERMISSIONS.CUSTOMERS_READ);
  const canManageCustomers = hasPermission(PERMISSIONS.CUSTOMERS_MANAGE) && (
    role === "admin" || role === "cajero" || role === "cajero_principal" || role === "despachador"
  );
  const exchangeRate = Number.isFinite(config.exchangeRate) && config.exchangeRate > 0 ? config.exchangeRate : 0;
  const deliveryPromotionSubtotal = useMemo(
    () => calculateDeliveryPromotionSubtotal(items, promotion, fallbackDiscountAmount),
    [items, promotion, fallbackDiscountAmount],
  );

  const customerDelivery = useCustomerDeliveryForm({
    open,
    initialCustomer,
    initialPhone,
    initialAddress,
    initialOrderType,
    initialDriverId,
    initialDeliveryCost,
    initialDeliveryZone,
    orderSubTotal: deliveryPromotionSubtotal,
    gateway,
  });
  const { name: customerName, phone: customerPhone, address: customerAddress } =
    getCheckoutCustomerContact(
      customerDelivery.customerName,
      customerDelivery.customerPhone,
      customerDelivery.customerAddress,
      customerDelivery.orderType,
    );
  const customerRuc = normalizeCustomerRuc(customerDelivery.customerRuc);
  const missingNameForRuc = isCustomerNameMissingForRuc(
    customerDelivery.customerRuc,
    customerDelivery.customerName,
  );
  const selectedCustomerId = customerDelivery.selectedCustomer?.id;
  const { phone: newProfilePhone, address: newProfileAddress } =
    getCheckoutCustomerProfileChanges(
      { phone: customerPhone, address: customerAddress },
      customerDelivery.savedPhones,
      customerDelivery.savedAddresses,
    );
  const canSaveCustomer = !isPrintRetry && !isTableMode && canManageCustomers && Boolean(
    selectedCustomerId ? newProfilePhone || newProfileAddress : customerName,
  );
  const manualDelivery = customerDelivery.orderType === "delivery" && canOverrideDelivery
    ? deliveryOverride
    : null;
  const isFreeDelivery = !manualDelivery && customerDelivery.isFreeDelivery;
  const deliveryCost = manualDelivery
    ? Number(manualDelivery.amount)
    : isFreeDelivery ? 0 : customerDelivery.deliveryCost;
  const hasManualDelivery = manualDelivery !== null;
  const validManualDelivery = !manualDelivery || (
    manualDelivery.amount.trim() !== "" &&
    Number.isFinite(deliveryCost) &&
    deliveryCost >= 0 &&
    Math.abs(deliveryCost * 100 - Math.round(deliveryCost * 100)) < 1e-7 &&
    Boolean(manualDelivery.reason.trim())
  );
  const packaging = usePackagingSelection({
    open,
    orderType: customerDelivery.orderType,
    gateway,
  });

  const costs = useMemo(
    () => {
      const supplementalItems = buildSupplementalCartItems(
      packaging.packagingItems,
      customerDelivery.orderType === "delivery"
        ? deliveryCost
        : undefined,
      customerDelivery.selectedZone?.name,
      customerDelivery.driverPayout,
      isFreeDelivery,
      hasManualDelivery,
    );
    const baseTotals = calculateCartTotals(
      items,
      taxes,
      isExonerated,
      promotion,
      fallbackDiscountAmount,
    );
    const finalTotals = calculateCartTotals(
      [...items, ...supplementalItems],
      taxes,
      isExonerated,
      promotion,
      fallbackDiscountAmount,
    );
    const deliveryCharge =
      customerDelivery.orderType === "delivery"
        ? deliveryCost
        : 0;

      return {
        deliveryCharge,
        extraCostsSubtotal: supplementalItems.reduce(
          (sum, item) => sum + item.price * item.quantity,
          0,
        ),
        extraCostsTax: Math.max(0, finalTotals.taxAmount - baseTotals.taxAmount),
        finalTotal: finalTotals.total,
        finalTotalSecondary: exchangeRate > 0 ? finalTotals.total / exchangeRate : 0,
      };
    },
    [
      deliveryCost,
      customerDelivery.driverPayout,
      isFreeDelivery,
      customerDelivery.orderType,
      customerDelivery.selectedZone?.name,
      hasManualDelivery,
      exchangeRate,
      fallbackDiscountAmount,
      isExonerated,
      items,
      packaging.packagingItems,
      promotion,
      taxes,
    ],
  );
  const payment = useCheckoutPayment({
    open,
    baseTotal: total,
    finalTotal: costs.finalTotal,
    exchangeRate,
    isTableMode,
    initialCustomerTendered,
  });

  const canConfirm = useMemo(
    () =>
      validManualDelivery && !missingNameForRuc && canSubmitCheckout({
        isPaymentValid: payment.isPaymentValid,
        orderType: customerDelivery.orderType,
        customerAddress: customerDelivery.customerAddress,
        selectedDriverId: customerDelivery.selectedDriverId,
        deliveryCost,
        isFreeDelivery,
        isManualDelivery: hasManualDelivery,
        hasAvailableDrivers: customerDelivery.drivers.length > 0,
        packagingIsConfigured: packaging.packagingConfig.length > 0,
        hasSelectedPackaging: packaging.packagingItems.length > 0,
      }),
    [
      customerDelivery.customerAddress,
      deliveryCost,
      customerDelivery.drivers.length,
      isFreeDelivery,
      hasManualDelivery,
      validManualDelivery,
      missingNameForRuc,
      customerDelivery.orderType,
      customerDelivery.selectedDriverId,
      packaging.packagingConfig.length,
      packaging.packagingItems.length,
      payment.isPaymentValid,
    ],
  );

  useEffect(() => {
    if (!open) return;
    setSubmitError("");
    setIsConflictError(false);
    setDeliveryOverride(null);
    setIsSubmitting(false);
    setIsSavingCustomer(false);
    setMatchDialogOpen(false);
  }, [open]);

  const executeFinalSubmission = useCallback(
    async () => {
      await onConfirm({
        paymentMethod: payment.paymentMethod,
        splitAmounts:
          payment.paymentMethod === "MIXTO" ? payment.splitAmounts : undefined,
        payments: payment.payments,
        customerId: selectedCustomerId,
        customerName,
        customerPhone,
        customerRuc,
        orderType: customerDelivery.orderType,
        customerAddress,
        packagingItems: packaging.packagingItems,
        customerTendered:
          payment.payments.some((detail) => detail.method === "EFECTIVO")
            ? Number(payment.receivedLocal || 0) +
                (payment.payments.some(
                  (detail) =>
                    detail.method === "EFECTIVO" && detail.currency === "USD",
                )
                  ? Number(payment.receivedSecondary || 0) * exchangeRate
                  : 0) ||
              payment.payments.find((detail) => detail.method === "EFECTIVO")
                ?.amount
            : undefined,
        driverId:
          customerDelivery.orderType === "delivery"
            ? customerDelivery.selectedDriverId
            : undefined,
        deliveryCost:
          customerDelivery.orderType === "delivery"
            ? deliveryCost
            : undefined,
        deliveryZoneId:
          customerDelivery.orderType === "delivery"
            ? customerDelivery.selectedZone?.id
            : undefined,
        deliveryFeeOverrideReason: manualDelivery?.reason.trim(),
        deliveryZoneName:
          customerDelivery.orderType === "delivery"
            ? customerDelivery.selectedZone?.name
            : undefined,
        deliveryDriverPayout:
          customerDelivery.orderType === "delivery"
            ? customerDelivery.driverPayout
            : undefined,
        isFreeDelivery:
          customerDelivery.orderType === "delivery"
            ? isFreeDelivery
            : false,
      });
    },
    [
      selectedCustomerId,
      customerAddress,
      customerName,
      customerPhone,
      customerRuc,
      deliveryCost,
      customerDelivery.orderType,
      customerDelivery.selectedDriverId,
      customerDelivery.selectedZone,
      customerDelivery.driverPayout,
      isFreeDelivery,
      manualDelivery,
      exchangeRate,
      onConfirm,
      packaging.packagingItems,
      payment.paymentMethod,
      payment.payments,
      payment.receivedLocal,
      payment.receivedSecondary,
      payment.splitAmounts,
    ],
  );

  const handleConfirm = useCallback(async () => {
    if (submissionLock.current) return;
    if (isPrintRetry) {
      submissionLock.current = true;
      setSubmitError("");
      setIsConflictError(false);
      setIsSubmitting(true);
      try {
        await executeFinalSubmission();
      } catch (error: unknown) {
        setIsConflictError(isConflictHttpError(error));
        setSubmitError(
          error instanceof Error
            ? error.message
            : "No se pudo reintentar la impresión. Inténtalo nuevamente.",
        );
      } finally {
        submissionLock.current = false;
        setIsSubmitting(false);
      }
      return;
    }

    if (!canConfirm) return;
    submissionLock.current = true;
    setIsSubmitting(true);
    setSubmitError("");
    setIsConflictError(false);
    try {
      await executeFinalSubmission();
    } catch (error: unknown) {
      setIsConflictError(isConflictHttpError(error));
      setSubmitError(
        error instanceof Error
          ? error.message
          : "No se pudo completar el cobro. Inténtalo nuevamente.",
      );
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  }, [canConfirm, executeFinalSubmission, isPrintRetry]);

  const { rememberSavedCustomer } = customerDelivery;
  const handleSaveCustomer = useCallback(async (createIndependent = false) => {
    if (!canSaveCustomer || !customerName || submissionLock.current) return;
    submissionLock.current = true;
    setIsSavingCustomer(true);
    setMatchDialogOpen(false);
    setSubmitError("");
    setIsConflictError(false);
    try {
      let savedCustomer: Customer;
      if (selectedCustomerId) {
        savedCustomer = await customerRepository.update({
          id: selectedCustomerId,
          phone: newProfilePhone,
          address: newProfileAddress,
        });
      } else if (createIndependent) {
        savedCustomer = await customerRepository.createCustomer(
          customerName, customerAddress, customerPhone,
        );
      } else {
        const saved = await customerRepository.upsertCustomer(
          customerName, customerAddress, customerPhone,
        );
        savedCustomer = saved.customer;
      }
      rememberSavedCustomer(savedCustomer);
      setToastOpen(true);
    } catch (error: unknown) {
      if (!selectedCustomerId && !createIndependent && error instanceof ApiClientError && error.status === 409) {
        setMatchDialogOpen(true);
        return;
      }
      setSubmitError(
        error instanceof Error ? error.message : "No se pudo guardar la ficha del cliente.",
      );
    } finally {
      submissionLock.current = false;
      setIsSavingCustomer(false);
    }
  }, [
    canSaveCustomer,
    customerAddress,
    customerName,
    customerPhone,
    newProfileAddress,
    newProfilePhone,
    rememberSavedCustomer,
    selectedCustomerId,
  ]);

  return {
    ...payment,
    ...customerDelivery,
    ...packaging,
    ...costs,
    config,
    exchangeRate,
    deliveryPromotionSubtotal,
    missingNameForRuc,
    deliveryCost,
    isFreeDelivery,
    hasManualDelivery,
    canOverrideDelivery,
    deliveryOverride,
    setDeliveryOverride,
    canConfirm,
    submitError,
    isConflictError,
    isSubmitting,
    isSavingCustomer,
    canReadCustomers,
    canSaveCustomer,
    newProfilePhone,
    toastOpen,
    setToastOpen,
    handleConfirm,
    matchDialogOpen,
    setMatchDialogOpen,
    handleSaveCustomer,
  };
}
