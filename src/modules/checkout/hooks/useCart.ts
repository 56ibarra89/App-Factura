import { useCallback } from "react";
import type { Order } from "../../orders";
import { useCartStore } from "./useCartStore";
import { useCheckout } from "./useCheckout";
import { useProductSelection } from "./useProductSelection";

function useCart(activeOrder?: Order | null) {
  const {
    cart,
    promotion,
    promotionChanged,
    subTotal,
    discountAmount,
    taxAmount,
    total,
    addItem,
    removeItem,
    changeQuantity,
    changeGiftQuantity,
    changeKitchenInstructions,
    clearCart,
    setCart,
    applyPromotion,
    removePromotion,
  } = useCartStore(activeOrder);

  const handleConfirmProduct = useCallback(
    (item: Parameters<typeof addItem>[0]) => {
      addItem(item);
    },
    [addItem],
  );

  const {
    selectedProduct,
    setSelectedProduct,
    selectedComboProduct,
    pendingItem,
    startSelection,
    selectSize,
    confirmExtras,
    cancelExtras,
    confirmCombo,
    closeComboDialog,
  } = useProductSelection(handleConfirmProduct);

  const {
    confirmFactura,
    saveTableOrder,
    finalizeTableOrder,
    sendToKitchen,
    syncOrderSnapshot,
  } = useCheckout(cart, promotion, promotionChanged, activeOrder);

  return {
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

    handleChangeQuantity: changeQuantity,
    handleChangeGiftQuantity: changeGiftQuantity,
    handleChangeKitchenInstructions: changeKitchenInstructions,
    handleAddToCartItem: addItem,
    handleAddToCart: startSelection,
    handleSelectSize: selectSize,
    handleConfirmExtras: confirmExtras,
    handleCancelExtras: cancelExtras,
    handleConfirmCombo: confirmCombo,
    handleCloseComboDialog: closeComboDialog,
    handleRemoveItem: removeItem,
    handleClearCart: clearCart,
    handleConfirmFactura: confirmFactura,
    handleSaveTableOrder: saveTableOrder,
    handleFinalizeTableOrder: finalizeTableOrder,
    handleSetCart: setCart,
    handleSendToKitchen: sendToKitchen,
    handleSyncOrderSnapshot: syncOrderSnapshot,
    handleApplyPromotion: applyPromotion,
    handleRemovePromotion: removePromotion,
  };
}

export default useCart;
