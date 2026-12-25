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
import { ApiClientError } from "../../../shared/api";
import { contingencyGateway } from "../api/contingencyGateway";
import {
  resolveCloudConfirmation,
  type CloudConfirmation,
} from "../model/cloudConnectionDomain";
import type { CloudConnection } from "../model/contingency.types";

const CONFIRMATION_LABELS: Record<CloudConfirmation, string> = {
  "previous-cloud": "Confirmo que nadie está vendiendo en la nube.",
  "unsent-changes": "Acepto que la nube se quede sin los últimos cambios.",
};

interface LocalOnlyDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: (connection: CloudConnection) => void;
}

export function LocalOnlyDialog({
  open,
  onClose,
  onSaved,
}: LocalOnlyDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [asked, setAsked] = useState<CloudConfirmation[]>([]);
  const [accepted, setAccepted] = useState<CloudConfirmation[]>([]);

  useEffect(() => {
    if (!open) return;
    setError("");
    setAsked([]);
    setAccepted([]);
  }, [open]);

  const handleConfirm = async () => {
    setBusy(true);
    setError("");
    try {
      onSaved(
        await contingencyGateway.disconnectCloud({
          confirmPreviousCloudIdle: accepted.includes("previous-cloud"),
          acceptUnsentChanges: accepted.includes("unsent-changes"),
        }),
      );
    } catch (err) {
      const confirmation =
        err instanceof ApiClientError
          ? resolveCloudConfirmation(err.code)
          : null;
      if (confirmation) {
        setAsked((prev) =>
          prev.includes(confirmation) ? prev : [...prev, confirmation],
        );
      }
      setError(
        err instanceof Error ? err.message : "No se pudo quitar la nube.",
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
      <DialogTitle>Trabajar solo con el servidor local</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2">
            Los cambios dejarán de copiarse a la nube. Lo que ya tiene no se
            borra, y cuando vuelvas a agregarla recibirá todos los datos.
          </Typography>
          <Alert severity="warning">
            Sin nube, si esta computadora falla no habrá otro servidor con tus
            datos. Mantén los respaldos activos.
          </Alert>
          {error && (
            <Alert severity={asked.length ? "warning" : "error"}>{error}</Alert>
          )}
          {asked.map((item) => (
            <FormControlLabel
              key={item}
              control={
                <Checkbox
                  checked={accepted.includes(item)}
                  onChange={(event) =>
                    setAccepted((prev) =>
                      event.target.checked
                        ? [...prev, item]
                        : prev.filter((value) => value !== item),
                    )
                  }
                />
              }
              label={CONFIRMATION_LABELS[item]}
            />
          ))}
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
          disabled={busy || asked.some((item) => !accepted.includes(item))}
          startIcon={busy ? <CircularProgress size={16} /> : undefined}
        >
          Usar solo local
        </Button>
      </DialogActions>
    </Dialog>
  );
}
