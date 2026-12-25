import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import CloudSyncIcon from "@mui/icons-material/CloudSync";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import LockOpenIcon from "@mui/icons-material/LockOpen";
import LockPersonIcon from "@mui/icons-material/LockPerson";
import PrintIcon from "@mui/icons-material/Print";
import RefreshIcon from "@mui/icons-material/Refresh";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import {
  describeServerConnection,
  describeServerOperationalMode,
  formatServerHostLabel,
  getApiBaseUrl,
  probeServerIdentity,
  type ServerIdentityInfo,
} from "../../../shared/api";
import { formatBusinessDateTime } from "../../../shared/format";
import { PageHeader } from "../../../shared/ui";
import { useCaja } from "../../cash-register";
import { checkBackendHealthApi } from "../../health";
import { contingencyGateway } from "../api/contingencyGateway";
import { useServersConfig } from "../hooks/useServersConfig";
import { useSyncOverview } from "../hooks/useSyncOverview";
import { resolvePendingAuthorityAction } from "../model/cloudActivationDomain";
import { needsReturnToLocalCheck } from "../model/syncOverviewDomain";
import type {
  CutoverVerificationReport,
  LocalPrinterVerificationItem,
  PullFromHerokuResult,
  ReconciliationItem,
  ReconciliationListResponse,
  ReconciliationResolutionAction,
  ServerKind,
  WriteAuthoritySnapshot,
} from "../model/contingency.types";
import { ActivateCloudDialog } from "../ui/ActivateCloudDialog";
import { GuidedServerSwitchDialog } from "../ui/GuidedServerSwitchDialog";
import { ServersConfigPanel } from "../ui/ServersConfigPanel";
import { ServersOverviewPanel } from "../ui/ServersOverviewPanel";
import { UncertainEntitiesPanel } from "../ui/UncertainEntitiesPanel";

