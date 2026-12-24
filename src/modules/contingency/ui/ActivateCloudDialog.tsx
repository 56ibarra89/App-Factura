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
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { contingencyGateway } from "../api/contingencyGateway";
import {
  buildActivateHerokuPayload,
  EMPTY_CLOUD_ACTIVATION_FORM,
} from "../model/cloudActivationDomain";
import type {
  CloudActivationForm,
  ContingencyReadinessReport,
  LocalIsolationMethod,
  WriteAuthoritySnapshot,
} from "../model/contingency.types";

interface ActivateCloudDialogProps {
  open: boolean;
  featureEnabled: boolean;
  onClose: () => void;
  onActivated: (snapshot: WriteAuthoritySnapshot) => void;
}

export function ActivateCloudDialog({
  open,
  featureEnabled,
  onClose,
  onActivated,
}: ActivateCloudDialogProps) {
  const [form, setForm] = useState<CloudActivationForm>(
    EMPTY_CLOUD_ACTIVATION_FORM,
  );
  const [readiness, setReadiness] = useState<ContingencyReadinessReport | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setForm(EMPTY_CLOUD_ACTIVATION_FORM);
    setReadiness(null);
    setError("");
    contingencyGateway
      .getReadiness()
      .then((report) => {
        if (!cancelled) setReadiness(report);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "No se pudo comprobar si la nube está lista.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const update = (changes: Partial<CloudActivationForm>) =>
    setForm((current) => ({ ...current, ...changes }));

  const payload = buildActivateHerokuPayload(form);
  const correlativos =
    readiness?.billingAndConfig.safeContingencyCorrelativos ?? [];
  const blockingIssues = readiness?.blockingIssues ?? [];
  const canActivate =
    featureEnabled &&
    readiness !== null &&
    blockingIssues.length === 0 &&
    payload !== null &&
    !busy;

  const handleActivate = async () => {
    if (!payload) return;
    setBusy(true);
    setError("");
    try {
      onActivated(await contingencyGateway.activateHeroku(payload));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo activar la nube.",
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
      <DialogTitle>Activar la nube por emergencia</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Alert severity="warning">
            Úsalo sólo si el servidor local no puede operar. La nube no debe
            activarse mientras el local siga trabajando: habría dos cajas
            separadas.
          </Alert>
          {!featureEnabled && (
            <Alert severity="info">
              La activación está deshabilitada en la configuración de la nube.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {!readiness && !error && (
            <Stack direction="row" spacing={1} alignItems="center">
              <CircularProgress size={18} />
              <Typography variant="body2">
                Comprobando si la nube está lista…
              </Typography>
            </Stack>
          )}
          {blockingIssues.map((issue) => (
            <Alert key={issue} severity="error">
              {issue}
            </Alert>
          ))}

          <RadioGroup
            aria-label="Estado del servidor local"
            value={form.isolationMethod}
            onChange={(event) =>
              update({
                isolationMethod: event.target.value as LocalIsolationMethod,
              })
            }
          >
            <FormControlLabel
              value="PHYSICAL_POWER_OFF_ATTESTED"
              control={<Radio />}
              label="El equipo local está apagado o dañado"
            />
            <FormControlLabel
              value="API_FENCED_VERIFIED"
              control={<Radio />}
              label="Aislé el servidor local y tengo su token"
            />
          </RadioGroup>
          {form.isolationMethod === "PHYSICAL_POWER_OFF_ATTESTED" ? (
            <FormControlLabel
              control={
                <Checkbox
                  checked={form.localPoweredOff}
                  onChange={(_event, checked) =>
                    update({ localPoweredOff: checked })
                  }
                />
              }
              label="Confirmo que el equipo local está apagado y nadie cobra en él"
            />
          ) : (
            <TextField
              fullWidth
              label="Token de aislamiento"
              value={form.fenceToken}
              onChange={(event) => update({ fenceToken: event.target.value })}
            />
          )}

          <Typography variant="body2" color="text.secondary">
            Se habilitan pedidos, cocina y movimientos de caja.
          </Typography>
          <FormControlLabel
            control={
              <Checkbox
                checked={form.allowBilling}
                disabled={correlativos.length === 0}
                onChange={(_event, checked) =>
                  update({ allowBilling: checked, correlativoId: "" })
                }
              />
            }
            label="Permitir cobrar y facturar"
          />
          {readiness && correlativos.length === 0 && (
            <Typography variant="caption" color="text.secondary">
              Para facturar en la nube necesitas un rango reservado para
              emergencias. Se registra en Correlativos Factura, con el servidor local
              funcionando.
            </Typography>
          )}
          {form.allowBilling && (
            <TextField
              select
              fullWidth
              label="Rango de facturas para la emergencia"
              value={form.correlativoId}
              onChange={(event) =>
                update({ correlativoId: event.target.value })
              }
            >
              {correlativos.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {`${item.prefix}${item.startNumber} a ${item.prefix}${item.endNumber} · Resolución ${item.resolutionNumber}`}
                </MenuItem>
              ))}
            </TextField>
          )}
          <FormControlLabel
            control={
              <Checkbox
                checked={form.allowCancellations}
                onChange={(_event, checked) =>
                  update({ allowCancellations: checked })
                }
              />
            }
            label="Permitir anulaciones"
          />
          <TextField
            fullWidth
            required
            multiline
            minRows={2}
            label="Motivo de la emergencia"
            value={form.reason}
            inputProps={{ maxLength: 500 }}
            onChange={(event) => update({ reason: event.target.value })}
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
          disabled={!canActivate}
          onClick={() => void handleActivate()}
        >
          {busy ? "Activando…" : "Activar la nube"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
