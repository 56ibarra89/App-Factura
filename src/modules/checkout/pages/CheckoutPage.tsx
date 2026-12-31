import Box from "@mui/material/Box";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import BillingDialogs from "../ui/BillingDialogs";
import Cart from "../ui/Cart";
import { canClearDraft, productQuantities } from "../model/cartProducts";
import { CategoryTabs, ProductGrid, useSalesMenu } from "../../catalog";
import { PERMISSIONS, useAuth } from "../../auth";
import {
  orderSelectors,
  useOrderCommands,
  useOrderQueries,
} from "../../orders";
import { useBillingFlow } from "../hooks/useBillingFlow";
import { useCertificateRedemption } from "../../promotions";
import { useExclusiveAction } from "../hooks/useExclusiveAction";
import { useKitchenDispatch } from "../hooks/useKitchenDispatch";
import {
  getTableConflictActionLabel,
  resolveTableOrderConflict,
  type TableOrderConflictState,
} from "../model/tableOrderConflict";
import useCart from "../hooks/useCart";
import type { Customer } from "../../customers";
import type { DeliveryZone } from "../../delivery";

interface BillingLocationState {
  fromDeliveryPage?: boolean;
  deliveryCustomer?: Customer | null;
  deliveryPhone?: string;
  deliveryAddress?: string;
  deliveryCost?: number;
  deliveryDriverId?: string;
  deliveryCustomerTendered?: number;
  deliveryZone?: DeliveryZone | null;
  deliveryDriverPayout?: number;
}

