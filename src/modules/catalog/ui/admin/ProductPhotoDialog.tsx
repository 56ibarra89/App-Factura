import { useRef, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Stack, Typography,
} from "@mui/material";
import AddPhotoAlternateOutlined from "@mui/icons-material/AddPhotoAlternateOutlined";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import { useProductPhoto } from "../../hooks/useProductPhoto";
import { useProductPhotoEditor } from "../../hooks/useProductPhotoEditor";
import type { Product } from "../../model/catalog.types";
import { photoTypes } from "../../model/productPhoto";

interface Props {
  product: Product & { id: string };
  onClose: () => void;
  onSaved: (message: string) => void;
}

export default function ProductPhotoDialog({ product, onClose, onSaved }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const { imageUrl, loading } = useProductPhoto(product);
  const { selection, error, busy, select, save } = useProductPhotoEditor(product.id, onSaved);
  const preview = selection?.preview ?? imageUrl;
  const existing = Boolean(product.photoVersion);

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="photo-title" onClose={busy ? undefined : onClose}>
      <DialogTitle id="photo-title">
        {confirmRemove ? "¿Eliminar la foto?" : "Foto del producto"}
        <Typography component="span" display="block" color="text.secondary" variant="body1">
          {product.name}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Box sx={{
            borderRadius: 2, bgcolor: "action.hover", overflow: "hidden",
            aspectRatio: "4 / 3", display: "grid", placeItems: "center",
          }}>
            {preview ? (
              <Box component="img" alt={selection ? "Vista previa" : "Foto actual"} src={preview}
                sx={{ width: "100%", height: "100%", objectFit: "contain", minHeight: 0, minWidth: 0 }} />
            ) : loading ? (
              <CircularProgress size={28} aria-label="Cargando foto" />
            ) : (
              <Stack alignItems="center" spacing={1} color="text.secondary">
                <AddPhotoAlternateOutlined sx={{ fontSize: 52 }} />
                <Typography>{existing ? "No se pudo cargar la foto" : "Sin foto"}</Typography>
              </Stack>
            )}
          </Box>
          {confirmRemove ? (
            <Typography>El producto seguirá disponible en Facturar sin fotografía.</Typography>
          ) : (
            <>
              <input type="file" hidden ref={input} accept={photoTypes.join(",")}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void select(file);
                }} />
              <Button variant="outlined" disabled={busy} startIcon={<AddPhotoAlternateOutlined />}
                onClick={() => input.current?.click()}>
                {selection ? "Elegir otra foto" : existing ? "Cambiar foto" : "Elegir foto"}
              </Button>
              <Typography variant="body2" color="text.secondary" textAlign="center">
                {selection ? "Vista previa · Guarda para aplicar el cambio" : "JPG, PNG o WebP · Hasta 10 MB y 25 megapíxeles"}
              </Typography>
            </>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, flexWrap: "wrap", rowGap: 1 }}>
        {existing && !confirmRemove && !selection && (
          <Button color="error" disabled={busy} startIcon={<DeleteOutline />}
            sx={{ mr: "auto" }} onClick={() => setConfirmRemove(true)}>Eliminar foto</Button>
        )}
        <Button color="inherit" disabled={busy} onClick={confirmRemove ? () => setConfirmRemove(false) : onClose}>
          {selection || confirmRemove ? "Cancelar" : "Cerrar"}
        </Button>
        {(selection || confirmRemove) && (
          <Button variant="contained" color={confirmRemove ? "error" : "primary"} disabled={busy}
            onClick={() => void save(confirmRemove ? "remove" : "upload")}>
            {busy ? "Procesando…" : confirmRemove ? "Sí, eliminar" : "Guardar foto"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
