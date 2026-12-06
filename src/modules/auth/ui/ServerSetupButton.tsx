import { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";
import { authSessionGateway } from "../api/authSessionGateway";

export function ServerSetupButton({ disabled }: { disabled: boolean }) {
  const runtime = window.runtimeConfig;
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [managed, setManaged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verifiedAddress, setVerifiedAddress] = useState("");
  const [error, setError] = useState("");

  if (!runtime?.getServerSetup) return null;

  const openDialog = async () => {
    setOpen(true);
    setBusy(true);
    setVerifiedAddress("");
    setError("");
    try {
      const setup = await runtime.getServerSetup();
      if (!setup) throw new Error("Configuración no disponible");
      setAddress(setup.apiBaseUrl);
      setManaged(setup.managed);
    } catch {
      setAddress("");
      setManaged(true);
      setError("No se pudo leer la configuración de esta terminal.");
    } finally {
      setBusy(false);
    }
  };

  const runSetup = async (save: boolean) => {
    setBusy(true);
    setError("");
    setVerifiedAddress("");
    try {
      const result = await (save ? runtime.saveServer(address) : runtime.testServer(address));
      if (!result.success) {
        setError(result.error);
        return;
      }
      if (save) {
        authSessionGateway.clear();
        window.location.reload();
        return;
      }
      setAddress(result.apiBaseUrl);
      setVerifiedAddress(result.apiBaseUrl);
    } catch {
      setError("No se pudo completar la configuración. Intenta nuevamente.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="small" sx={{ mt: 2, alignSelf: "center" }} onClick={openDialog} disabled={disabled}>
        Configurar servidor
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Configurar servidor</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label="Dirección del servidor"
            placeholder="192.168.1.50:3000"
            helperText={managed ? "La dirección está configurada por el administrador de esta terminal." : "Ingresa la dirección que te dio el administrador."}
            value={address}
            disabled={busy || managed}
            onChange={(event) => {
              setAddress(event.target.value);
              setVerifiedAddress("");
              setError("");
            }}
          />
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          {verifiedAddress && <Alert severity="success" sx={{ mt: 2 }}>Conexión correcta. Puedes guardar la dirección.</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>Cerrar</Button>
          <Button onClick={() => runSetup(false)} disabled={busy || managed || !address.trim()}>
            Probar conexión
          </Button>
          <Button variant="contained" onClick={() => runSetup(true)} disabled={busy || !verifiedAddress}>
            Guardar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