export default function ContingencyManagementPage() {
  const navigate = useNavigate();
  const { currentShift } = useCaja();
  const baseUrl = getApiBaseUrl();

  const [authority, setAuthority] = useState<WriteAuthoritySnapshot | null>(
    null,
  );
  const [identity, setIdentity] = useState<ServerIdentityInfo | null>(null);
  const [reachable, setReachable] = useState<boolean | null>(null);
  const [reconciliation, setReconciliation] =
    useState<ReconciliationListResponse | null>(null);
  const [cutover, setCutover] = useState<CutoverVerificationReport | null>(
    null,
  );
  const [printers, setPrinters] = useState<
    LocalPrinterVerificationItem[] | null
  >(null);
  const [pullResult, setPullResult] = useState<PullFromHerokuResult | null>(
    null,
  );

  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [switchDialogOpen, setSwitchDialogOpen] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<ServerKind>("local");
  const serversConfig = useServersConfig();
  const localOnly = serversConfig.cloud?.mode === "LOCAL_ONLY";
  const cloudOnly = serversConfig.cloud?.mode === "CLOUD_ONLY";
  const syncOverview = useSyncOverview(authority, localOnly, cloudOnly);

  const openSwitchDialog = (target: ServerKind) => {
    setSwitchTarget(target);
    setSwitchDialogOpen(true);
  };

  // Diálogo de resolución de elemento en Bandeja de Conciliación
  const [selectedItem, setSelectedItem] = useState<ReconciliationItem | null>(
    null,
  );
  const [resolutionAction, setResolutionAction] =
    useState<ReconciliationResolutionAction>("KEEP_CLOUD");
  const [resolutionNotes, setResolutionNotes] = useState("");

  // Diálogo de acción crítica de autoridad (cierre Heroku / reapertura Local)
  const [confirmMode, setConfirmMode] = useState<
    "close_heroku" | "reopen_local" | "fence_local" | "confirm_local" | null
  >(null);
  const [confirmReason, setConfirmReason] = useState("");
  const [cloudNotOperating, setCloudNotOperating] = useState(false);
  const [activateDialogOpen, setActivateDialogOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [statusSnap, serverInfo, ready, reconList] =
        await Promise.all([
          contingencyGateway.getAuthorityStatus().catch((err: unknown) => {
            setErrorMessage(err instanceof Error ? err.message : "No se pudo consultar el estado de autoridad.");
            return null;
          }),
          probeServerIdentity(baseUrl, 4000),
          baseUrl ? checkBackendHealthApi() : Promise.resolve(false),
          contingencyGateway.listReconciliation().catch(() => null),
        ]);
      const cutoverRep = needsReturnToLocalCheck(statusSnap)
        ? await contingencyGateway.getCutoverVerification().catch(() => null)
        : null;
      setAuthority(statusSnap);
      setIdentity(serverInfo);
      setReachable(ready);
      setReconciliation(reconList);
      setCutover(cutoverRep);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "No se pudo consultar el estado de autoridad y conciliación.",
      );
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePullFromHeroku = async () => {
    setActionBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await contingencyGateway.pullFromHeroku(25);
      setPullResult(res);
      setSuccessMessage(
        `Sincronización inversa completada: ${res.eventsApplied} evento(s) aplicados sin efectos secundarios, ${res.quarantinedLocalEventsCount} cambio(s) locales previos aislados en la Bandeja de Conciliación.`,
      );
      await loadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "No se pudieron descargar los lotes de contingencia desde Heroku.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleVerifyPrinters = async () => {
    setActionBusy(true);
    try {
      const items = await contingencyGateway.verifyLocalPrinters();
      setPrinters(items);
    } finally {
      setActionBusy(false);
    }
  };

  const handleResolveItem = async () => {
    if (!selectedItem || !resolutionNotes.trim()) return;
    setActionBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await contingencyGateway.resolveReconciliation(
        selectedItem.id,
        resolutionAction,
        resolutionNotes.trim(),
      );
      setSelectedItem(null);
      setResolutionNotes("");
      setSuccessMessage("Elemento de conciliación resuelto y auditado.");
      await loadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "No se pudo resolver el elemento de conciliación.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleExecuteAuthorityAction = async () => {
    if (!confirmMode || !confirmReason.trim()) return;
    if (confirmMode === "confirm_local" && !cloudNotOperating) return;
    setActionBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      if (confirmMode === "close_heroku") {
        const res = await contingencyGateway.returnHerokuToQuery(
          confirmReason.trim(),
        );
        setSuccessMessage(
          `Período de escritura en Heroku cerrado (secuencia final: ${
            res.finalContingencySequence ?? 0
          }). Ahora conecta la administración al servidor local para descargar el último lote y reabrir local.`,
        );
      } else if (confirmMode === "reopen_local") {
        const res = await contingencyGateway.reopenLocal(confirmReason.trim());
        setSuccessMessage(
          `Corte coordinado completado. El servidor local reabrió en Generación #${res.snapshot.generation} (${res.requeuedLocalEventsCount} evento(s) locales reencolados hacia Heroku). Ya puedes pasar las terminales a local.`,
        );
      } else if (confirmMode === "fence_local") {
        const res = await contingencyGateway.fenceLocal(confirmReason.trim());
        setSuccessMessage(
          `Servidor local aislado correctamente. Token de aislamiento: ${
            res.snapshot.fenceToken ?? "N/A"
          }.`,
        );
      } else if (confirmMode === "confirm_local") {
        await contingencyGateway.confirmLocalAuthority(confirmReason.trim());
        setSuccessMessage("Servidor local habilitado. Ya puedes usar la caja.");
      }
      setConfirmMode(null);
      setConfirmReason("");
      setCloudNotOperating(false);
      await loadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "No se pudo completar la transición de autoridad.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const modeInfo = describeServerOperationalMode(
    authority?.operationalMode,
    authority?.writeEnabled,
  );
  const connection = describeServerConnection(baseUrl, identity, reachable);
  const isReceiverNode = authority?.nodeRole === "receiver";
  const pendingAction = resolvePendingAuthorityAction(authority);
  // En «Solo nube» el regreso se hace desde «Configurar servidores», con la copia completa.
  const isLocalRecovery = !cloudOnly && needsReturnToLocalCheck(authority);

  return (
    <Box
      minHeight="100vh"
      sx={{
        bgcolor: "background.default",
        pt: 3,
        pb: 6,
        px: { xs: 2, md: 5 },
      }}
    >
      <PageHeader
        title="Servidor y contingencia"
        startContent={
          <Button
            variant="outlined"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate("/admin")}
          >
            Configuración del Sistema
          </Button>
        }
        actions={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button
              variant="outlined"
              startIcon={
                loading ? <CircularProgress size={16} /> : <RefreshIcon />
              }
              onClick={() => {
                void loadAll();
                syncOverview.refresh();
                serversConfig.refresh();
              }}
              disabled={loading || actionBusy}
            >
              Actualizar
            </Button>
            <Button
              variant="outlined"
              color="secondary"
              startIcon={<PrintIcon />}
              onClick={() => void handleVerifyPrinters()}
              disabled={actionBusy}
            >
              Verificar impresoras LAN / USB
            </Button>
            <Button
              variant="contained"
              startIcon={<SwapHorizIcon />}
              onClick={() =>
                openSwitchDialog(
                  serversConfig.servers?.activeKind === "local"
                    ? "cloud"
                    : "local",
                )
              }
            >
              Cambiar servidor
            </Button>
          </Stack>
        }
      />

      <Stack spacing={3}>
        {errorMessage && (
          <Alert severity="error" onClose={() => setErrorMessage(null)}>
            {errorMessage}
          </Alert>
        )}
        {successMessage && (
          <Alert severity="success" onClose={() => setSuccessMessage(null)}>
            {successMessage}
          </Alert>
        )}

        <ServersConfigPanel
          data={serversConfig}
          onSwitch={openSwitchDialog}
          onEditLocal={() => openSwitchDialog("local")}
          onChanged={() => {
            void loadAll();
            syncOverview.refresh();
          }}
        />

        <ServersOverviewPanel
          data={syncOverview}
          localOnly={localOnly}
          cloudOnly={cloudOnly}
        />

        {/* 1. Servidor al que está conectada esta terminal */}
        <Paper
          elevation={0}
          sx={{
            p: 3,
            borderRadius: 2,
            border: "1px solid",
            borderColor: "divider",
          }}
        >
          <Stack
            direction={{ xs: "column", md: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", md: "center" }}
            spacing={2}
          >
            <Box>
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                flexWrap="wrap"
                useFlexGap
                sx={{ mb: 1 }}
              >
                <Typography variant="h6" fontWeight={800}>
                  Esta computadora usa: {formatServerHostLabel(baseUrl)}
                </Typography>
                <Chip
                  color={connection.color}
                  label={connection.label}
                />
                {authority?.diskFenceActive && (
                  <Chip
                    color="error"
                    variant="outlined"
                    label="Bloqueo en disco activo (.pos-write-authority-fence)"
                  />
                )}
              </Stack>
              {authority && authority.operationalMode !== "local" && (
                <Typography variant="body2" color="text.secondary">
                  {modeInfo.description}
                </Typography>
              )}
              {authority && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                  sx={{ mt: 0.75 }}
                >
                  Nodo: <strong>{authority.nodeOriginId}</strong> ({authority.nodeRole}) ·
                  Escritura comercial:{" "}
                  <strong>
                    {authority.writeEnabled ? "Habilitada" : "Bloqueada"}
                  </strong>
                  {authority.fenceToken
                    ? ` · Fence token: ${authority.fenceToken}`
                    : ""}
                  {authority.authorizedBy
                    ? ` · Autorizado por: ${authority.authorizedBy}`
                    : ""}
                </Typography>
              )}
            </Box>

            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {!isReceiverNode && authority?.operationalMode === "local" && (
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<LockPersonIcon />}
                  onClick={() => setConfirmMode("fence_local")}
                  disabled={actionBusy}
                >
                  Aislar servidor local
                </Button>
              )}

              {pendingAction === "confirm_local" && (
                <Button
                  variant="contained"
                  color="warning"
                  startIcon={<LockOpenIcon />}
                  onClick={() => setConfirmMode("confirm_local")}
                  disabled={actionBusy}
                >
                  Habilitar servidor local
                </Button>
              )}

              {pendingAction === "activate_heroku" && (
                <Button
                  variant="contained"
                  color="warning"
                  startIcon={<CloudSyncIcon />}
                  onClick={() => setActivateDialogOpen(true)}
                  disabled={actionBusy}
                >
                  Activar la nube
                </Button>
              )}

              {isReceiverNode &&
                authority?.operationalMode === "contingency" && (
                  <Button
                    variant="contained"
                    color="warning"
                    startIcon={<LockPersonIcon />}
                    onClick={() => setConfirmMode("close_heroku")}
                    disabled={actionBusy}
                  >
                    Cerrar contingencia en Heroku
                  </Button>
                )}

              {isLocalRecovery && (
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<CloudDownloadIcon />}
                  onClick={() => void handlePullFromHeroku()}
                  disabled={actionBusy}
                >
                  Descargar operaciones de Heroku
                </Button>
              )}
            </Stack>
          </Stack>

          {pullResult && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Lotes descargados: <strong>{pullResult.batchesPulled}</strong> ·
              Eventos aplicados: <strong>{pullResult.eventsApplied}</strong> ·
              Ya confirmados: <strong>{pullResult.eventsAlreadyConfirmed}</strong> ·
              Secuencia remota aplicada:{" "}
              <strong>
                {pullResult.localAppliedRemoteSequence} /{" "}
                {pullResult.remoteHighestSequence}
              </strong>{" "}
              · Pendientes en Bandeja de Conciliación:{" "}
              <strong>{pullResult.pendingReconciliationCount}</strong>
            </Alert>
          )}
        </Paper>

        {isReceiverNode && authority && (
          <UncertainEntitiesPanel
            authority={authority}
            onReviewed={setAuthority}
          />
        )}

        {/* Verificación de impresoras LAN/USB */}
        {printers && (
          <Paper
            elevation={0}
            sx={{
              p: 3,
              borderRadius: 2,
              border: "1px solid",
              borderColor: "divider",
            }}
          >
            <Typography variant="h6" fontWeight={700} gutterBottom>
              Estado de impresoras locales desde esta terminal Electron
            </Typography>
            {printers.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No hay impresoras activas configuradas.
              </Typography>
            ) : (
              <Stack spacing={1}>
                {printers.map((item) => (
                  <Stack
                    key={item.printerId}
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{
                      p: 1.25,
                      borderRadius: 1.5,
                      border: "1px solid",
                      borderColor: "divider",
                    }}
                  >
                    <Box>
                      <Typography variant="body2" fontWeight={700}>
                        {item.name} — {item.targetLabel} ({item.role})
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {item.detail}
                      </Typography>
                    </Box>
                    <Chip
                      size="small"
                      color={item.reachable ? "success" : "warning"}
                      label={item.reachable ? "Disponible" : "Sin conexión"}
                    />
                  </Stack>
                ))}
              </Stack>
            )}
          </Paper>
        )}

        {/* 2. Bandeja de Conciliación */}
        <Paper
          elevation={0}
          sx={{
            p: 3,
            borderRadius: 2,
            border: "1px solid",
            borderColor: "divider",
          }}
        >
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            sx={{ mb: 2 }}
          >
            <Box>
              <Typography variant="h6" fontWeight={800}>
                Bandeja de Conciliación (Operaciones locales no replicadas antes
                de la caída)
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Todo cambio local posterior al último lote confirmado por Heroku
                debe revisarse contra comprobantes físicos y estado de caja
                antes de reabrir la escritura local.
              </Typography>
            </Box>
            <Chip
              color={
                (reconciliation?.pendingReviewCount ?? 0) > 0
                  ? "error"
                  : "success"
              }
              label={`Pendientes: ${reconciliation?.pendingReviewCount ?? 0} · Resueltos: ${
                reconciliation?.resolvedCount ?? 0
              }`}
            />
          </Stack>

          {!reconciliation || reconciliation.items.length === 0 ? (
            <Alert severity="success">
              No existen conflictos ni operaciones locales pendientes en la
              Bandeja de Conciliación.
            </Alert>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Secuencia</TableCell>
                    <TableCell>Fecha Comercial</TableCell>
                    <TableCell>Tipo / Conflicto</TableCell>
                    <TableCell>Detalle Comercial</TableCell>
                    <TableCell>Estado</TableCell>
                    <TableCell align="right">Acción</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {reconciliation.items.map((item) => {
                    const isPending = item.status === "PENDING_REVIEW";
                    return (
                      <TableRow key={item.id} hover>
                        <TableCell>
                          #{item.sequenceNumber} (Gen {item.generation})
                        </TableCell>
                        <TableCell>{item.businessDate}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            variant="outlined"
                            color={isPending ? "warning" : "default"}
                            label={item.conflictCode}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>
                            {item.summary}
                          </Typography>
                          {item.resolutionNotes && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              display="block"
                            >
                              Resolución ({item.resolvedBy}):{" "}
                              {item.resolutionNotes}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            color={isPending ? "error" : "success"}
                            label={
                              isPending ? "Pendiente de revisión" : item.status
                            }
                          />
                        </TableCell>
                        <TableCell align="right">
                          {isPending && (
                            <Button
                              size="small"
                              variant="contained"
                              onClick={() => {
                                setSelectedItem(item);
                                setResolutionAction(
                                  item.invoiceNumber
                                    ? "REQUEUE_LOCAL"
                                    : "KEEP_CLOUD",
                                );
                                setResolutionNotes("");
                              }}
                            >
                              Conciliar
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>

        {/* 3. Verificación previa al Corte Coordinado y Regreso a Local (Fase 6) */}
        {cutover && isLocalRecovery && (
          <Paper
            elevation={0}
            sx={{
              p: 3,
              borderRadius: 2,
              border: "1px solid",
              borderColor: "divider",
            }}
          >
            <Stack
              direction={{ xs: "column", md: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", md: "center" }}
              spacing={2}
              sx={{ mb: 2 }}
            >
              <Box>
                <Typography variant="h6" fontWeight={800}>
                  Verificación de Corte Coordinado (Regreso a Servidor Local)
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Día comercial America/Managua:{" "}
                  <strong>{cutover.businessDate}</strong> · Verificado:{" "}
                  {formatBusinessDateTime(new Date(cutover.verifiedAt))}
                </Typography>
              </Box>

              <Button
                variant="contained"
                color="success"
                startIcon={<LockOpenIcon />}
                disabled={!cutover.readyToReopenLocal || actionBusy}
                onClick={() => setConfirmMode("reopen_local")}
              >
                Autorizar reapertura local (Gen #
                {cutover.suggestedNextLocalGeneration})
              </Button>
            </Stack>

            <Stack
              direction={{ xs: "column", md: "row" }}
              spacing={2}
              sx={{ mb: 2 }}
            >
              <Paper
                variant="outlined"
                sx={{ p: 2, flex: 1, borderRadius: 1.5 }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  Resumen Comercial del Día ({cutover.businessDate})
                </Typography>
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  Ventas cobradas:{" "}
                  <strong>
                    {cutover.commercialSummary.todayPaidOrdersCount}
                  </strong>{" "}
                  (C$
                  {cutover.commercialSummary.todayTotalBilledNio.toFixed(2)}) ·
                  Anuladas:{" "}
                  <strong>
                    {cutover.commercialSummary.todayCancelledOrdersCount}
                  </strong>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Pedidos abiertos:{" "}
                  {cutover.commercialSummary.openOrdersCount} · Mesas ocupadas:{" "}
                  {cutover.commercialSummary.occupiedTablesCount} · Turnos
                  abiertos: {cutover.commercialSummary.openShiftsCount}
                </Typography>
                {cutover.commercialSummary.todayPaymentsByCurrency.length >
                  0 && (
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ mt: 1 }}
                    flexWrap="wrap"
                    useFlexGap
                  >
                    {cutover.commercialSummary.todayPaymentsByCurrency.map(
                      (c) => (
                        <Chip
                          key={c.currency}
                          size="small"
                          variant="outlined"
                          icon={<FactCheckIcon fontSize="small" />}
                          label={`${c.currency}: ${c.originalAmount.toFixed(2)} (Equiv. C$${c.baseAmountNio.toFixed(2)})`}
                        />
                      ),
                    )}
                  </Stack>
                )}
              </Paper>

              <Paper
                variant="outlined"
                sx={{ p: 2, flex: 1, borderRadius: 1.5 }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  Invariantes de Integridad y Estado de Heroku
                </Typography>
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  Mesas con cuentas duplicadas:{" "}
                  <strong>{cutover.duplicateActiveTables.length}</strong> ·
                  Facturas duplicadas:{" "}
                  <strong>{cutover.duplicateInvoiceNumbers.length}</strong>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Heroku cerrado a solo consulta:{" "}
                  <strong>
                    {!cutover.remoteVerification.checked
                      ? "Sin configuración remota"
                      : cutover.remoteVerification.remoteWriteEnabled === false
                        ? "Sí (Solo Lectura)"
                        : "No (Aún activo o sin conexión)"}
                  </strong>
                </Typography>
                {cutover.remoteVerification.checked && (
                  <Typography variant="caption" color="text.secondary">
                    Secuencia de contingencia aplicada en local:{" "}
                    {cutover.remoteVerification.localAppliedRemoteSequence} de{" "}
                    {cutover.remoteVerification.remoteHighestSequence ?? "?"}
                  </Typography>
                )}
              </Paper>
            </Stack>

            {cutover.blockingReasons.length > 0 ? (
              <Alert severity="warning">
                <Typography variant="subtitle2" fontWeight={700}>
                  Requisitos pendientes antes de reabrir el servidor local:
                </Typography>
                {cutover.blockingReasons.map((reason, idx) => (
                  <Typography key={idx} variant="body2">
                    • {reason}
                  </Typography>
                ))}
              </Alert>
            ) : (
              <Alert severity="success">
                Verificación superada sin conflictos pendientes, sin cuentas
                duplicadas por mesa y con el último lote de contingencia
                aplicado. Listo para reabrir el servidor local.
              </Alert>
            )}
          </Paper>
        )}
      </Stack>

      {/* Diálogo para resolver un elemento de la Bandeja de Conciliación */}
      <Dialog
        open={Boolean(selectedItem)}
        onClose={() => !actionBusy && setSelectedItem(null)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Conciliar operación local previa a la caída</DialogTitle>
        <DialogContent dividers>
          {selectedItem && (
            <Stack spacing={2}>
              <Alert severity="warning">{selectedItem.summary}</Alert>

              <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
                <Paper variant="outlined" sx={{ p: 1.5, flex: 1 }}>
                  <Typography variant="caption" fontWeight={700}>
                    Snapshot local previo a la caída
                  </Typography>
                  <Box
                    component="pre"
                    sx={{
                      mt: 1,
                      p: 1,
                      maxHeight: 200,
                      overflow: "auto",
                      fontSize: "0.75rem",
                      bgcolor: "background.default",
                      borderRadius: 1,
                    }}
                  >
                    {JSON.stringify(selectedItem.localPayload, null, 2)}
                  </Box>
                </Paper>
                <Paper variant="outlined" sx={{ p: 1.5, flex: 1 }}>
                  <Typography variant="caption" fontWeight={700}>
                    Estado actual tras contingencia en nube
                  </Typography>
                  <Box
                    component="pre"
                    sx={{
                      mt: 1,
                      p: 1,
                      maxHeight: 200,
                      overflow: "auto",
                      fontSize: "0.75rem",
                      bgcolor: "background.default",
                      borderRadius: 1,
                    }}
                  >
                    {JSON.stringify(selectedItem.cloudSnapshot ?? {}, null, 2)}
                  </Box>
                </Paper>
              </Stack>

              <Divider />

              <FormControl fullWidth>
                <InputLabel id="recon-action-label">
                  Decisión de conciliación
                </InputLabel>
                <Select
                  labelId="recon-action-label"
                  label="Decisión de conciliación"
                  value={resolutionAction}
                  onChange={(e) =>
                    setResolutionAction(
                      e.target.value as ReconciliationResolutionAction,
                    )
                  }
                >
                  <MenuItem value="KEEP_CLOUD">
                    Prevalece operación en nube (descartar borrador local no
                    cobrado y liberar vínculo de mesa duplicado)
                  </MenuItem>
                  <MenuItem value="REQUEUE_LOCAL">
                    Conservar operación local confirmada y reenviarla a Heroku
                    al reabrir (sin colisión de factura)
                  </MenuItem>
                  <MenuItem value="MANUAL_ADJUSTMENT">
                    Ajuste manual auditado con respaldo en comprobantes y arqueo
                  </MenuItem>
                </Select>
              </FormControl>

              <TextField
                fullWidth
                multiline
                minRows={2}
                label="Notas obligatorias de verificación (recibos físicos, mesa o arqueo)"
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setSelectedItem(null)}
            disabled={actionBusy}
          >
            Cancelar
          </Button>
          <Button
            variant="contained"
            disabled={actionBusy || !resolutionNotes.trim()}
            onClick={() => void handleResolveItem()}
          >
            Registrar conciliación
          </Button>
        </DialogActions>
      </Dialog>

      {/* Diálogo de confirmación de transición de autoridad */}
      <Dialog
        open={Boolean(confirmMode)}
        onClose={() => {
          if (actionBusy) return;
          setConfirmMode(null);
          setCloudNotOperating(false);
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          {confirmMode === "close_heroku"
            ? "Cerrar período de contingencia en Heroku"
            : confirmMode === "reopen_local"
              ? "Autorizar reapertura del servidor local"
              : confirmMode === "confirm_local"
                ? "Habilitar el servidor local sin internet"
                : "Aislar servidor local para contingencia"}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Alert severity="warning">
              {confirmMode === "close_heroku"
                ? "Heroku drenará las peticiones en vuelo y volverá a modo Consulta Remota (solo lectura). Pausa las cajas antes de confirmar."
                : confirmMode === "reopen_local"
                  ? "Se eliminará el bloqueo local en disco, se abrirá una nueva generación de autoridad local y se reanudará el envío hacia Heroku."
                  : confirmMode === "confirm_local"
                    ? "El servidor arrancó sin internet y no pudo comprobar si la nube está operando. Si alguien la activó, no continúes: habría dos cajas separadas."
                    : "El servidor local drenará escrituras en curso, guardará un bloqueo en disco y rechazará nuevas operaciones de caja."}
            </Alert>
            <TextField
              fullWidth
              multiline
              minRows={2}
              label="Motivo y referencia operativa para la bitácora"
              value={confirmReason}
              onChange={(e) => setConfirmReason(e.target.value)}
            />
            {confirmMode === "confirm_local" && (
              <FormControlLabel
                control={
                  <Checkbox
                    checked={cloudNotOperating}
                    onChange={(_event, checked) =>
                      setCloudNotOperating(checked)
                    }
                  />
                }
                label="Confirmo que nadie activó la nube ni está cobrando en ella"
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              setConfirmMode(null);
              setCloudNotOperating(false);
            }}
            disabled={actionBusy}
          >
            Cancelar
          </Button>
          <Button
            variant="contained"
            color={confirmMode === "reopen_local" ? "success" : "warning"}
            disabled={
              actionBusy ||
              !confirmReason.trim() ||
              (confirmMode === "confirm_local" && !cloudNotOperating)
            }
            onClick={() => void handleExecuteAuthorityAction()}
          >
            Confirmar
          </Button>
        </DialogActions>
      </Dialog>

      <ActivateCloudDialog
        open={activateDialogOpen}
        featureEnabled={authority?.contingencyFeatureEnabled === true}
        onClose={() => setActivateDialogOpen(false)}
        onActivated={() => {
          setActivateDialogOpen(false);
          setErrorMessage(null);
          setSuccessMessage(
            "La nube está operando por emergencia. No enciendas la caja local hasta cerrar este período.",
          );
          void loadAll();
        }}
      />

      <GuidedServerSwitchDialog
        open={switchDialogOpen}
        initialKind={switchTarget}
        onClose={() => setSwitchDialogOpen(false)}
        onRemembered={() => {
          setSwitchDialogOpen(false);
          void serversConfig.loadServers();
        }}
        hasOpenShift={Boolean(currentShift)}
        currentIdentity={identity}
      />
    </Box>
  );
}
