import { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { contingencyGateway } from "../api/contingencyGateway";
import { listUncertainEntities } from "../model/cloudActivationDomain";
import type {
  UncertainEntity,
  WriteAuthoritySnapshot,
} from "../model/contingency.types";

interface UncertainEntitiesPanelProps {
  authority: WriteAuthoritySnapshot;
  onReviewed: (snapshot: WriteAuthoritySnapshot) => void;
}

export function UncertainEntitiesPanel({
  authority,
  onReviewed,
}: UncertainEntitiesPanelProps) {
  const [selected, setSelected] = useState<UncertainEntity | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const entities = listUncertainEntities(authority);
  if (entities.length === 0) return null;

  const openReview = (entity: UncertainEntity) => {
    setSelected(entity);
    setNotes("");
    setError("");
  };

  const handleConfirm = async () => {
    if (!selected || !notes.trim()) return;
    setBusy(true);
    setError("");
    try {
      const snapshot = await contingencyGateway.clearUncertainEntity(
        selected,
        notes.trim(),
      );
      setSelected(null);
      onReviewed(snapshot);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la revisión.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper
      elevation={0}
      sx={{
        p: 3,
        borderRadius: 2,
        border: "1px solid",
        borderColor: "warning.main",
      }}
    >
      <Typography variant="h6" fontWeight={800}>
        Revisar antes de cobrar
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Estaban abiertos cuando falló el servidor local y puede faltar lo último
        que se registró. No se pueden usar hasta que los revises.
      </Typography>
      <Stack spacing={1}>
        {entities.map((entity) => (
          <Stack
            key={`${entity.type}-${entity.id}`}
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            spacing={2}
          >
            <Typography variant="body2" fontWeight={700}>
              {entity.label}
            </Typography>
            <Button
              variant="outlined"
              size="small"
              aria-label={`Marcar como revisado: ${entity.label}`}
              onClick={() => openReview(entity)}
            >
              Marcar como revisado
            </Button>
          </Stack>
        ))}
      </Stack>

      <Dialog
        open={selected !== null}
        onClose={() => !busy && setSelected(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Revisar: {selected?.label}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Alert severity="warning">
              {selected?.type === "SHIFT"
                ? "Compara el efectivo y los comprobantes en papel con lo que muestra la nube antes de seguir cobrando en este turno."
                : "Confirma con el mesero qué consumió la mesa y si ya pagó. Si falta algo, agrégalo al pedido antes de cobrar."}
            </Alert>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              fullWidth
              required
              multiline
              minRows={2}
              label="Qué revisaste"
              value={notes}
              inputProps={{ maxLength: 400 }}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelected(null)} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            disabled={busy || !notes.trim()}
            onClick={() => void handleConfirm()}
          >
            {busy ? "Guardando…" : "Marcar como revisado"}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
