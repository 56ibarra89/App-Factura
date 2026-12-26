import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Typography,
} from "@mui/material";
import { contingencyGateway } from "../api/contingencyGateway";
import type { CloudConnection } from "../model/contingency.types";

interface CloudOnlyDialogProps {
  open: boolean;
  /** La nube nunca tuvo un servidor local: no hay venta que entregar. */
  standalone: boolean;
  onClose: () => void;
  onSaved: (connection: CloudConnection) => void;
}

export function CloudOnlyDialog({
  open,
  standalone,
  onClose,
  onSaved,
}: CloudOnlyDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    setAccepted(false);
  }, [open]);

  const handleConfirm = async () => {
    setBusy(true);
    setError("");
    try {
      onSaved(await contingencyGateway.switchToCloudOnly());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cambiar a la nube.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>Trabajar solo con la nube</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2">
            {standalone
              ? "Esta nube empezará a vender y a guardar todos los datos del negocio."
              : "Se comprobará que la nube tiene todo y pasará a ser la única que vende. El servidor local quedará bloqueado con sus datos intactos, y las facturas seguirán con el mismo talonario."}
          </Typography>
          <Alert severity="warning">
            Sin internet no se podrá vender, cobrar ni consultar nada.
          </Alert>
          <Alert severity="warning">
            Los respaldos automáticos del programa no protegen la nube: Heroku
            borra sus archivos al reiniciar. Activa las copias de la base de
            datos en Heroku.
          </Alert>
          {!standalone && (
            <Typography variant="body2" color="text.secondary">
              Antes de continuar, cierra la caja y termina los pedidos. Después
              hay que cambiar cada computadora a la nube. Las fotos de productos
              solo se pueden cambiar desde el servidor local.
            </Typography>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <FormControlLabel
            control={
              <Checkbox
                checked={accepted}
                disabled={busy}
                onChange={(event) => setAccepted(event.target.checked)}
              />
            }
            label="Entiendo que el negocio dependerá del internet."
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          color="warning"
          onClick={() => void handleConfirm()}
          disabled={busy || !accepted}
          startIcon={busy ? <CircularProgress size={16} /> : undefined}
        >
          Usar solo la nube
        </Button>
      </DialogActions>
    </Dialog>
  );
}
