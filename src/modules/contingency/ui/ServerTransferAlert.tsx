import { useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { ApiClientError } from "../../../shared/api";
import { contingencyGateway } from "../api/contingencyGateway";
import {
  describeTransfer,
  resolveCloudConfirmation,
} from "../model/cloudConnectionDomain";
import type {
  CloudConnection,
  CloudTransfer,
} from "../model/contingency.types";

interface ServerTransferAlertProps {
  transfer: CloudTransfer | null | undefined;
  onChanged: (connection: CloudConnection) => void;
  /** Tras un error el cambio pudo avanzar en el servidor: hay que volver a consultarlo. */
  onFailed: () => void;
}

/** Avance del cambio entre local y nube, con la acción que corresponde a cada momento. */
export function ServerTransferAlert({
  transfer,
  onChanged,
  onFailed,
}: ServerTransferAlertProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askIdle, setAskIdle] = useState(false);
  const [cloudIdle, setCloudIdle] = useState(false);
  const progress = describeTransfer(transfer);
  if (!progress && !error) return null;

  const run = async (action: "cancel" | "finish") => {
    setBusy(true);
    setError("");
    try {
      const connection =
        action === "finish"
          ? await contingencyGateway.finishReturnToLocal()
          : await contingencyGateway.cancelCloudOnly(
              cloudIdle ? { confirmPreviousCloudIdle: true } : {},
            );
      setAskIdle(false);
      setCloudIdle(false);
      onChanged(connection);
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        resolveCloudConfirmation(err.code) === "previous-cloud"
      ) {
        setAskIdle(true);
      }
      setError(
        err instanceof Error ? err.message : "No se pudo completar el cambio.",
      );
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  const action = progress?.action;
  return (
    <Alert severity={error ? "warning" : progress?.severity} sx={{ mb: 2 }}>
      <Stack spacing={1} alignItems="flex-start">
        {progress && <span>{progress.text}</span>}
        {error && (
          <Typography variant="body2" fontWeight={700}>
            {error}
          </Typography>
        )}
        {action === "cancel" && askIdle && (
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={cloudIdle}
                onChange={(event) => setCloudIdle(event.target.checked)}
              />
            }
            label="Confirmo que nadie está vendiendo en la nube."
          />
        )}
        {action && (
          <Button
            size="small"
            variant="contained"
            color={action === "finish" ? "success" : "warning"}
            disabled={busy || (action === "cancel" && askIdle && !cloudIdle)}
            onClick={() => void run(action)}
          >
            {action === "finish"
              ? "Terminar y vender en local"
              : "Volver a vender en local"}
          </Button>
        )}
      </Stack>
      {(busy || progress?.inProgress) && <LinearProgress sx={{ mt: 1 }} />}
    </Alert>
  );
}
