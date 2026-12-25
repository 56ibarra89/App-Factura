import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import PrintIcon from "@mui/icons-material/Print";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import VerifiedIcon from "@mui/icons-material/Verified";
import {
  accessTokenStore,
  describeServerConnection,
  formatServerHostLabel,
  getApiBaseUrl,
  probeServerIdentity,
  type ServerIdentityInfo,
} from "../../../shared/api";
import { sessionStore } from "../../../shared/storage";
import { authSessionGateway } from "../../auth";
import { ordersRealtimeGateway } from "../../orders";
import { contingencyGateway } from "../api/contingencyGateway";
import { terminalServersGateway } from "../api/terminalServersGateway";
import type {
  LocalPrinterVerificationItem,
  ServerKind,
  TargetServerEvaluation,
  TerminalServers,
} from "../model/contingency.types";
import {
  evaluateTargetServerTransition,
  executeGuidedServerSessionReset,
  findServerKindMismatch,
} from "../model/serverTransitionDomain";

interface GuidedServerSwitchDialogProps {
  open: boolean;
  /** Servidor elegido al abrir; su dirección guardada aparece escrita. */
  initialKind: ServerKind;
  onClose: () => void;
  onRemembered: () => void;
  hasOpenShift?: boolean;
  currentIdentity?: ServerIdentityInfo | null;
}

const savedAddress = (servers: TerminalServers | null, kind: ServerKind) =>
  (kind === "local" ? servers?.localUrl : servers?.cloudUrl) ?? "";

