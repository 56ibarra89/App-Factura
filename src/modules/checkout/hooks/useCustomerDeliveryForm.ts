import { useCallback, useEffect, useMemo, useState } from "react";
import type { Customer } from "../../customers";
import type { OrderType } from "../../orders";
import type {
  CheckoutGateway,
  DeliveryDriverStats,
} from "../api/checkoutGateway";
import {
  useDeliveryRules,
  type DeliveryDriver,
  type DeliveryZone,
} from "../../delivery";

interface UseCustomerDeliveryFormOptions {
  open: boolean;
  initialCustomer: Customer | null;
  initialPhone: string;
  initialAddress?: string;
  initialOrderType: OrderType;
  initialDriverId: string;
  initialDeliveryCost: number;
  initialDeliveryZone?: DeliveryZone | null;
  orderSubTotal?: number;
  gateway: CheckoutGateway;
}

function getPreferredOrRecentPhone(customer: Customer | null): string {
  if (!customer) return "";
  const defaultPhone = customer.phones?.find((phone) => phone.isDefault);
  if (defaultPhone) return defaultPhone.phone;
  if (customer.phone) return customer.phone;
  if (customer.phones?.length) {
    return [...customer.phones].sort(
      (a, b) =>
        new Date(b.lastUsed).getTime() - new Date(a.lastUsed).getTime(),
    )[0].phone;
  }
  return "";
}

function getPreferredOrRecentAddress(customer: Customer | null): string {
  if (!customer?.addresses?.length) return "";

  const defaultAddr = customer.addresses.find((a) => a.isDefault);
  if (defaultAddr) return defaultAddr.address;

  return [...customer.addresses].sort(
    (a, b) =>
      new Date(b.lastUsed).getTime() - new Date(a.lastUsed).getTime(),
  )[0].address;
}

