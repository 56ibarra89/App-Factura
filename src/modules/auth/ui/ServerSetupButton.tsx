import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import DnsIcon from "@mui/icons-material/Dns";
import {
  accessTokenStore,
  describeServerOperationalMode,
  formatServerHostLabel,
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

export function ServerSetupButton({ disabled }: { disabled: boolean }) {
  const runtime = typeof window !== "undefined" ? window.runtimeConfig : undefined;
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [managed, setManaged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState<VerifiedDestinationState | null>(null);
  const [error, setError] = useState("");
  const [currentIdentity, setCurrentIdentity] =
    useState<ServerIdentityInfo | null>(null);

  const configuredUrl = getApiBaseUrl();

  useEffect(() => {
    let active = true;
    void probeServerIdentity(configuredUrl, 3500).then((info) => {
      if (active) {
        setCurrentIdentity(info);
      }
    });
    return () => {
      active = false;
    };
  }, [configuredUrl]);

  const currentModeInfo = currentIdentity
    ? describeServerOperationalMode(
        currentIdentity.operationalMode,
        currentIdentity.writeEnabled,
      )
    : null;

  const openDialog = async () => {
    if (!runtime?.getServerSetup) return;
    setOpen(true);
    setBusy(true);
    setVerified(null);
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
    if (!runtime) return;
    setBusy(true);
    setError("");
    if (!save) {
      setVerified(null);
    }
    try {
      const result = await (save
        ? runtime.saveServer(address)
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

  const destinationMode = verified?.identity
    ? describeServerOperationalMode(
        verified.identity.operationalMode,
        verified.identity.writeEnabled,
      )
    : null;

  return (
    <Stack spacing={1} alignItems="center" sx={{ mt: 2 }}>
      <Stack
        direction="row"
        spacing={1}
        alignItems="center"
        justifyContent="center"
        flexWrap="wrap"
        useFlexGap
      >
        <Chip
          size="small"
          variant="outlined"
          icon={<DnsIcon fontSize="small" />}
          label={`Servidor: ${formatServerHostLabel(configuredUrl)}`}
        />
        {currentModeInfo && (
          <Chip
            size="small"
            color={currentModeInfo.severity}
            label={`${currentModeInfo.badgeLabel} (Gen #${currentIdentity?.generation ?? 1})`}
          />
        )}
      </Stack>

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
            Un fallo de conexión nunca cambia automáticamente el servidor de
            caja. Verifica siempre la identidad y el modo operativo del destino
            antes de guardar.
          </Typography>
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label="Dirección del servidor"
            placeholder="192.168.1.50:3000 o https://pizzatogo-api.herokuapp.com"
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
                severity={destinationMode?.severity ?? "success"}
                sx={{ mb: 1.5 }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  {destinationMode
                    ? destinationMode.badgeLabel
                    : "Conexión verificada"}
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
                {destinationMode && (
                  <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                    {destinationMode.description}
                  </Typography>
                )}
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
