import {
  Box,
  Container,
  Paper,
  Typography,
  LinearProgress,
  Alert,
  Stack,
  Chip,
} from "@mui/material";
import PointOfSaleIcon from "@mui/icons-material/PointOfSale";
import PersonIcon from "@mui/icons-material/Person";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { BackButton, PageHeader } from "../../../shared/ui";
import { ServerConnectionIndicator } from "../../health";
import { useCloseCashRegister } from "../hooks/useCloseCashRegister";
import { CloseCashRegisterForm } from "../ui/CloseCashRegisterForm";
import { ShiftCloseBlockersDialog } from "../ui/ShiftCloseBlockersDialog";
import ShiftTicketPrint from "../ui/ShiftTicketPrint";

export default function CloseCashRegisterPage() {
  const closeCashRegister = useCloseCashRegister();
  const displayShift =
    closeCashRegister.currentShift ?? closeCashRegister.printShift;

  if (!displayShift) return null;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "background.default",
        pt: 4,
        pb: 4,
        px: { xs: 2, md: 6 },
      }}
    >
      <Container maxWidth="lg" disableGutters>
        <PageHeader
          title="Cierre de Turno y Arqueo de Caja"
          startContent={<BackButton to="/home" />}
          actions={<ServerConnectionIndicator />}
        />
        {closeCashRegister.preflightLoading && (
          <LinearProgress sx={{ mb: 1.5, borderRadius: 1 }} />
        )}

        {closeCashRegister.error && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
            {closeCashRegister.error}
          </Alert>
        )}

        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, md: 3.5 },
            borderRadius: 2,
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
          }}
        >
          {/* Barra Superior Compacta del Turno */}
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              p: 1.5,
              px: 2,
              mb: 2.5,
              borderRadius: 2.5,
              bgcolor: "action.hover",
              border: "1px solid",
              borderColor: "divider",
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box
                sx={{
                  p: 0.8,
                  borderRadius: 2,
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                  display: "flex",
                }}
              >
                <PointOfSaleIcon fontSize="small" />
              </Box>
              <Box>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography
                    variant="subtitle2"
                    fontWeight="800"
                    color="text.primary"
                  >
                    {displayShift.cashRegisterName || "Caja Principal"}
                  </Typography>
                  <Chip
                    icon={<LockOutlinedIcon />}
                    label="Arqueo ciego"
                    size="small"
                    variant="outlined"
                    sx={{ height: 24, color: "text.secondary" }}
                  />
                </Stack>
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <PersonIcon sx={{ fontSize: 14, color: "text.secondary" }} />
                  <Typography variant="caption" color="text.secondary">
                    Cajero: <strong>{displayShift.cashierName}</strong>
                  </Typography>
                </Stack>
              </Box>
            </Stack>

            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="caption" color="text.secondary">
                Fondo inicial:
              </Typography>
              <Typography
                variant="subtitle2"
                fontWeight="900"
                color="primary.main"
              >
                C${displayShift.openingAmount.toFixed(2)}
              </Typography>
            </Stack>
          </Box>

          <CloseCashRegisterForm
            closeType={closeCashRegister.closeType}
            onChangeCloseType={closeCashRegister.setCloseType}
            amount={closeCashRegister.amount}
            onChangeAmount={closeCashRegister.setAmount}
            onApplyBreakdown={closeCashRegister.applyDenominationBreakdown}
            denominationBreakdown={closeCashRegister.denominationBreakdown}
            requiresUsdCount={closeCashRegister.requiresUsdCount}
            incompleteUsdHistory={closeCashRegister.incompleteUsdHistory}
            usdAmount={closeCashRegister.usdAmount}
            onChangeUsdAmount={closeCashRegister.setUsdAmount}
            onApplyUsdBreakdown={closeCashRegister.applyUsdDenominationBreakdown}
            usdDenominationBreakdown={closeCashRegister.usdDenominationBreakdown}
            onSubmit={closeCashRegister.handleSubmit}
            onCancel={closeCashRegister.handleCancel}
            canSubmit={closeCashRegister.canSubmit}
            openingAmount={displayShift.openingAmount}
            requiresAuthorization={closeCashRegister.requiresAuthorization}
            discrepancyReason={closeCashRegister.discrepancyReason}
            onChangeDiscrepancyReason={closeCashRegister.setDiscrepancyReason}
            authorizationPin={closeCashRegister.authorizationPin}
            onChangeAuthorizationPin={closeCashRegister.setAuthorizationPin}
            declaredCardAmount={closeCashRegister.declaredCardAmount}
            onChangeDeclaredCardAmount={closeCashRegister.setDeclaredCardAmount}
            declaredAppAmount={closeCashRegister.declaredAppAmount}
            onChangeDeclaredAppAmount={closeCashRegister.setDeclaredAppAmount}
            loading={closeCashRegister.loading}
          />
        </Paper>

        {closeCashRegister.printShift && (
          <ShiftTicketPrint shift={closeCashRegister.printShift} />
        )}
      </Container>

      <ShiftCloseBlockersDialog
        open={closeCashRegister.blockersOpen}
        preview={closeCashRegister.preview}
        onClose={() => closeCashRegister.setBlockersOpen(false)}
        onReviewOrders={closeCashRegister.handleReviewOrders}
        onRefresh={() => void closeCashRegister.refreshPreview()}
        loading={closeCashRegister.preflightLoading}
      />
    </Box>
  );
}