export function useCustomerDeliveryForm({
  open,
  initialCustomer,
  initialPhone,
  initialAddress,
  initialOrderType,
  initialDriverId,
  initialDeliveryCost,
  initialDeliveryZone,
  orderSubTotal,
  gateway,
}: UseCustomerDeliveryFormOptions) {
  const { rules: deliveryRules, loading: loadingDeliveryRules, activeZones, calculateFee } = useDeliveryRules();
  const useZonePricing = deliveryRules.useZonePricing === true;
  const [selectedZone, setSelectedZone] = useState<DeliveryZone | null>(
    initialDeliveryZone ?? null,
  );
  const [customerName, setCustomerName] = useState(
    initialCustomer?.name ?? "",
  );
  const [customerPhone, setCustomerPhone] = useState(
    initialPhone || getPreferredOrRecentPhone(initialCustomer),
  );
  const [customerRuc, setCustomerRuc] = useState("");
  const [orderType, setOrderType] = useState<OrderType>(initialOrderType);
  const [customerAddress, setCustomerAddress] = useState(
    initialAddress || getPreferredOrRecentAddress(initialCustomer),
  );
  const [selectedDriverId, setSelectedDriverId] =
    useState<string>(initialDriverId);
  const [deliveryCost, setDeliveryCost] = useState<number>(
    initialDeliveryCost,
  );
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    initialCustomer,
  );
  const handleCustomerNameChange = useCallback(
    (nextName: string) => {
      setCustomerName(nextName);
      if (
        selectedCustomer &&
        selectedCustomer.name.trim().toLowerCase() !== nextName.trim().toLowerCase()
      ) {
        setSelectedCustomer(null);
        setCustomerPhone("");
        setCustomerRuc("");
        setCustomerAddress("");
      }
    },
    [selectedCustomer],
  );

  const [drivers, setDrivers] = useState<DeliveryDriver[]>([]);
  const [deliveryPrices, setDeliveryPrices] = useState<string[]>([]);
  const [driverStats, setDriverStats] = useState<DeliveryDriverStats[]>([]);
  const [loadingDrivers, setLoadingDrivers] = useState(false);

  useEffect(() => {
    if (!open || orderType !== "delivery" || loadingDeliveryRules || useZonePricing) return;
    let active = true;
    void gateway
      .getDeliveryPrices()
      .then((prices) => {
        if (active) setDeliveryPrices(prices);
      })
      .catch((error: unknown) => {
        console.error("Error loading delivery prices:", error);
      });

    return () => {
      active = false;
    };
  }, [gateway, loadingDeliveryRules, open, orderType, useZonePricing]);

  useEffect(() => {
    if (orderType !== "delivery") return;

    let active = true;
    setLoadingDrivers(true);
    void gateway
      .getDeliveryDrivers(new Date())
      .then(({ drivers: availableDrivers, stats }) => {
        if (!active) return;
        setDrivers(availableDrivers);
        setDriverStats(stats);
      })
      .catch((error: unknown) => {
        console.error("Error fetching delivery drivers:", error);
      })
      .finally(() => {
        if (active) setLoadingDrivers(false);
      });

    return () => {
      active = false;
    };
  }, [gateway, orderType]);

  useEffect(() => {
    if (!open) return;
    setCustomerName(initialCustomer?.name ?? "");
    setSelectedCustomer(initialCustomer);
    setCustomerRuc("");
    setCustomerPhone(
      initialPhone || getPreferredOrRecentPhone(initialCustomer),
    );
    setOrderType(initialOrderType);
    setDeliveryCost(initialDeliveryCost);
    setCustomerAddress(
      initialAddress || getPreferredOrRecentAddress(initialCustomer),
    );
    setSelectedDriverId(initialDriverId);

    if (initialDeliveryZone) {
      setSelectedZone(initialDeliveryZone);
    } else if (activeZones.length > 0) {
      const match = activeZones.find((z) => z.price === initialDeliveryCost);
      if (match) {
        setSelectedZone(match);
      } else if (initialOrderType === "delivery") {
        setSelectedZone(activeZones[0]);
      } else {
        setSelectedZone(null);
      }
    } else {
      setSelectedZone(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (orderType === "delivery") {
      const currentZone = activeZones.find((zone) => zone.id === selectedZone?.id) ?? activeZones[0] ?? null;
      if (selectedZone !== currentZone) {
        setSelectedZone(currentZone);
      }

      if (currentZone) {
        const feeInfo = calculateFee(orderSubTotal ?? 0, currentZone.id);
        setDeliveryCost(feeInfo.customerFee);
      } else if (useZonePricing) {
        setDeliveryCost(0);
      }
    } else {
      setDeliveryCost(0);
    }
  }, [orderType, selectedZone, activeZones, orderSubTotal, calculateFee, useZonePricing]);

  const handleZoneSelect = useCallback(
    (zone: DeliveryZone | null) => {
      setSelectedZone(zone);
      if (zone) {
        const feeInfo = calculateFee(orderSubTotal ?? 0, zone.id);
        setDeliveryCost(feeInfo.customerFee);
      }
    },
    [calculateFee, orderSubTotal],
  );

  const isFreeDelivery = Boolean(
    orderType === "delivery" &&
      (!useZonePricing || activeZones.length > 0) &&
      deliveryRules.freeDeliveryEnabled &&
      deliveryRules.freeDeliveryMinAmount > 0 &&
      (orderSubTotal ?? 0) >= deliveryRules.freeDeliveryMinAmount,
  );

  const handleCustomerSelect = useCallback(
    (customer: Customer) => {
      setCustomerName(customer.name);
      if (customer.id === selectedCustomer?.id) return;
      setSelectedCustomer(customer);
      if (selectedCustomer) setCustomerRuc("");

      setCustomerPhone((currentPhone) => {
        const trimmedCurrent = currentPhone.trim();
        if (!trimmedCurrent) {
          return getPreferredOrRecentPhone(customer);
        }
        const knownPhones = [
          customer.phone,
          ...(customer.phones?.map((p) => p.phone) ?? []),
        ]
          .filter(Boolean)
          .map((p) => p!.trim());

        if (knownPhones.includes(trimmedCurrent)) {
          return trimmedCurrent;
        }

        return getPreferredOrRecentPhone(customer) || (selectedCustomer ? "" : trimmedCurrent);
      });

      setCustomerAddress(getPreferredOrRecentAddress(customer));
    },
    [selectedCustomer],
  );

  const rememberSavedCustomer = useCallback((customer: Customer) => {
    setSelectedCustomer(customer);
    setCustomerName(customer.name);
  }, []);

  const savedPhones = useMemo(() => {
    if (!selectedCustomer) return [];
    const preferredPhone = getPreferredOrRecentPhone(selectedCustomer).trim();
    const phonesList = preferredPhone ? [preferredPhone] : [];
    if (selectedCustomer.phones?.length) {
      const sorted = [...selectedCustomer.phones].sort((a, b) => {
        if (a.isDefault && !b.isDefault) return -1;
        if (!a.isDefault && b.isDefault) return 1;
        return (
          new Date(b.lastUsed).getTime() -
          new Date(a.lastUsed).getTime()
        );
      });
      sorted.forEach((p) => {
        const clean = p.phone?.trim();
        if (clean && !phonesList.includes(clean)) {
          phonesList.push(clean);
        }
      });
    }
    if (selectedCustomer.phone) {
      const clean = selectedCustomer.phone.trim();
      if (clean && !phonesList.includes(clean)) {
        phonesList.push(clean);
      }
    }
    return phonesList;
  }, [selectedCustomer]);

  const savedAddresses = useMemo(
    () =>
      selectedCustomer?.addresses
        ? [...selectedCustomer.addresses]
            .sort((a, b) => {
              if (a.isDefault && !b.isDefault) return -1;
              if (!a.isDefault && b.isDefault) return 1;
              return (
                new Date(b.lastUsed).getTime() -
                new Date(a.lastUsed).getTime()
              );
            })
            .map((address) => address.address)
        : [],
    [selectedCustomer],
  );

  return {
    customerName,
    setCustomerName: handleCustomerNameChange,
    customerPhone,
    setCustomerPhone,
    customerRuc,
    setCustomerRuc,
    orderType,
    setOrderType,
    customerAddress,
    setCustomerAddress,
    handleCustomerSelect,
    selectedCustomer,
    rememberSavedCustomer,
    savedPhones,
    savedAddresses,
    drivers,
    driverStats,
    selectedDriverId,
    setSelectedDriverId,
    deliveryCost,
    setDeliveryCost,
    deliveryPrices: useZonePricing ? [] : deliveryPrices,
    loadingDrivers,
    selectedZone,
    setSelectedZone: handleZoneSelect,
    deliveryRules,
    activeZones,
    isFreeDelivery,
    driverPayout: selectedZone?.driverPayout ?? deliveryCost,
  };
}
