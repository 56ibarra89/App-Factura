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
  TextField,
} from "@mui/material";
import { ApiClientError } from "../../../shared/api";
import { contingencyGateway } from "../api/contingencyGateway";
import { terminalServersGateway } from "../api/terminalServersGateway";
import {
  canReuseSavedKey,
  describeCloudTest,
  resolveCloudConfirmation,
} from "../model/cloudConnectionDomain";
import type {
  CloudConnection,
  CloudConnectionTest,
} from "../model/contingency.types";

interface CloudConnectionDialogProps {
  open: boolean;
  connection: CloudConnection | null;
  /** La aplicación de escritorio puede comprobar si este equipo usaría la nube. */
  canTestFromTerminal: boolean;
  onClose: () => void;
  onSaved: (connection: CloudConnection) => void;
}

export function CloudConnectionDialog({
  open,
  connection,
  canTestFromTerminal,
  onClose,
  onSaved,
}: CloudConnectionDialogProps) {
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [test, setTest] = useState<CloudConnectionTest | null>(null);
  const [terminalProblem, setTerminalProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<"test" | "save" | null>(null);
  const [error, setError] = useState("");
  const [askPrevious, setAskPrevious] = useState(false);
  const [previousIdle, setPreviousIdle] = useState(false);
  const savedUrl = connection?.url ?? "";

  useEffect(() => {
    if (!open) return;
    setUrl(savedUrl);
    setToken("");
    setTest(null);
    setError("");
    setAskPrevious(false);
    setPreviousIdle(false);
  }, [open, savedUrl]);

  const reusesKey = canReuseSavedKey(connection, url);
  const form = { url: url.trim(), ...(token.trim() ? { token: token.trim() } : {}) };
  const canTest = Boolean(form.url && (form.token || reusesKey));

  const edit = (apply: () => void) => {
    apply();
    setTest(null);
    setError("");
    setAskPrevious(false);
    setPreviousIdle(false);
  };

  const bringsFromCloud = test?.plan === "BRING_FROM_CLOUD";

  const run = async (action: "test" | "save") => {
    setBusy(action);
    setError("");
    try {
      if (action === "test") {
        const result = await contingencyGateway.testCloudConnection(form);
        setTerminalProblem(
          canTestFromTerminal
            ? await terminalServersGateway.findProblem(result.url)
            : null,
        );
        setTest(result);
        return;
      }
      const saved = bringsFromCloud
        ? await contingencyGateway.bringFromCloud(form)
        : await contingencyGateway.saveCloudConnection({
            ...form,
            ...(previousIdle ? { confirmPreviousCloudIdle: true } : {}),
          });
      setToken("");
      onSaved(saved);
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        resolveCloudConfirmation(err.code) === "previous-cloud"
      ) {
        setAskPrevious(true);
      }
      setError(
        err instanceof Error ? err.message : "No se pudo conectar con la nube.",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>Configurar la nube</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <TextField
            fullWidth
            required
            label="Enlace de la nube"
            placeholder="https://mi-nube.herokuapp.com"
            value={url}
            disabled={Boolean(busy)}
            onChange={(event) => edit(() => setUrl(event.target.value))}
          />
          <TextField
            fullWidth
            required={!reusesKey}
            type="password"
            autoComplete="new-password"
            label="Clave de conexión"
            value={token}
            disabled={Boolean(busy)}
            helperText={
              reusesKey
                ? "Déjala vacía para seguir usando la clave guardada."
                : "Es el valor SYNC_SHARED_TOKEN del servidor de esa nube. Se guarda cifrada y no vuelve a mostrarse."
            }
            onChange={(event) => edit(() => setToken(event.target.value))}
          />
          {error && (
            <Alert severity={askPrevious ? "warning" : "error"}>{error}</Alert>
          )}
          {test &&
            describeCloudTest(test).map((message) => (
              <Alert key={message.text} severity={message.severity}>
                {message.text}
              </Alert>
            ))}
          {test && !bringsFromCloud && terminalProblem && (
            <Alert severity="warning">
              Recibirá la copia, pero este equipo no podría usar la nube si el
              local falla. {terminalProblem}
            </Alert>
          )}
          {askPrevious && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={previousIdle}
                  onChange={(event) => setPreviousIdle(event.target.checked)}
                />
              }
              label="Confirmo que nadie está vendiendo en la nube actual."
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={Boolean(busy)}>
          Cancelar
        </Button>
        <Button
          variant="outlined"
          onClick={() => void run("test")}
          disabled={Boolean(busy) || !canTest}
          startIcon={busy === "test" ? <CircularProgress size={16} /> : undefined}
        >
          Probar
        </Button>
        <Button
          variant="contained"
          onClick={() => void run("save")}
          disabled={Boolean(busy) || !test || (askPrevious && !previousIdle)}
          startIcon={busy === "save" ? <CircularProgress size={16} /> : undefined}
        >
          {bringsFromCloud ? "Traer todo" : "Guardar"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
