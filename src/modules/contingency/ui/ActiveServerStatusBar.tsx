import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import DnsIcon from "@mui/icons-material/Dns";
import PrintIcon from "@mui/icons-material/Print";
import RefreshIcon from "@mui/icons-material/Refresh";
import RuleIcon from "@mui/icons-material/Rule";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import {
  describeServerOperationalMode,
  formatServerHostLabel,
  getApiBaseUrl,
  probeServerIdentity,
  type ServerIdentityInfo,
} from "../../../shared/api";
import { PERMISSIONS, useAuth } from "../../auth";
import { useCaja } from "../../cash-register";
import { useOrderCommands } from "../../orders";
import { contingencyGateway } from "../api/contingencyGateway";
import { GuidedServerSwitchDialog } from "./GuidedServerSwitchDialog";

export function ActiveServerStatusBar() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { currentShift, refreshCurrentShiftExpenses } = useCaja();
  const { refreshOrders } = useOrderCommands();

  const [identity, setIdentity] = useState<ServerIdentityInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [printerToast, setPrinterToast] = useState<string | null>(null);
  const [testingPrinters, setTestingPrinters] = useState(false);

  const baseUrl = getApiBaseUrl();
  const canManageSettings = hasPermission(PERMISSIONS.SETTINGS_MANAGE);
  const hasElectronServerSetup = Boolean(
    typeof window !== "undefined" && window.runtimeConfig?.getServerSetup,
  );

  const refreshServerAndOperationalState = useCallback(
    async (reloadBusinessData = false) => {
      setLoading(true);
      try {
        const info = await probeServerIdentity(baseUrl, 4000);
        setIdentity(info);
        if (reloadBusinessData) {
          await Promise.all([
            refreshOrders ? refreshOrders().catch(() => []) : Promise.resolve(),
            refreshCurrentShiftExpenses().catch(() => undefined),
          ]);
        }
      } finally {
        setLoading(false);
      }
    },
    [baseUrl, refreshOrders, refreshCurrentShiftExpenses],
  );

  useEffect(() => {
    void refreshServerAndOperationalState(false);
  }, [refreshServerAndOperationalState]);

  const handleQuickPrinterCheck = async () => {
    setTestingPrinters(true);
    try {
      const results = await contingencyGateway.verifyLocalPrinters();
      if (results.length === 0) {
        setPrinterToast(
          "No hay impresoras activas registradas. Configúralas en Periféricos.",
        );
        return;
      }
      const okCount = results.filter((r) => r.reachable).length;
      setPrinterToast(
        `Impresoras locales verificadas: ${okCount}/${results.length} accesibles desde esta terminal.`,
      );
    } finally {
      setTestingPrinters(false);
    }
  };

  const presentation = describeServerOperationalMode(
    identity?.operationalMode,
    identity?.writeEnabled,
  );
  const isNonStandardMode =
    identity !== null && identity.operationalMode !== "local";

  return (
    <>
      <Paper
        elevation={0}
        sx={{
          mb: 3,
          mx: 2,
          px: 2.5,
          py: 1.5,
          borderRadius: 2,
          border: "1px solid",
          borderColor: isNonStandardMode ? `${presentation.severity}.main` : "divider",
          bgcolor: "background.paper",
        }}
      >
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={1.5}
          alignItems={{ xs: "flex-start", md: "center" }}
          justifyContent="space-between"
        >
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
          >
            <Chip
              size="small"
              variant="outlined"
              icon={<DnsIcon fontSize="small" />}
              label={`Servidor activo: ${formatServerHostLabel(baseUrl)}`}
            />
            <Chip
              size="small"
              color={presentation.severity}
              label={`${presentation.badgeLabel}${
                identity ? ` · Gen #${identity.generation}` : ""
              }`}
            />
            {identity && (
              <Typography variant="caption" color="text.secondary">
                Origen: {identity.nodeOriginId}
              </Typography>
            )}
          </Stack>

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button
              size="small"
              variant="text"
              startIcon={
                loading ? <CircularProgress size={14} /> : <RefreshIcon />
              }
              onClick={() => void refreshServerAndOperationalState(true)}
              disabled={loading}
            >
              Actualizar estado
            </Button>

            {isNonStandardMode && (
              <Button
                size="small"
                variant="outlined"
                color="secondary"
                startIcon={
                  testingPrinters ? (
                    <CircularProgress size={14} />
                  ) : (
                    <PrintIcon />
                  )
                }
                onClick={() => void handleQuickPrinterCheck()}
                disabled={testingPrinters}
              >
                Probar impresoras LAN
              </Button>
            )}

            {(hasElectronServerSetup || canManageSettings) && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<SwapHorizIcon />}
                onClick={() => setSwitchOpen(true)}
              >
                Cambiar servidor
              </Button>
            )}

            {canManageSettings && (
              <Button
                size="small"
                variant={isNonStandardMode ? "contained" : "outlined"}
                color={isNonStandardMode ? "warning" : "primary"}
                startIcon={<RuleIcon />}
                onClick={() => navigate("/admin/contingencia")}
              >
                Contingencia y Conciliación
              </Button>
            )}
          </Stack>
        </Stack>

        {isNonStandardMode && (
          <Box sx={{ mt: 1 }}>
            <Alert severity={presentation.severity} sx={{ py: 0.25 }}>
              {presentation.description}
            </Alert>
          </Box>
        )}
      </Paper>

      <GuidedServerSwitchDialog
        open={switchOpen}
        onClose={() => setSwitchOpen(false)}
        hasOpenShift={Boolean(currentShift)}
        currentIdentity={identity}
      />

      <Snackbar
        open={Boolean(printerToast)}
        autoHideDuration={5000}
        onClose={() => setPrinterToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity="info"
          variant="filled"
          onClose={() => setPrinterToast(null)}
        >
          {printerToast}
        </Alert>
      </Snackbar>
    </>
  );
}
