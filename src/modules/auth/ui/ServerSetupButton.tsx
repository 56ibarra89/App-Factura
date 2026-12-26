import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import {
  accessTokenStore,
  describeServerConnection,
  getApiBaseUrl,
  probeServerIdentity,
  type ServerIdentityInfo,
} from "../../../shared/api";
import { sessionStore } from "../../../shared/storage";
import { authSessionGateway } from "../api/authSessionGateway";

interface VerifiedDestinationState {
  apiBaseUrl: string;
  identity: ServerIdentityInfo | null;
}

type ServerKind = "local" | "cloud";

const EMPTY_SERVERS: Record<ServerKind, string> = { local: "", cloud: "" };

export function ServerSetupButton({ disabled }: { disabled: boolean }) {
  const runtime = typeof window !== "undefined" ? window.runtimeConfig : undefined;
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [kind, setKind] = useState<ServerKind>("local");
  const [saved, setSaved] = useState(EMPTY_SERVERS);
  const [managed, setManaged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState<VerifiedDestinationState | null>(null);
  const [error, setError] = useState("");
  const configuredUrl = getApiBaseUrl();

  const openDialog = async () => {
    if (!runtime?.getServerSetup) return;
    setOpen(true);
    setBusy(true);
    setVerified(null);
    setError("");
    try {
      const setup = await runtime.getServerSetup();
      if (!setup) throw new Error("Configuración no disponible");
      setSaved({ local: setup.localUrl ?? "", cloud: setup.cloudUrl ?? "" });
      setKind(setup.cloudUrl === setup.apiBaseUrl ? "cloud" : "local");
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
    if (!runtime) return;
    setBusy(true);
    setError("");
    if (!save) {
      setVerified(null);
    }
    try {
      const result = await (save
        ? runtime.saveServer(address, kind)
        : runtime.testServer(address));
      if (!result.success) {
        setError(result.error);
        return;
      }
      if (save) {
        accessTokenStore.clear();
        if (window.authAPI) {
          await window.authAPI.clearToken();
        }
        sessionStore.clear();
        authSessionGateway.clear();
        window.dispatchEvent(new CustomEvent("appfactura:server-changed"));
        window.dispatchEvent(
          new CustomEvent("appfactura:auth-session-changed"),
        );
        window.location.reload();
        return;
      }

      const probed =
        (result.serverInfo
          ? {
              status: "ok",
              service: result.serverInfo.service,
              nodeOriginId: result.serverInfo.nodeOriginId,
              nodeRole: result.serverInfo.nodeRole,
              operationalMode: result.serverInfo.operationalMode,
              writeEnabled: result.serverInfo.writeEnabled,
              isDraining: false,
              generation: result.serverInfo.generation,
              activeOriginId: result.serverInfo.activeOriginId,
              timestamp: result.serverInfo.timestamp,
            }
          : null) ?? (await probeServerIdentity(result.apiBaseUrl, 3500));

      if (kind === "local" && probed?.nodeRole === "receiver") {
        setError("Esa dirección es de la nube. Elige «Nube» para usarla.");
        return;
      }
      if (kind === "cloud" && probed?.nodeRole === "sender") {
        setError(
          "Esa dirección es del servidor local. Elige «Servidor local» para usarla.",
        );
        return;
      }

      setAddress(result.apiBaseUrl);
      setVerified({
        apiBaseUrl: result.apiBaseUrl,
        identity: probed,
      });
    } catch {
      setError("No se pudo completar la configuración. Intenta nuevamente.");
    } finally {
      setBusy(false);
    }
  };

  const destination = verified
    ? describeServerConnection(verified.apiBaseUrl, verified.identity, true)
    : null;

  return (
    <Stack spacing={1} alignItems="center" sx={{ mt: 2 }}>
      {runtime?.getServerSetup && (
        <Button size="small" onClick={openDialog} disabled={disabled}>
          Configurar servidor
        </Button>
      )}

      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Configurar servidor de la terminal</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Servidor en uso · {configuredUrl || "Sin configurar"}
          </Typography>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            color="primary"
            aria-label="Servidor que quieres usar"
            value={kind}
            disabled={busy || managed}
            onChange={(_event, value: ServerKind | null) => {
              if (!value) return;
              setKind(value);
              setAddress(saved[value]);
              setVerified(null);
              setError("");
            }}
            sx={{ mb: 1 }}
          >
            <ToggleButton value="local">Servidor local</ToggleButton>
            <ToggleButton value="cloud">Nube</ToggleButton>
          </ToggleButtonGroup>
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label={
              kind === "local"
                ? "Dirección del servidor local"
                : "Enlace de la nube"
            }
            placeholder={
              kind === "local"
                ? "192.168.1.50:3000"
                : "https://mi-nube.herokuapp.com"
            }
            helperText={
              managed
                ? "La dirección está fijada por variable administrada en esta terminal."
                : "Ingresa la dirección local (LAN) o la URL HTTPS autorizada por el responsable."
            }
            value={address}
            disabled={busy || managed}
            onChange={(event) => {
              setAddress(event.target.value);
              setVerified(null);
              setError("");
            }}
          />
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
          {verified && (
            <Box sx={{ mt: 2 }}>
              <Alert
                severity={destination?.color ?? "info"}
                sx={{ mb: 1.5 }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  {destination?.label}
                </Typography>
                <Typography variant="body2">
                  Destino: <strong>{verified.apiBaseUrl}</strong>
                  {verified.identity
                    ? ` · Nodo: ${verified.identity.nodeOriginId} · Generación #${verified.identity.generation} · Escritura: ${
                        verified.identity.writeEnabled
                          ? "Habilitada"
                          : "Bloqueada"
                      }`
                    : ""}
                </Typography>
              </Alert>
              {verified.identity && !verified.identity.writeEnabled && (
                <Alert severity="warning">
                  Este servidor destino tiene bloqueadas las escrituras de caja (
                  {verified.identity.operationalMode}). Si vas a operar caja en
                  contingencia, el responsable debe activar primero el período
                  de contingencia; si eres el dueño, podrás ingresar en modo
                  consulta.
                </Alert>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>
            Cerrar
          </Button>
          <Button
            onClick={() => void runSetup(false)}
            disabled={busy || managed || !address.trim()}
          >
            Verificar destino
          </Button>
          <Button
            variant="contained"
            onClick={() => void runSetup(true)}
            disabled={busy || !verified}
          >
            Guardar y reiniciar sesión
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
