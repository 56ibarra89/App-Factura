import {
  Box,
  Typography,
  IconButton,
  Stack,
  Tooltip,
  TextField,
  Button,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import Chip from "@mui/material/Chip";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import EditNoteIcon from "@mui/icons-material/EditNote";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { useState } from "react";
import type { SelectedExtra } from "../../catalog";
import {
  KitchenModifierChips,
  type SelectedComboOptionItem,
} from "../../orders";
import type { KitchenModifierSelection } from "../../settings";
import KitchenModifiersDialog from "./KitchenModifiersDialog";

interface CartItemProps {
  name: string;
  price: number;
  quantity: number;
  extras?: SelectedExtra[];
  note?: string;
  categoryId?: string;
  kitchenModifiers?: KitchenModifierSelection[];
  isCombo?: boolean;
  comboSelections?: SelectedComboOptionItem[];
  locked?: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onChangeQuantity?: (qty: number) => void;
  giftQuantity?: number;
  onChangeGiftQuantity?: (qty: number) => void;
  onChangeKitchenInstructions?: (
    modifiers: KitchenModifierSelection[],
    note: string,
  ) => void;
}

const EMPTY_EXTRAS: SelectedExtra[] = [];

const CartItem = ({
  name,
  price,
  quantity,
  extras = EMPTY_EXTRAS,
  note,
  categoryId,
  kitchenModifiers,
  isCombo,
  comboSelections,
  locked = false,
  onAdd,
  onRemove,
  onChangeQuantity,
  giftQuantity = 0,
  onChangeGiftQuantity,
  onChangeKitchenInstructions,
}: CartItemProps) => {
  const [modifierDialogOpen, setModifierDialogOpen] = useState(false);
  const [showGifts, setShowGifts] = useState(false);

  const lineAmount = price * Math.max(0, quantity - giftQuantity);

  return (
    <>
      <Box sx={{ py: 1.5, borderBottom: 1, borderColor: "divider", overflowWrap: "anywhere" }}>
        <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={1}>
          <Typography fontWeight={700} lineHeight={1.3}>{name}</Typography>
          <Typography fontWeight={700} sx={{ whiteSpace: "nowrap" }}>C${lineAmount.toFixed(2)}</Typography>
        </Stack>
        <Stack direction="row" alignItems="center" flexWrap="wrap" gap={0.75}>
          {quantity > 1 && <Typography variant="body2" color="text.secondary">C${price.toFixed(2)} c/u</Typography>}
          {isCombo && <Chip icon={<Inventory2Icon />} label="Combo" size="small" />}
          {locked && <Chip icon={<LockOutlinedIcon />} label="Abono registrado" size="small" variant="outlined" />}
          {giftQuantity > 0 && (
            <Typography variant="caption" color="success.main" fontWeight={600}>
              {giftQuantity} de regalo (−C${(price * giftQuantity).toFixed(2)})
            </Typography>
          )}
        </Stack>
        <Box>
          {/* Desglose de ítems seleccionados del combo */}
          {comboSelections && comboSelections.length > 0 && (
            <Box
              mt={0.5}
              mb={0.5}
              pl={1}
              sx={{
                borderLeft: "2px solid",
                borderColor: "primary.main",
              }}
            >
              {comboSelections.map((s, sIdx) => {
                const sizeText =
                  s.size && s.size !== "único" ? ` (${s.size})` : "";
                const surcharge =
                  Number(s.extraPrice || 0) +
                  (s.extras ?? []).reduce((sum, extra) => sum + extra.price, 0);
                const extraText =
                  surcharge > 0 ? ` (+C$${surcharge.toFixed(2)})` : "";
                return (
                  <Typography
                    key={sIdx}
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      display: "block",
                      fontSize: "0.75rem",
                      lineHeight: 1.3,
                    }}
                  >
                    • {s.quantity}x {s.productName}
                    {sizeText}
                    {extraText}
                    {s.extras?.length
                      ? ` — ${s.extras.map((extra) => extra.name).join(", ")}`
                      : ""}
                  </Typography>
                );
              })}
            </Box>
          )}

          {extras.length > 0 && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block" }}
            >
              + {extras.map((e) => e.name).join(", ")}
            </Typography>
          )}
          <KitchenModifierChips modifiers={kitchenModifiers} compact />
          {note && (
            <Typography
              variant="caption"
              color="error.main"
              sx={{ display: "block", fontStyle: "italic" }}
            >
              Nota: {note}
            </Typography>
          )}
        </Box>
        {!locked && (
          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={0.5} mt={1}>
            {onChangeKitchenInstructions && (
              <Button
                color="inherit" startIcon={<EditNoteIcon />} onClick={() => setModifierDialogOpen(true)}
                sx={{ color: "text.secondary", minHeight: 42, px: 0.5, fontWeight: 600,
                  "@media (max-width: 1199px)": { fontSize: 13, "& .MuiButton-startIcon": { mr: 0.5 } },
                }}
              >
                {note || kitchenModifiers?.length ? "Editar nota" : "Nota a cocina"}
              </Button>
            )}
            {onChangeGiftQuantity && (
              <Tooltip title="Unidades de regalo">
                <IconButton
                  aria-label={`Unidades de regalo de ${name}`}
                  aria-expanded={showGifts}
                  color={giftQuantity || showGifts ? "success" : "default"}
                  onClick={() => setShowGifts(!showGifts)}
                >
                  <CardGiftcardIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <Stack direction="row" alignItems="center" ml="auto" sx={{
              border: 1, borderColor: "divider", borderRadius: 1.25,
              "& .MuiIconButton-root": { width: 42, height: 42, borderRadius: 1 },
            }}>
              <IconButton aria-label={`Restar unidad de ${name}`} onClick={onRemove}>
                <RemoveIcon fontSize="small" />
              </IconButton>
              <TextField
                type="number" value={quantity}
                onChange={(event) => {
                  const value = Number.parseInt(event.target.value, 10);
                  if (!Number.isNaN(value)) onChangeQuantity?.(value);
                }}
                slotProps={{ htmlInput: { min: 1, max: 999, "aria-label": `Cantidad de ${name}` } }}
                size="small"
                sx={{
                  width: 44,
                  "& .MuiOutlinedInput-root": { height: 40 },
                  "& fieldset": { borderColor: "transparent" },
                  "& input": { p: 0, textAlign: "center", fontWeight: 700, fontVariantNumeric: "tabular-nums" },
                  "& input::-webkit-outer-spin-button, & input::-webkit-inner-spin-button": { WebkitAppearance: "none" },
                }}
              />
              <IconButton aria-label={`Sumar unidad de ${name}`} onClick={onAdd}>
                <AddIcon fontSize="small" />
              </IconButton>
            </Stack>
          </Stack>
        )}
        {showGifts && onChangeGiftQuantity && !locked && (
          <Stack direction="row" gap={0.5} alignItems="center" mt={0.5} color="text.secondary">
            <Typography variant="body2">De regalo</Typography>
            <IconButton
              aria-label={`Restar regalo de ${name}`} disabled={giftQuantity <= 0}
              onClick={() => onChangeGiftQuantity(Math.max(0, giftQuantity - 1))}
            >
              <RemoveIcon fontSize="small" />
            </IconButton>
            <Typography variant="body2" fontWeight={600}>{giftQuantity}</Typography>
            <IconButton
              aria-label={`Sumar regalo de ${name}`} disabled={giftQuantity >= quantity}
              onClick={() => onChangeGiftQuantity(Math.min(quantity, giftQuantity + 1))}
            >
              <AddIcon fontSize="small" />
            </IconButton>
          </Stack>
        )}
      </Box>
      {onChangeKitchenInstructions && !locked && (
        <KitchenModifiersDialog
          open={modifierDialogOpen}
          productName={name}
          categoryId={categoryId}
          selected={kitchenModifiers ?? []}
          note={note}
          onClose={() => setModifierDialogOpen(false)}
          onSave={(modifiers, nextNote) => {
            onChangeKitchenInstructions(modifiers, nextNote);
            setModifierDialogOpen(false);
          }}
        />
      )}
    </>
  );
};

export default CartItem;
