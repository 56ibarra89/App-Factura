import { useState } from "react";
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, IconButton, Stack, Tooltip, Typography,
} from "@mui/material";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import ConfirmationNumberOutlined from "@mui/icons-material/ConfirmationNumberOutlined";
import RestaurantOutlined from "@mui/icons-material/RestaurantOutlined";
import CartItem from "./CartItem";
import { isSplitBillCreditOrderItem, type OrderItem } from "../../orders";
import type { KitchenModifierSelection } from "../../settings";
import { formatItemName } from "../../../shared/format";

interface CartProps {
  orderLabel?: string;
  discountAmount: number;
  onClear?: () => void;
  cartItems: OrderItem[];
  subTotal: number;
  taxAmount: number;
  total: number;
  onAddItem: (item: Omit<OrderItem, "quantity">) => void;
  onRemoveItem: (index: number) => void;
  onChangeQuantity: (index: number, quantity: number) => void;
  onChangeGiftQuantity: (index: number, quantity: number) => void;
  onChangeKitchenInstructions: (
    index: number,
    modifiers: KitchenModifierSelection[],
    note: string,
  ) => void;
  onPreviewClick: () => void;
  onOpenCertificado?: () => void;
  onSendToKitchen?: () => void;
  isTableOrder?: boolean;
}

const Cart = ({
  orderLabel,
  discountAmount,
  onClear,
  cartItems,
  subTotal,
  taxAmount,
  total,
  onAddItem,
  onRemoveItem,
  onChangeQuantity,
  onChangeGiftQuantity,
  onChangeKitchenInstructions,
  onPreviewClick,
  onOpenCertificado,
  onSendToKitchen,
  isTableOrder,
}: CartProps) => {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <Box component="aside" aria-label="Tu pedido" sx={{
      width: "clamp(320px, 28vw, 510px)", flexShrink: 0, p: { xs: 1.5, lg: 2.25, xl: 3 },
      bgcolor: "background.paper", display: "flex", flexDirection: "column",
      borderLeft: 1, borderColor: "divider", overflowY: "auto", fontVariantNumeric: "tabular-nums",
      "@media (max-width: 669px)": { width: "100%", height: "55%", minHeight: 410, borderTop: 1, borderColor: "divider" },
    }}>
      <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1} mb={1.5}>
        <Typography component="h2" fontSize={{ xs: 22, lg: 26, xl: 30 }} fontWeight={800}>Tu pedido</Typography>
        {orderLabel && <Chip label={orderLabel} variant="outlined" sx={{ fontWeight: 600 }} />}
        {onClear && (
          <Tooltip title="Vaciar pedido">
            <IconButton aria-label="Vaciar pedido" onClick={() => setConfirmClear(true)} sx={{ ml: "auto" }}>
              <DeleteOutline />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
      <Divider />
      <Box flex={1} minHeight={100} overflow="auto">
        {!cartItems.length && (
          <Stack alignItems="center" justifyContent="center" height="100%" color="text.secondary" gap={1}>
            <ReceiptLongOutlined sx={{ fontSize: 40, opacity: 0.65 }} />
            <Typography textAlign="center" variant="body2">Selecciona un producto para empezar.</Typography>
          </Stack>
        )}
        {cartItems.map((item, i) => {
          const isProtectedCredit = isSplitBillCreditOrderItem(item);
          return (
            <CartItem
              key={`${item.name}-${item.size}-${i}`}
              name={formatItemName(item.name, item.size)}
              price={item.price}
              quantity={item.quantity}
              extras={item.extras}
              note={item.note}
              categoryId={item.categoryId}
              kitchenModifiers={item.kitchenModifiers}
              giftQuantity={item.giftQuantity}
              isCombo={item.isCombo}
              comboSelections={item.comboSelections}
              locked={isProtectedCredit}
              onAdd={() =>
                onAddItem({
                  productId: item.productId,
                  categoryId: item.categoryId,
                  requiresPreparation: item.requiresPreparation,
                  name: item.name,
                  price: Math.max(
                    0,
                    item.price -
                      (item.extras ?? []).reduce(
                        (sum, extra) => sum + Math.max(0, extra.price),
                        0,
                      ),
                  ),
                  size: item.size,
                  extras: item.extras,
                  note: item.note,
                  kitchenModifiers: item.kitchenModifiers,
                  isCombo: item.isCombo,
                  comboSelections: item.comboSelections,
                  kitchenId: item.kitchenId,
                })
              }
              onRemove={() => onRemoveItem(i)}
              onChangeQuantity={(qty) => onChangeQuantity(i, qty)}
              onChangeGiftQuantity={(qty) => onChangeGiftQuantity(i, qty)}
              onChangeKitchenInstructions={(modifiers, note) =>
                onChangeKitchenInstructions(i, modifiers, note)
              }
            />
          );
        })}
      </Box>
      <Divider />
      <Stack spacing={0.5} pt={1.5} color="text.secondary">
        <Stack direction="row" justifyContent="space-between"><span>Subtotal</span><span>C${subTotal.toFixed(2)}</span></Stack>
        {discountAmount > 0 && (
          <Stack direction="row" justifyContent="space-between" color="success.main"><span>Descuento</span><span>−C${discountAmount.toFixed(2)}</span></Stack>
        )}
        <Stack direction="row" justifyContent="space-between"><span>Impuestos</span><span>C${taxAmount.toFixed(2)}</span></Stack>
        <Stack direction="row" justifyContent="space-between" color="text.primary" flexWrap="wrap"
          sx={{ fontSize: { xs: 23, lg: 26, xl: 30 }, fontWeight: 800, pb: 1 }}>
          <span>Total</span><span>C${total.toFixed(2)}</span>
        </Stack>
      </Stack>
      <Stack spacing={1} sx={{ "& .MuiButton-root": { fontWeight: 700, minHeight: 46, fontSize: 16 } }}>
        {onOpenCertificado && (
          <Button variant="outlined" color="inherit" startIcon={<ConfirmationNumberOutlined />} onClick={onOpenCertificado}>
            Canjear vale
          </Button>
        )}
        <Button variant="contained" size="large" disabled={!cartItems.length}
          startIcon={<VisibilityOutlined />} onClick={onPreviewClick}>
          Vista previa
        </Button>
        {isTableOrder && onSendToKitchen && (
          <Button variant="contained" color="success" disabled={!cartItems.length}
            startIcon={<RestaurantOutlined />} onClick={onSendToKitchen}>
            Enviar a cocina
          </Button>
        )}
      </Stack>
      <Dialog open={confirmClear && !!onClear} onClose={() => setConfirmClear(false)} aria-labelledby="clear-draft">
        <DialogTitle id="clear-draft">¿Vaciar el pedido?</DialogTitle>
        <DialogContent>Se quitarán todos los productos y sus instrucciones. Esta acción no se puede deshacer.</DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button autoFocus color="inherit" onClick={() => setConfirmClear(false)}>Cancelar</Button>
          <Button variant="contained" onClick={() => { setConfirmClear(false); onClear?.(); }}>Vaciar pedido</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Cart;