const CheckoutPage = () => {
  const { categories } = useSalesMenu();
  const { username, role, hasPermission } = useAuth();
  const canOpenExistingOrder = hasPermission(PERMISSIONS.ORDERS_READ);
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as BillingLocationState | null;

  const [selectedCategory, setSelectedCategory] = useState<string>();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [certificateOpen, setCertificateOpen] = useState(false);
  const [tableConflict, setTableConflict] =
    useState<TableOrderConflictState | null>(null);
  const [reloadingConflict, setReloadingConflict] = useState(false);
  const [deliveryCustomer, setDeliveryCustomer] = useState<Customer | null>(
    state?.deliveryCustomer || null,
  );
  const [deliveryPhone, setDeliveryPhone] = useState(
    state?.deliveryPhone || "",
  );
  const [deliveryAddress, setDeliveryAddress] = useState(
    state?.deliveryAddress || "",
  );

  const [searchParams] = useSearchParams();
  const tableId = searchParams.get("tableId");
  const isCheckoutMode = searchParams.get("checkout") === "true";
  const { getOrderByTable } = useOrderQueries();
  const { markAsSentToKitchenByTable, refreshOrders } = useOrderCommands();
  const storeTableOrder = tableId ? getOrderByTable(tableId) : null;

  // Empieza vacío aunque la cuenta ya esté en memoria: solo cuenta como cargada
  // cuando sus productos están en el carrito; si no, al guardar se perderían.
  const [hydratedOrderId, setHydratedOrderId] = useState<string | null>(null);
  const hydratedOrderIdRef = useRef<string | null>(null);

  const activeOrder = useMemo(() => {
    if (!tableId || !storeTableOrder) return null;
    if (hydratedOrderId === storeTableOrder.id) {
      return storeTableOrder;
    }
    return null;
  }, [hydratedOrderId, storeTableOrder, tableId]);

  const {
    cart,
    promotion,
    subTotal,
    discountAmount,
    taxAmount,
    total,
    selectedProduct,
    setSelectedProduct,
    selectedComboProduct,
    pendingItem,
    handleChangeQuantity,
    handleAddToCartItem,
    handleAddToCart,
    handleSelectSize,
    handleConfirmExtras,
    handleCancelExtras,
    handleConfirmCombo,
    handleCloseComboDialog,
    handleRemoveItem,
    handleConfirmFactura,
    handleChangeGiftQuantity,
    handleChangeKitchenInstructions,
    handleSaveTableOrder,
    handleFinalizeTableOrder,
    handleSendToKitchen,
    handleSyncOrderSnapshot,
    handleSetCart,
    handleClearCart,
    handleApplyPromotion,
    handleRemovePromotion,
  } = useCart(activeOrder);

  useEffect(() => {
    if (!tableId) {
      hydratedOrderIdRef.current = null;
      setHydratedOrderId(null);
      setTableConflict(null);
      return;
    }
    if (!storeTableOrder) {
      if (hydratedOrderIdRef.current !== null) {
        hydratedOrderIdRef.current = null;
        setHydratedOrderId(null);
      }
      return;
    }
    if (hydratedOrderIdRef.current === storeTableOrder.id) return;

    if (hydratedOrderIdRef.current === null && cart.length > 0) {
      setTableConflict((current) =>
        current ?? {
          kind: "table-occupied",
          tableId,
          message:
            "Otra terminal acaba de abrir una cuenta activa para esta mesa.",
        },
      );
      return;
    }

    hydratedOrderIdRef.current = storeTableOrder.id;
    setHydratedOrderId(storeTableOrder.id);
    handleSyncOrderSnapshot(storeTableOrder);
    handleSetCart(storeTableOrder.items);
  }, [
    cart.length,
    handleSetCart,
    handleSyncOrderSnapshot,
    storeTableOrder,
    tableId,
  ]);

  const closePreview = useCallback(() => {
    setPreviewOpen(false);
  }, []);

  const resetDelivery = useCallback(() => {
    setDeliveryCustomer(null);
    setDeliveryPhone("");
    setDeliveryAddress("");
  }, []);

  const handleReloadExistingTableOrder = useCallback(async () => {
    if (!tableId) return;
    setReloadingConflict(true);
    try {
      const refreshedList = refreshOrders ? await refreshOrders() : undefined;
      const latestOrder = refreshedList
        ? orderSelectors.getActiveOrderByTable(refreshedList, tableId)
        : getOrderByTable(tableId);

      setTableConflict(null);
      setPreviewOpen(false);

      if (latestOrder) {
        hydratedOrderIdRef.current = latestOrder.id;
        setHydratedOrderId(latestOrder.id);
        handleSyncOrderSnapshot(latestOrder);
        handleSetCart(latestOrder.items);
        return;
      }

      hydratedOrderIdRef.current = null;
      setHydratedOrderId(null);
      handleSyncOrderSnapshot(null);
      handleClearCart();
      navigate("/mesas");
    } finally {
      setReloadingConflict(false);
    }
  }, [
    getOrderByTable,
    handleClearCart,
    handleSetCart,
    handleSyncOrderSnapshot,
    navigate,
    refreshOrders,
    tableId,
  ]);

  const handleDispatchConflict = useCallback(
    (error: unknown) => {
      const resolved = resolveTableOrderConflict(error, {
        tableId,
        hasBoundOrder: Boolean(activeOrder),
      });
      if (!resolved) return false;
      setTableConflict(resolved);
      return true;
    },
    [activeOrder, tableId],
  );

  const { runExclusive } = useExclusiveAction();
  const billing = useBillingFlow({
    username,
    tableId,
    isCheckoutMode,
    isPreviewOpen: previewOpen,
    activeOrder,
    deliveryDriverId: state?.deliveryDriverId,
    fromDeliveryPage: Boolean(
      state?.fromDeliveryPage || role === "despachador",
    ),
    confirmInvoice: handleConfirmFactura,
    sendOrderToKitchen: handleSendToKitchen,
    saveTableOrder: handleSaveTableOrder,
    finalizeTableOrder: handleFinalizeTableOrder,
    clearCart: handleClearCart,
    resetDelivery,
    closePreview,
    runExclusive,
  });
  const kitchen = useKitchenDispatch({
    tableId,
    activeOrderId: activeOrder?.id,
    cart,
    username,
    role,
    saveTableOrder: handleSaveTableOrder,
    markAsSentToKitchenByTable,
    setCart: handleSetCart,
    runExclusive,
    onConflict: handleDispatchConflict,
  });
  const applyCertificate = useCertificateRedemption({
    categories,
    cart,
    addItem: handleAddToCartItem,
  });

  const categoriesByRevenue = useMemo(
    () =>
      categories.filter((category) => category.items.length > 0).sort(
        (a, b) =>
          (b.totalRevenue ?? 0) - (a.totalRevenue ?? 0) ||
          a.label.localeCompare(b.label, "es"),
      ),
    [categories],
  );
  // Se recuerda la categoría y no su posición: el orden puede cambiar cuando se actualiza el menú.
  const visibleTab = Math.max(0, categoriesByRevenue.findIndex(({ id }) => id === selectedCategory));
  const category = categoriesByRevenue[visibleTab];
  const quantities = useMemo(() => productQuantities(category?.items ?? [], cart), [category, cart]);
  const canClear = !storeTableOrder && !hydratedOrderId && !tableConflict && !isCheckoutMode && canClearDraft(cart);
  const delivery = Boolean(deliveryCustomer || deliveryPhone || deliveryAddress || state?.fromDeliveryPage);
  const previewConflictActionLabel = getTableConflictActionLabel(
    activeOrder ? "version-outdated" : "table-occupied",
  );

  return (
    <Box sx={{
      display: "flex", height: "100vh", overflow: "hidden",
      flexDirection: { xs: "column", md: "row" },
    }}>
      <CategoryTabs
        categories={categoriesByRevenue}
        selectedTab={categoriesByRevenue.length ? visibleTab : false}
        onTabChange={(_, newValue) => setSelectedCategory(categoriesByRevenue[newValue]?.id)}
      />

      <Box sx={{
        display: "flex", flex: 1, minWidth: 0, minHeight: 0,
        "@media (max-width: 669px)": { flexDirection: "column", overflowY: "auto" },
      }}>
        <ProductGrid
          title={category?.label ?? "Productos"}
          products={category?.items ?? []}
          quantities={quantities}
          onProductClick={(product) => handleAddToCart(product, category?.kitchenId)}
        />
        <Cart
          orderLabel={tableId ? `Mesa ${tableId}` : delivery ? "Delivery" : undefined}
          onClear={canClear ? handleClearCart : undefined}
          discountAmount={discountAmount}
          cartItems={cart}
          subTotal={subTotal}
          taxAmount={taxAmount}
          total={total}
          onAddItem={handleAddToCartItem}
          onRemoveItem={handleRemoveItem}
          onChangeQuantity={handleChangeQuantity}
          onChangeGiftQuantity={handleChangeGiftQuantity}
          onChangeKitchenInstructions={handleChangeKitchenInstructions}
          onPreviewClick={() => setPreviewOpen(true)}
          onOpenCertificado={() => setCertificateOpen(true)}
          onSendToKitchen={kitchen.requestDispatch}
          isTableOrder={!!tableId}
        />
      </Box>

      <BillingDialogs
        products={{
          selectedProduct,
          selectedComboProduct,
          pendingItem,
          closeSizeDialog: () => setSelectedProduct(null),
          closeComboDialog: handleCloseComboDialog,
          confirmCombo: handleConfirmCombo,
          selectSize: handleSelectSize,
          cancelExtras: handleCancelExtras,
          confirmExtras: handleConfirmExtras,
        }}
        invoice={{
          open: previewOpen,
          cart,
          promotion,
          subTotal,
          discountAmount,
          taxAmount,
          total,
          tableId,
          isCheckoutMode,
          hasActiveOrder: !!activeOrder,
          initialCustomer: deliveryCustomer,
          initialPhone: deliveryPhone,
          initialAddress:
            deliveryAddress ||
            (deliveryCustomer?.addresses?.[0]?.address ?? ""),
          initialDriverId: state?.deliveryDriverId,
          initialDeliveryCost: state?.deliveryCost,
          initialDeliveryZone: state?.deliveryZone,
          initialCustomerTendered: state?.deliveryCustomerTendered,
          invoiceNumber: billing.createdInvoice?.invoiceNumber,
          invoiceResolution: billing.createdInvoice?.invoiceResolution,
          cashierName: activeOrder?.cashierName,
          close: closePreview,
          confirm: billing.handleFinalConfirm,
          onReloadConflict:
            tableId && canOpenExistingOrder
              ? handleReloadExistingTableOrder
              : undefined,
          reloadConflictLabel: previewConflictActionLabel,
          applyPromotion: handleApplyPromotion,
          removePromotion: handleRemovePromotion,
        }}
        kitchen={{
          confirmOpen: kitchen.isConfirmOpen,
          successOpen: kitchen.isSuccessOpen,
          printWarning: kitchen.printWarning,
          pendingPrintJobId: kitchen.pendingPrintJobId,
          retryingPrint: kitchen.isRetryingPrint,
          cancel: kitchen.cancelDispatch,
          confirm: kitchen.confirmDispatch,
          closeSuccess: kitchen.closeSuccess,
          closePrintWarning: kitchen.closePrintWarning,
          retryPrint: kitchen.retryPendingPrint,
        }}
        certificate={{
          open: certificateOpen,
          close: () => setCertificateOpen(false),
          apply: applyCertificate,
        }}
        tableConflict={{
          state: tableConflict,
          canOpenExistingOrder,
          reloading: reloadingConflict,
          onReload: handleReloadExistingTableOrder,
          onBackToTables: () => {
            setTableConflict(null);
            navigate("/mesas");
          },
          onDismiss: () => setTableConflict(null),
        }}
      />
    </Box>
  );
};

export default CheckoutPage;
