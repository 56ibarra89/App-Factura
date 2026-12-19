import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  Typography,
  Box,
  Switch,
  FormControlLabel,
  Divider,
  Button,
  CircularProgress,
  MenuItem,
  TextField,
  Chip,
  Alert,
  alpha,
} from "@mui/material";
import SettingsBackupRestoreIcon from "@mui/icons-material/SettingsBackupRestore";
import SaveIcon from "@mui/icons-material/Save";
import AutoModeIcon from "@mui/icons-material/AutoMode";
import PointOfSaleIcon from "@mui/icons-material/PointOfSale";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweep";
import type { BackupConfig } from "../api/backupGateway";

interface BackupConfigCardProps {
  config: BackupConfig;
  saving: boolean;
  onSave: (config: Partial<BackupConfig>) => void;
}

export const BackupConfigCard: React.FC<BackupConfigCardProps> = ({
  config,
  saving,
  onSave,
}) => {
  const [enabled, setEnabled] = useState(config.enabled);
  const [hour, setHour] = useState(config.hour);
  const [minute, setMinute] = useState(config.minute);
  const [backupOnShiftClose, setBackupOnShiftClose] = useState(
    config.backupOnShiftClose
  );
  const [retentionDays, setRetentionDays] = useState(config.retentionDays);
  const [minFreeDiskMb, setMinFreeDiskMb] = useState(
    config.minFreeDiskMb ?? 2048
  );
  const [failureAlertThreshold, setFailureAlertThreshold] = useState(
    config.failureAlertThreshold ?? 2
  );

  useEffect(() => {
    setEnabled(config.enabled);
    setHour(config.hour);
    setMinute(config.minute);
    setBackupOnShiftClose(config.backupOnShiftClose);
    setRetentionDays(config.retentionDays);
    setMinFreeDiskMb(config.minFreeDiskMb ?? 2048);
    setFailureAlertThreshold(config.failureAlertThreshold ?? 2);
  }, [config]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      enabled,
      hour,
      minute,
      backupOnShiftClose,
      retentionDays,
      minFreeDiskMb,
      failureAlertThreshold,
    });
  };

  const hasChanges =
    enabled !== config.enabled ||
    hour !== config.hour ||
    minute !== config.minute ||
    backupOnShiftClose !== config.backupOnShiftClose ||
    retentionDays !== config.retentionDays ||
    minFreeDiskMb !== (config.minFreeDiskMb ?? 2048) ||
    failureAlertThreshold !== (config.failureAlertThreshold ?? 2);

  return (
    <Card
      elevation={0}
      sx={{
        borderRadius: 3,
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.paper",
        height: "100%",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <CardContent sx={{ p: 3, flexGrow: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1 }}>
          <Box
            sx={{
              p: 1,
              borderRadius: 2,
              bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
              color: "primary.main",
              display: "flex",
            }}
          >
            <SettingsBackupRestoreIcon />
          </Box>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              Automatización y Retención
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Reglas inteligentes para proteger tus datos sin intervención manual
            </Typography>
          </Box>
        </Box>

        <Divider sx={{ my: 2.5 }} />

        <Box component="form" onSubmit={handleSubmit}>
          {/* Opción 1: Respaldo nocturno programado */}
          <Box sx={{ mb: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <AutoModeIcon color="primary" fontSize="small" />
                <Typography variant="subtitle2" fontWeight={700}>
                  Respaldo Diario Nocturno
                </Typography>
              </Box>
              <FormControlLabel
                control={
                  <Switch
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    color="primary"
                  />
                }
                label=""
                sx={{ m: 0 }}
              />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
              Ejecuta un volcado completo de la base de datos a la hora de menor actividad comercial.
            </Typography>

            {enabled && (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, alignItems: "flex-start", mt: 1, bgcolor: "action.hover", p: 1.5, borderRadius: 2 }}>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, width: "100%" }}>
                  <TextField
                    select
                    size="small"
                    label="Hora"
                    value={hour}
                    onChange={(e) => setHour(Number(e.target.value))}
                    sx={{ flex: "1 1 130px", minWidth: 130, bgcolor: "background.paper" }}
                  >
                    {Array.from({ length: 24 }).map((_, i) => (
                      <MenuItem key={i} value={i}>
                        {String(i).padStart(2, "0")}:00
                      </MenuItem>
                    ))}
                  </TextField>

                  <TextField
                    select
                    size="small"
                    label="Minuto"
                    value={minute}
                    onChange={(e) => setMinute(Number(e.target.value))}
                    sx={{ flex: "1 1 110px", minWidth: 110, bgcolor: "background.paper" }}
                  >
                    {[0, 15, 30, 45].map((m) => (
                      <MenuItem key={m} value={m}>
                        :{String(m).padStart(2, "0")}
                      </MenuItem>
                    ))}
                  </TextField>
                </Box>

                <Chip
                  label={`Hora programada: ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`}
                  color="primary"
                  variant="outlined"
                  size="small"
                  sx={{ fontWeight: 600 }}
                />
                <Typography variant="caption" color="text.secondary">
                  Formato de 24 horas
                </Typography>
              </Box>
            )}
          </Box>

          <Divider sx={{ my: 2.5 }} />

          {/* Opción 2: Respaldo al cierre de caja */}
          <Box sx={{ mb: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <PointOfSaleIcon color="primary" fontSize="small" />
                <Typography variant="subtitle2" fontWeight={700}>
                  Respaldo al Cierre de Caja
                </Typography>
              </Box>
              <FormControlLabel
                control={
                  <Switch
                    checked={backupOnShiftClose}
                    onChange={(e) => setBackupOnShiftClose(e.target.checked)}
                    color="primary"
                  />
                }
                label=""
                sx={{ m: 0 }}
              />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Genera automáticamente una copia de seguridad cada vez que un cajero realiza el cierre final de su turno.
            </Typography>
          </Box>

          <Divider sx={{ my: 2.5 }} />

          {/* Opción 3: Política de Retención y Alertas */}
          <Box sx={{ mb: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
              <DeleteSweepIcon color="primary" fontSize="small" />
              <Typography variant="subtitle2" fontWeight={700}>
                Política de Retención y Alertas
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Las copias de seguridad anteriores al período seleccionado serán depuradas automáticamente y se vigilará el espacio disponible.
            </Typography>

            <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", mb: 2 }}>
              {[15, 30, 60].map((days) => (
                <Chip
                  key={days}
                  label={`${days} días`}
                  clickable
                  color={retentionDays === days ? "primary" : "default"}
                  variant={retentionDays === days ? "filled" : "outlined"}
                  onClick={() => setRetentionDays(days)}
                  sx={{ fontWeight: 700, px: 1 }}
                />
              ))}
            </Box>

            <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
              <TextField
                size="small"
                type="number"
                label="Aviso disco libre mín. (MB)"
                inputProps={{ min: 128, step: 256 }}
                value={minFreeDiskMb}
                onChange={(e) =>
                  setMinFreeDiskMb(Math.max(128, Number(e.target.value) || 128))
                }
                sx={{ flex: "1 1 170px" }}
              />
              <TextField
                size="small"
                type="number"
                label="Fallos seguidos para alerta"
                inputProps={{ min: 1, max: 20 }}
                value={failureAlertThreshold}
                onChange={(e) =>
                  setFailureAlertThreshold(
                    Math.min(20, Math.max(1, Number(e.target.value) || 1))
                  )
                }
                sx={{ flex: "1 1 170px" }}
              />
            </Box>
          </Box>

          <Alert severity="info" sx={{ mb: 3, borderRadius: 2 }}>
            Los snapshots de seguridad preventivos generados antes de una restauración se protegen y no se eliminan durante la limpieza estándar.
          </Alert>

          <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              type="submit"
              variant="contained"
              color="primary"
              disabled={saving || !hasChanges}
              startIcon={
                saving ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <SaveIcon />
                )
              }
              sx={{
                borderRadius: 2,
                px: 3,
                textTransform: "none",
                fontWeight: 700,
              }}
            >
              {saving ? "Guardando..." : "Guardar Reglas"}
            </Button>
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};
