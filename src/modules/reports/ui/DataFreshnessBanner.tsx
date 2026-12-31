import { Alert, AlertTitle, Chip, Stack, Typography } from "@mui/material";
import CloudDoneIcon from "@mui/icons-material/CloudDone";
import StorageIcon from "@mui/icons-material/Storage";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  describeOwnerFreshness,
  shouldSurfaceCapacityWarning,
  shouldSurfaceFreshness,
} from "../model/dataFreshness";
import type { OwnerCapacitySummary, OwnerFreshnessSummary } from "../model/ownerPortal.types";

interface DataFreshnessBannerProps {
  freshness: OwnerFreshnessSummary | null;
  capacity: OwnerCapacitySummary | null;
}

/** Avisa si los datos vienen de la nube o si su base se está llenando. En el local no muestra nada. */
export function DataFreshnessBanner({ freshness, capacity }: DataFreshnessBannerProps) {
  const showFreshness = shouldSurfaceFreshness(freshness);
  const showCapacity = shouldSurfaceCapacityWarning(capacity);
  if (!showFreshness && !showCapacity) return null;

  const presentation = describeOwnerFreshness(freshness);
  const isCritical = capacity?.alertLevel === "CRITICAL_85";

  return (
    <Stack spacing={1.5} sx={{ mb: 3 }}>
      {showFreshness && (
        <Alert
          severity={presentation.severity}
          icon={presentation.severity === "success" ? <CloudDoneIcon fontSize="inherit" /> : undefined}
          sx={{ borderRadius: 2 }}
        >
          <AlertTitle sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
            <Typography component="span" variant="subtitle2" fontWeight={700}>
              {presentation.modeBadgeLabel}
            </Typography>
            <Chip
              size="small"
              label={presentation.statusBadgeLabel}
              color={presentation.severity}
              variant="outlined"
            />
            <Typography component="span" variant="caption" color="text.secondary">
              {presentation.lastUpdatedText}
            </Typography>
          </AlertTitle>
          <Typography variant="body2">{presentation.headline}</Typography>
        </Alert>
      )}

      {showCapacity && capacity && (
        <Alert
          severity={isCritical ? "error" : "warning"}
          icon={isCritical ? <WarningAmberIcon fontSize="inherit" /> : <StorageIcon fontSize="inherit" />}
          sx={{ borderRadius: 2 }}
        >
          <Typography variant="body2" fontWeight={600}>
            Base de datos remota al {capacity.usagePercent}% ({capacity.usedMb} MB de {capacity.planMaxMb} MB)
          </Typography>
          <Typography variant="caption">{capacity.recommendation}</Typography>
        </Alert>
      )}
    </Stack>
  );
}
