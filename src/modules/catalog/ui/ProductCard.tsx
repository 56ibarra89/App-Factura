import { useState } from "react";
import { Box, Card, CardActionArea, Chip, IconButton, Popover, Skeleton, Typography, alpha } from "@mui/material";
import Add from "@mui/icons-material/Add";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import type { Product } from "../model/catalog.types";
import { useProductPhoto } from "../hooks/useProductPhoto";

const photoArea = { width: "100%", height: "clamp(130px, 16vh, 186px)", flexGrow: 1 };

interface ProductCardProps {
  product: Product;
  quantity: number;
  onClick: () => void;
}

export default function ProductCard({ product, quantity, onClick }: ProductCardProps) {
  const { name, description, isCombo, prices, comboPrice } = product;
  const { imageUrl, loading } = useProductPhoto(product);
  const [failedImage, setFailedImage] = useState<string>();
  const [infoAnchor, setInfoAnchor] = useState<HTMLButtonElement | null>(null);
  const showPhoto = imageUrl && failedImage !== imageUrl;
  // La tarjeta aparta el lugar de la foto para no cambiar de tamaño cuando llega.
  const hasPhotoArea = loading || Boolean(showPhoto);
  const price = isCombo ? comboPrice : prices.length ? Math.min(...prices.map((p) => p.price)) : undefined;
  const from = !isCombo && prices.some((p) => p.price !== price);
  const label = price == null ? "Sin precio" : (from ? "Desde " : "") + "C$" + price.toFixed(2);

  return (
    <Card sx={{
      position: "relative", display: "flex",
      border: "2px solid", borderColor: quantity ? "primary.main" : "divider",
      bgcolor: (theme) => quantity ? alpha(theme.palette.primary.main, 0.1) : "background.paper",
      "&:hover": { borderColor: "primary.light" },
    }}>
      <CardActionArea
        aria-label={`Agregar ${name}, ${label}, ${quantity} en el pedido`}
        disabled={price == null} onClick={onClick}
        sx={{
          display: "flex", flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start",
          "&.Mui-focusVisible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: -3 },
        }}
      >
        {loading && <Skeleton variant="rectangular" sx={photoArea} />}
        {showPhoto && (
          <Box component="img" src={imageUrl} alt="" decoding="sync"
            onError={() => setFailedImage(imageUrl)}
            sx={{ ...photoArea, display: "block", objectFit: "cover" }} />
        )}
        <Box sx={{ display: "flex", gap: 0.5, position: "absolute", top: 9, left: 10 }}>
          {quantity > 0 && (
            <Chip label={quantity} color="primary"
              sx={{ fontSize: 16, fontWeight: 800, height: 30, minWidth: 30, "& .MuiChip-label": { px: 1 } }} />
          )}
          {isCombo && (
            <Chip label="COMBO" size="small"
              sx={{ bgcolor: "background.paper", fontWeight: 800, fontSize: 11, border: 1, borderColor: "divider", height: 30 }} />
          )}
        </Box>
        <Box sx={{
          display: "flex", flexDirection: "column", gap: 0.75, px: 1.75, pb: 1.5,
          pt: hasPhotoArea ? 1.5 : 5.5, flexGrow: hasPhotoArea ? 0 : 1,
        }}>
          <Typography component="span" fontWeight={750} sx={{
            flex: 1, display: "flex", alignItems: "center", overflowWrap: "anywhere",
            lineHeight: 1.18, letterSpacing: "-0.3px",
            fontSize: hasPhotoArea ? 18 : { xs: 19, lg: 21, xl: 23 },
          }}>
            {name}
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 0.5 }}>
            <Typography component="span" sx={{ fontVariantNumeric: "tabular-nums", fontSize: from ? 15 : 17, fontWeight: 500 }}>
              {label}
            </Typography>
            <Box component="span" sx={{
              bgcolor: price == null ? "action.disabledBackground" : "primary.main", color: "primary.contrastText",
              borderRadius: 1.25, display: "grid", placeItems: "center", width: 40, height: 40, flexShrink: 0,
            }}>
              <Add />
            </Box>
          </Box>
        </Box>
      </CardActionArea>
      {description && (
        <>
          <IconButton
            aria-label={`Información de ${name}`} aria-expanded={!!infoAnchor}
            onClick={(event) => setInfoAnchor(event.currentTarget)}
            sx={{ position: "absolute", top: 3, right: 3, color: "text.primary",
              bgcolor: (theme) => alpha(theme.palette.background.paper, 0.92),
              "&:hover": { bgcolor: "background.paper" } }}
          >
            <InfoOutlined />
          </IconButton>
          <Popover
            open={!!infoAnchor} anchorEl={infoAnchor} onClose={() => setInfoAnchor(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
            slotProps={{ paper: { sx: { p: 2, maxWidth: 320, overflowWrap: "anywhere" } } }}
          >
            <Typography fontWeight={700}>{name}</Typography>
            <Typography color="text.secondary">{description}</Typography>
          </Popover>
        </>
      )}
    </Card>
  );
}