export function GuidedServerSwitchDialog({
  open,
  initialKind,
  onClose,
  onRemembered,
  hasOpenShift = false,
  currentIdentity,
}: GuidedServerSwitchDialogProps) {
  const runtime =
    typeof window !== "undefined" ? window.runtimeConfig : undefined;
  const currentBaseUrl = getApiBaseUrl();

  const [address, setAddress] = useState(currentBaseUrl);
  const [kind, setKind] = useState<ServerKind>(initialKind);
  const [servers, setServers] = useState<TerminalServers | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState<TargetServerEvaluation | null>(
    null,
  );
  const [printerChecks, setPrinterChecks] = useState<
    LocalPrinterVerificationItem[] | null
  >(null);
  const [checkingPrinters, setCheckingPrinters] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    setEvaluation(null);
    setPrinterChecks(null);
    setKind(initialKind);
    setServers(null);

    let cancelled = false;
    setBusy(true);
    void terminalServersGateway
      .get()
      .then((saved) => {
        if (cancelled) return;
        setServers(saved);
        setAddress(savedAddress(saved, initialKind));
      })
      .catch(() => {
        if (!cancelled) {
          setError("No se pudo leer la configuración local de esta terminal.");
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialKind, open]);

  const managed = !servers?.editable;

  const handleKindChange = (next: ServerKind) => {
    setKind(next);
    setAddress(savedAddress(servers, next));
    setEvaluation(null);
    setError("");
  };

  const handleVerifyTarget = async () => {
    setBusy(true);
    setError("");
    setEvaluation(null);
    try {
      let resolvedUrl = address.trim();
      let probedIdentity: ServerIdentityInfo | null = null;

      if (runtime?.testServer) {
        const res = await runtime.testServer(resolvedUrl);
        if (!res.success) {
          setError(res.error);
          return;
        }
        resolvedUrl = res.apiBaseUrl;
        if (res.serverInfo) {
          probedIdentity = {
            status: "ok",
            service: res.serverInfo.service,
            nodeOriginId: res.serverInfo.nodeOriginId,
            nodeRole: res.serverInfo.nodeRole,
            operationalMode: res.serverInfo.operationalMode,
            writeEnabled: res.serverInfo.writeEnabled,
            isDraining: false,
            generation: res.serverInfo.generation,
            activeOriginId: res.serverInfo.activeOriginId,
            timestamp: res.serverInfo.timestamp,
          };
        }
      }

      if (!probedIdentity) {
        probedIdentity = await probeServerIdentity(resolvedUrl, 4000);
      }

      const mismatch = findServerKindMismatch(kind, probedIdentity);
      if (mismatch) {
        setError(mismatch);
        return;
      }

      setAddress(resolvedUrl);
      setEvaluation(
        evaluateTargetServerTransition({
          currentBaseUrl,
          targetBaseUrl: resolvedUrl,
          targetIdentity: probedIdentity,
          hasOpenShift,
        }),
      );
    } catch {
      setError(
        "No se pudo verificar el servidor destino. Comprueba la dirección y la red.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPrinters = async () => {
    setCheckingPrinters(true);
    try {
      const items = await contingencyGateway.verifyLocalPrinters();
      setPrinterChecks(items);
    } finally {
      setCheckingPrinters(false);
    }
  };

  /** Guarda la dirección del otro servidor sin cambiar el que está en uso. */
  const handleRemember = async () => {
    if (!evaluation) return;
    setBusy(true);
    setError("");
    try {
      await terminalServersGateway.remember(
        kind,
        evaluation.normalizedTargetUrl,
      );
      onRemembered();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la dirección.",
      );
    } finally {
      setBusy(false);
    }
  };

  const canRemember = Boolean(
    evaluation &&
      servers &&
      kind !== servers.activeKind &&
      evaluation.normalizedTargetUrl !== savedAddress(servers, kind),
  );

  const handleConfirmSwitch = async () => {
    if (!runtime?.saveServer || !evaluation) return;
    setBusy(true);
    setError("");
    try {
      const saved = await runtime.saveServer(
        evaluation.normalizedTargetUrl,
        kind,
      );
      if (!saved.success) {
        setError(saved.error);
        return;
      }

      await executeGuidedServerSessionReset({
        clearAccessToken: () => accessTokenStore.clear(),
        clearElectronToken: window.authAPI
          ? () => window.authAPI!.clearToken()
          : undefined,
        clearAuthSession: () => authSessionGateway.clear(),
        clearSessionStorage: () => sessionStore.clear(),
        resetRealtimeConnection: () =>
          ordersRealtimeGateway.resetConnection?.(),
        dispatchWindowEvent: (name) =>
          window.dispatchEvent(new CustomEvent(name)),
      });

      window.location.hash = "#/";
      window.location.reload();
    } catch {
      setError("No se pudo completar la transición guiada de servidor.");
    } finally {
      setBusy(false);
    }
  };

  const currentPresentation = currentIdentity
    ? describeServerConnection(currentBaseUrl, currentIdentity, true)
    : null;

  const targetPresentation = evaluation?.targetIdentity
    ? describeServerConnection(evaluation.normalizedTargetUrl, evaluation.targetIdentity, true)
    : null;

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>Cambiar servidor de esta computadora</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Alert severity="info">
            <Typography variant="body2">
              <strong>Servidor actual:</strong>{" "}
              {formatServerHostLabel(currentBaseUrl)}
              {currentPresentation
                ? ` · ${currentPresentation.label}`
                : ""}
            </Typography>
            <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
              Regla operativa: un fallo de red nunca cambia el servidor por sí
              solo. La transición requiere verificar primero el destino y
              reiniciar la sesión de esta terminal.
            </Typography>
          </Alert>

          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            color="primary"
            aria-label="Servidor destino"
            value={kind}
            disabled={busy || managed}
            onChange={(_event, value: ServerKind | null) => {
              if (value) handleKindChange(value);
            }}
          >
            <ToggleButton value="local">Servidor local</ToggleButton>
            <ToggleButton value="cloud">Nube</ToggleButton>
          </ToggleButtonGroup>

          <TextField
            fullWidth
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
            value={address}
            disabled={busy || managed}
            helperText={
              managed
                ? "Esta instalación tiene una dirección administrada por entorno o navegador web."
                : "Verifica el destino antes de autorizar el cambio en esta terminal."
            }
            onChange={(e) => {
              setAddress(e.target.value);
              setEvaluation(null);
              setError("");
            }}
          />

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button
              variant="outlined"
              startIcon={
                busy ? <CircularProgress size={16} /> : <VerifiedIcon />
              }
              onClick={() => void handleVerifyTarget()}
              disabled={busy || !address.trim()}
            >
              1. Verificar identidad y modo
            </Button>
            <Button
              variant="outlined"
              color="secondary"
              startIcon={
                checkingPrinters ? (
                  <CircularProgress size={16} />
                ) : (
                  <PrintIcon />
                )
              }
              onClick={() => void handleVerifyPrinters()}
              disabled={checkingPrinters}
            >
              2. Probar impresoras LAN / USB
            </Button>
          </Stack>

          {error && <Alert severity="error">{error}</Alert>}

          {evaluation && (
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                border: "1px solid",
                borderColor: "divider",
                bgcolor: "background.default",
              }}
            >
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                flexWrap="wrap"
                useFlexGap
                sx={{ mb: 1 }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  Destino verificado: {evaluation.normalizedTargetUrl}
                </Typography>
                <Chip
                  size="small"
                  color={targetPresentation?.color ?? "info"}
                  label={targetPresentation?.label ?? evaluation.recommendedUseLabel}
                />
              </Stack>

              {evaluation.targetIdentity && (
                <Typography variant="body2" color="text.secondary">
                  Origen: <strong>{evaluation.targetIdentity.nodeOriginId}</strong>{" "}
                  · Generación:{" "}
                  <strong>#{evaluation.targetIdentity.generation}</strong> ·
                  Escritura de caja:{" "}
                  <strong>
                    {evaluation.targetIdentity.writeEnabled
                      ? "Habilitada"
                      : "Bloqueada"}
                  </strong>
                </Typography>
              )}

              {evaluation.warnings.map((warning, idx) => (
                <Alert key={idx} severity="warning" sx={{ mt: 1.5 }}>
                  {warning}
                </Alert>
              ))}
            </Box>
          )}

          {printerChecks && (
            <>
              <Divider />
              <Box>
                <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                  Impresoras locales desde esta terminal
                </Typography>
                {printerChecks.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No hay impresoras activas configuradas todavía. Puedes
                    registrarlas en Administración → Periféricos.
                  </Typography>
                ) : (
                  <Stack spacing={1}>
                    {printerChecks.map((item) => (
                      <Stack
                        key={item.printerId}
                        direction="row"
                        justifyContent="space-between"
                        alignItems="center"
                        sx={{
                          p: 1,
                          borderRadius: 1.5,
                          border: "1px solid",
                          borderColor: "divider",
                        }}
                      >
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            {item.name} ({item.targetLabel})
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {item.detail}
                          </Typography>
                        </Box>
                        <Chip
                          size="small"
                          color={item.reachable ? "success" : "warning"}
                          label={item.reachable ? "Accesible" : "Revisar"}
                        />
                      </Stack>
                    ))}
                  </Stack>
                )}
              </Box>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Cancelar
        </Button>
        {canRemember && (
          <Button onClick={() => void handleRemember()} disabled={busy}>
            Solo guardar dirección
          </Button>
        )}
        <Button
          variant="contained"
          startIcon={<SwapHorizIcon />}
          disabled={busy || managed || !evaluation || evaluation.isSameServer}
          onClick={() => void handleConfirmSwitch()}
        >
          Cambiar servidor y reiniciar sesión
        </Button>
      </DialogActions>
    </Dialog>
  );
}
