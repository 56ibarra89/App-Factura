import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Grid,
  IconButton,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import LocalPrintshopIcon from "@mui/icons-material/LocalPrintshop";
import RefreshIcon from "@mui/icons-material/Refresh";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import { formatBusinessTime, getBusinessDateString } from "../../../shared/format";
import { BackButton, PageHeader } from "../../../shared/ui";
import { PERMISSIONS, useAuth } from "../../auth";
import { useSalesReport } from "../hooks/useSalesReport";
import { createMoneyFormatter } from "../model/reportFigures";
import { getDayComparisonOptions } from "../model/reportPeriod";
import type { DayComparison, ReportPeriodType } from "../model/reportPeriod";
import { CancellationsCard } from "../ui/CancellationsCard";
import { DataFreshnessBanner } from "../ui/DataFreshnessBanner";
import { PaymentMethodsCard } from "../ui/PaymentMethodsCard";
import { ReportOrdersPanel } from "../ui/ReportOrdersPanel";
import { SalesChannelsCard } from "../ui/SalesChannelsCard";
import { SalesChart } from "../ui/SalesChart";
import { SalesSummaryCard } from "../ui/SalesSummaryCard";
import { TopProductsList } from "../ui/TopProductsList";

const PERIODS: { value: ReportPeriodType; label: string }[] = [
  { value: "today", label: "Hoy" },
  { value: "yesterday", label: "Ayer" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
  { value: "twelveMonths", label: "12 meses" },
  { value: "custom", label: "Fechas" },
];

const hiddenOnPrint = { "@media print": { display: "none" } };
// Tres columnas en papel, para que el reporte quepa en una hoja.
const printedThird = { "@media print": { width: "calc((100% - 48px) / 3)" } };

const SalesReportsPage = () => {
  const { hasPermission } = useAuth();
  const canReadReports = hasPermission(PERMISSIONS.REPORTS_READ);
  const canReadOrders = hasPermission(PERMISSIONS.OWNER_READ);
  const [tab, setTab] = useState<"summary" | "orders">("summary");
  const [masked, setMasked] = useState(false);
  const [dayComparison, setDayComparison] = useState<DayComparison>("sameWeekday");
  const [periodType, setPeriodType] = useState<ReportPeriodType>("today");
  const [customStart, setCustomStart] = useState(() => getBusinessDateString());
  const [customEnd, setCustomEnd] = useState(() => getBusinessDateString());
  const { period, report, isLoading, error, refetch } = useSalesReport(
    periodType,
    customStart,
    customEnd,
    dayComparison,
    { canReadReports, canReadOrders },
  );
  const comparisonOptions = getDayComparisonOptions(periodType);
  const money = useMemo(() => createMoneyFormatter(masked), [masked]);

  return (
    <Box
      minHeight="100vh"
      sx={{
        bgcolor: "background.default",
        py: 4,
        px: { xs: 2, md: 6 },
        display: "flex",
        flexDirection: "column",
        // El papel siempre es blanco con texto negro, también desde el tema oscuro.
        "@media print": {
          p: 0,
          minHeight: 0,
          zoom: 0.65,
          bgcolor: "common.white",
          printColorAdjust: "exact",
          "& .MuiCard-root": { bgcolor: "common.white", backgroundImage: "none", breakInside: "avoid" },
          "& .MuiTypography-root": { color: "common.black" },
          "& .recharts-text": { fill: (theme) => theme.palette.common.black },
          // La gráfica se dibuja al ancho de la pantalla: se reduce al del papel.
          "& .recharts-responsive-container > div": { width: "100% !important", height: "100% !important" },
          "& .recharts-wrapper, & .recharts-surface": { width: "100% !important", height: "auto !important" },
        },
      }}
    >
      <PageHeader
        title={period?.title ?? "Reporte de ventas"}
        subtitle={period && `${period.dateLabel}${report ? ` · Actualizado ${formatBusinessTime(report.updatedAt)}` : ""}`}
        startContent={<Box sx={hiddenOnPrint}><BackButton to="/home" /></Box>}
        actions={
          <Stack direction="row" spacing={1} sx={hiddenOnPrint}>
            <Tooltip title="Actualizar">
              <span>
                <IconButton color="primary" aria-label="Actualizar" disabled={isLoading} onClick={() => void refetch()}>
                  {isLoading && report ? <CircularProgress size={24} /> : <RefreshIcon />}
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={masked ? "Mostrar montos" : "Ocultar montos"}>
              <IconButton
                color="primary"
                aria-label={masked ? "Mostrar montos" : "Ocultar montos"}
                onClick={() => setMasked((value) => !value)}
              >
                {masked ? <VisibilityIcon /> : <VisibilityOffIcon />}
              </IconButton>
            </Tooltip>
            {tab === "summary" && (
              <Tooltip title="Imprimir reporte">
                <span>
                  <IconButton color="primary" aria-label="Imprimir reporte" disabled={!report} onClick={() => window.print()}>
                    <LocalPrintshopIcon />
                  </IconButton>
                </span>
              </Tooltip>
            )}
          </Stack>
        }
      />

      <Box sx={hiddenOnPrint}>
        <DataFreshnessBanner
          freshness={report?.overview?.freshness ?? null}
          capacity={report?.capacity ?? null}
        />
        {canReadOrders && (
          <Tabs value={tab} onChange={(_, value: "summary" | "orders") => setTab(value)} sx={{ mb: 3 }}>
            <Tab value="summary" label="Resumen" sx={{ textTransform: "none", fontWeight: 600 }} />
            <Tab value="orders" label="Pedidos y facturas" sx={{ textTransform: "none", fontWeight: 600 }} />
          </Tabs>
        )}
      </Box>

      <Stack direction="row" flexWrap="wrap" gap={2} alignItems="center" sx={{ mb: 3, ...hiddenOnPrint }}>
        <ToggleButtonGroup
          exclusive
          color="primary"
          size="small"
          aria-label="Período del reporte"
          value={periodType}
          onChange={(_, value: ReportPeriodType | null) => value && setPeriodType(value)}
          sx={{ bgcolor: "background.paper", maxWidth: "100%", overflowX: "auto" }}
        >
          {PERIODS.map(({ value, label }) => (
            <ToggleButton key={value} value={value} sx={{ px: { xs: 1, sm: 2.5 }, textTransform: "none", fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0 }}>
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {tab === "summary" && comparisonOptions.length > 0 && (
          <TextField
            select
            size="small"
            label="Comparar con"
            value={dayComparison}
            onChange={(e) => setDayComparison(e.target.value as DayComparison)}
            sx={{ minWidth: 200 }}
          >
            {comparisonOptions.map(({ value, label }) => (
              <MenuItem key={value} value={value}>{label}</MenuItem>
            ))}
          </TextField>
        )}
        {periodType === "custom" && (
          <>
            <TextField
              type="date"
              size="small"
              label="Desde"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              type="date"
              size="small"
              label="Hasta"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </>
        )}
      </Stack>

      {error && (
        <Alert
          severity={report ? "warning" : "error"}
          sx={{ mb: 3 }}
          action={<Button color="inherit" size="small" onClick={() => void refetch()}>Reintentar</Button>}
        >
          {error}
          {report && " Se muestran los últimos datos cargados."}
        </Alert>
      )}

      {tab === "orders" ? (
        period && (
          <ReportOrdersPanel
            range={period.range}
            statusCounts={report?.overview?.orderStatusCounts}
            money={money}
            masked={masked}
          />
        )
      ) : report ? (
        <Grid container spacing={3}>
          <Grid size={12}>
            <SalesSummaryCard report={report} money={money} />
          </Grid>
          <Grid size={12}>
            <SalesChart
              current={report.data.salesByTime}
              previous={report.previous?.salesByTime}
              currentLegend={report.period.currentLegend}
              previousLegend={report.period.previousLegend}
              money={money}
              masked={masked}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6, lg: 4 }} sx={printedThird}>
            <PaymentMethodsCard payments={report.data.paymentBreakdown} money={money} />
          </Grid>
          <Grid size={{ xs: 12, md: 6, lg: 4 }} sx={printedThird}>
            <SalesChannelsCard channels={report.data.channelsSummary} money={money} />
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }} sx={printedThird}>
            <TopProductsList products={report.data.topProducts} money={money} />
          </Grid>
          {canReadReports && (
            <Grid size={12}>
              <CancellationsCard metrics={report.cancellations} money={money} />
            </Grid>
          )}
        </Grid>
      ) : isLoading ? (
        <Stack flex={1} alignItems="center" justifyContent="center" spacing={2}>
          <CircularProgress />
          <Typography color="text.secondary">Cargando reporte…</Typography>
        </Stack>
      ) : null}
    </Box>
  );
};

export default SalesReportsPage;
