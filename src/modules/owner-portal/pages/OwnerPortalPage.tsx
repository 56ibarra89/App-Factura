import { differenceInDays } from "date-fns";
import {
  Alert,
  Box,
  CircularProgress,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import { BackButton, PageHeader } from "../../../shared/ui";
import {
  SalesChannelsCard,
  SalesChart,
  TopProductsList,
} from "../../reports";
import { useOwnerPortal } from "../hooks/useOwnerPortal";
import type {
  OwnerDatePreset,
  OwnerPortalTab,
} from "../model/ownerPortal.types";
import { OwnerCurrencySummaryCards } from "../ui/OwnerCurrencySummaryCards";
import { OwnerFreshnessBanner } from "../ui/OwnerFreshnessBanner";
import { OwnerOrderDetailDialog } from "../ui/OwnerOrderDetailDialog";
import { OwnerOrdersAndInvoicesPanel } from "../ui/OwnerOrdersAndInvoicesPanel";

const OwnerPortalPage = () => {
  const {
    datePreset,
    setDatePreset,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    startDate,
    endDate,
    dateError,
    activeTab,
    setActiveTab,
    privacyMode,
    setPrivacyMode,
    overview,
    capacity,
    overviewLoading,
    overviewError,
    orders,
    totalOrdersRows,
    paymentMethodOptions,
    ordersLoading,
    ordersError,
    searchInput,
    setSearchInput,
    handleApplySearch,
    selectedPaymentMethod,
    setSelectedPaymentMethod,
    selectedStatus,
    setSelectedStatus,
    page,
    rowsPerPage,
    changePage,
    changeRowsPerPage,
    selectedOrder,
    setSelectedOrder,
    downloadingOrderId,
    pdfFeedbackError,
    setPdfFeedbackError,
    handleDownloadPdf,
    handleManualRefresh,
  } = useOwnerPortal();

  const effectiveError = dateError ?? overviewError;
  const groupByDay =
    startDate && endDate ? differenceInDays(endDate, startDate) >= 1 : false;

  return (
    <Box
      minHeight="100vh"
      sx={{
        bgcolor: "background.default",
        pt: { xs: 2.5, md: 4 },
        pb: 4,
        px: { xs: 1.5, sm: 2.5, md: 6 },
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <PageHeader
        title="Consulta del Dueño"
        startContent={<BackButton to="/home" />}
        actions={
          <Box display="flex" gap={1.25} alignItems="center" flexWrap="wrap">
            <Select
              size="small"
              value={datePreset}
              onChange={(e) =>
                setDatePreset(e.target.value as OwnerDatePreset)
              }
              sx={{
                bgcolor: "background.paper",
                borderRadius: 2,
                minWidth: { xs: 145, sm: 175 },
              }}
            >
              <MenuItem value="today">Hoy</MenuItem>
              <MenuItem value="week">Esta Semana</MenuItem>
              <MenuItem value="month">Este Mes</MenuItem>
              <MenuItem value="twelve_months">Últimos 12 Meses</MenuItem>
              <MenuItem value="custom">Rango Personalizado</MenuItem>
            </Select>

            {datePreset === "custom" && (
              <>
                <TextField
                  type="date"
                  size="small"
                  label="Desde"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  sx={{ bgcolor: "background.paper", borderRadius: 2 }}
                />
                <TextField
                  type="date"
                  size="small"
                  label="Hasta"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  sx={{ bgcolor: "background.paper", borderRadius: 2 }}
                />
              </>
            )}

            <IconButton
              onClick={() => setPrivacyMode(!privacyMode)}
              title={
                privacyMode ? "Mostrar montos" : "Ocultar montos (Privacidad)"
              }
              sx={{ bgcolor: "background.paper", boxShadow: 1 }}
            >
              {privacyMode ? (
                <VisibilityIcon color="primary" />
              ) : (
                <VisibilityOffIcon color="primary" />
              )}
            </IconButton>

            <IconButton
              onClick={handleManualRefresh}
              disabled={overviewLoading || ordersLoading}
              title="Actualizar datos confirmados"
              sx={{ bgcolor: "background.paper", boxShadow: 1 }}
            >
              <RefreshIcon color="primary" />
            </IconButton>
          </Box>
        }
      />

      <OwnerFreshnessBanner
        freshness={overview?.freshness ?? null}
        capacity={capacity}
      />

      <Paper
        variant="outlined"
        sx={{
          borderRadius: 2,
          bgcolor: "background.paper",
        }}
      >
        <Tabs
          value={activeTab}
          onChange={(_e, next) => setActiveTab(next as OwnerPortalTab)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
        >
          <Tab value="summary" label="Resumen y Monedas" />
          <Tab
            value="orders"
            label={`Pedidos (${overview?.orderStatusCounts.total ?? 0})`}
          />
          <Tab value="invoices" label="Facturas y Anulaciones" />
        </Tabs>
      </Paper>

      {effectiveError ? (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          {effectiveError}
        </Alert>
      ) : activeTab === "summary" ? (
        overviewLoading || !overview ? (
          <Box display="flex" justifyContent="center" py={8}>
            <CircularProgress color="primary" />
          </Box>
        ) : (
          <Stack spacing={3}>
            <OwnerCurrencySummaryCards
              totalSales={overview.salesReport.totalSales}
              totalOrders={overview.salesReport.totalOrders}
              totalDiscounts={overview.salesReport.totalDiscounts}
              discountedOrdersCount={overview.salesReport.discountedOrdersCount}
              currencyTotals={overview.currencyTotals}
              statusCounts={overview.orderStatusCounts}
              masked={privacyMode}
              onSelectStatusFilter={(status) => {
                setSelectedStatus(status);
                setActiveTab(
                  status === "paid" || status === "cancelled"
                    ? "invoices"
                    : "orders",
                );
              }}
            />

            <Grid container spacing={3} alignItems="flex-start">
              <Grid size={{ xs: 12, lg: 8 }}>
                <SalesChart
                  data={overview.salesReport.salesByTime}
                  groupByDay={groupByDay}
                />
              </Grid>
              <Grid size={{ xs: 12, lg: 4 }}>
                <Stack spacing={3}>
                  <TopProductsList
                    products={overview.salesReport.topProducts}
                  />
                  <SalesChannelsCard
                    channels={overview.salesReport.channelsSummary}
                    masked={privacyMode}
                  />
                </Stack>
              </Grid>
            </Grid>
          </Stack>
        )
      ) : (
        <OwnerOrdersAndInvoicesPanel
          mode={activeTab}
          orders={orders}
          totalRows={totalOrdersRows}
          page={page}
          rowsPerPage={rowsPerPage}
          loading={ordersLoading}
          error={ordersError}
          searchInput={searchInput}
          onSearchInputChange={setSearchInput}
          onApplySearch={handleApplySearch}
          selectedPaymentMethod={selectedPaymentMethod}
          onPaymentMethodChange={setSelectedPaymentMethod}
          paymentMethodOptions={paymentMethodOptions}
          selectedStatus={selectedStatus}
          onStatusChange={setSelectedStatus}
          onPageChange={changePage}
          onRowsPerPageChange={changeRowsPerPage}
          onViewOrder={setSelectedOrder}
          onDownloadPdf={handleDownloadPdf}
          downloadingOrderId={downloadingOrderId}
        />
      )}

      <OwnerOrderDetailDialog
        order={selectedOrder}
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        onDownloadPdf={handleDownloadPdf}
        downloadingPdf={
          Boolean(selectedOrder) && downloadingOrderId === selectedOrder?.id
        }
      />

      <Snackbar
        open={Boolean(pdfFeedbackError)}
        autoHideDuration={6000}
        onClose={() => setPdfFeedbackError(null)}
      >
        <Alert
          severity="error"
          onClose={() => setPdfFeedbackError(null)}
          sx={{ width: "100%" }}
        >
          {pdfFeedbackError}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default OwnerPortalPage;
