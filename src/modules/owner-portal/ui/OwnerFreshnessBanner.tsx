import { Alert, AlertTitle, Box, Chip, Stack, Typography } from "@mui/material";
import CloudDoneIcon from "@mui/icons-material/CloudDone";
import StorageIcon from "@mui/icons-material/Storage";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  describeOwnerFreshness,
  shouldSurfaceCapacityWarning,
} from "../model/ownerFreshnessDomain";
import type {
  OwnerCapacitySummary,
  OwnerFreshnessSummary,
} from "../model/ownerPortal.types";

interface OwnerFreshnessBannerProps {
  freshness: OwnerFreshnessSummary | null;
  capacity: OwnerCapacitySummary | null;
}

export function OwnerFreshnessBanner({
  freshness,
  capacity,
}: OwnerFreshnessBannerProps) {
  const presentation = describeOwnerFreshness(freshness);
  const showCapacityAlert = shouldSurfaceCapacityWarning(capacity);

  return (
    <Stack spacing={1.5}>
      <Alert
        severity={presentation.severity}
        icon={<CloudDoneIcon fontSize="inherit" />}
        sx={{
          borderRadius: 2,
          border: "1px solid",
          borderColor: "divider",
        }}
      >
        <AlertTitle sx={{ fontWeight: 700, mb: 0.5 }}>
          <Box
            display="flex"
            alignItems="center"
            flexWrap="wrap"
            gap={1}
          >
            <Typography component="span" fontWeight={700} variant="subtitle2">
              {presentation.modeBadgeLabel}
            </Typography>
            <Chip
              size="small"
              label={presentation.statusBadgeLabel}
              color={presentation.severity}
              variant="outlined"
            />
            <Typography
              component="span"
              variant="caption"
              color="text.secondary"
            >
              {presentation.lastUpdatedText}
            </Typography>
          </Box>
        </AlertTitle>
        <Typography variant="body2">{presentation.headline}</Typography>
      </Alert>

      {showCapacityAlert && capacity && (
        <Alert
          severity={capacity.alertLevel === "CRITICAL_85" ? "error" : "warning"}
          icon={
            capacity.alertLevel === "CRITICAL_85" ? (
              <WarningAmberIcon fontSize="inherit" />
            ) : (
              <StorageIcon fontSize="inherit" />
            )
          }
          sx={{ borderRadius: 2 }}
        >
          <Typography variant="body2" fontWeight={600}>
            Base de datos remota al {capacity.usagePercent}% ({capacity.usedMb}{" "}
            MB de {capacity.planMaxMb} MB)
          </Typography>
          <Typography variant="caption">{capacity.recommendation}</Typography>
        </Alert>
      )}
    </Stack>
  );
}
