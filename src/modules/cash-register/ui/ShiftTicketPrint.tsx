import { Box, Typography, GlobalStyles } from "@mui/material";
import { formatBusinessDateTime } from "../../../shared/format";
import type { Shift } from "../model/cash-register.types";
import { useCompanySettings, useGeneralSettings } from "../../settings";

interface ShiftTicketPrintProps {
  shift: Shift;
}

const ShiftTicketPrint = ({ shift }: ShiftTicketPrintProps) => {
  const { config: empresa } = useCompanySettings();
  const { config: general } = useGeneralSettings();

  const formatDate = (dateValue: Date | string | number | undefined | null) => {
    if (!dateValue) return "N/A";
    return formatBusinessDateTime(dateValue) || "N/A";
  };

  const totalExpenses =
    shift.totalExpenses !== undefined
      ? shift.totalExpenses
      : (shift.expenses || []).reduce((acc, e) => acc + Number(e.amount), 0);

  const expectedCash =
    shift.expectedCash ??
    shift.openingAmount + shift.totalSales.cash - totalExpenses;

  const difference =
    shift.cashDifference ?? (shift.closingAmount ?? 0) - expectedCash;
  const denominationGroups = [
    { symbol: "C$", entries: shift.denominationBreakdown },
    { symbol: "US$", entries: shift.usdDenominationBreakdown },
  ];

  return (
    <>
      <GlobalStyles
        styles={{
          "@media print": {
            "body *": {
              visibility: "hidden",
            },
            ".print-ticket-container, .print-ticket-container *": {
              visibility: "visible",
            },
            ".print-ticket-container": {
              position: "absolute",
              left: 0,
              top: 0,
              width: "76mm",
              margin: 0,
              padding: "0 5mm",
              fontFamily: '"Courier New", Courier, monospace',
              fontSize: "12px",
              lineHeight: "1.2",
              color: "#000",
            },
            "@page": {
              margin: 0,
            },
          },
        }}
      />

      <Box
        className="print-ticket-container"
        sx={{
          display: "none",
          "@media print": {
            display: "block",
          },
        }}
      >
        <Box textAlign="center" mb={2}>
          {empresa.logoUrl && (
            <Box mb={1} sx={{ display: "flex", justifyContent: "center" }}>
              <img
                src={empresa.logoUrl}
                alt="Logo Empresa"
                style={{
                  maxWidth: "30mm",
                  maxHeight: "30mm",
                  objectFit: "contain",
                  borderRadius: "50%",
                  filter: "grayscale(100%) contrast(1.2)",
                }}
              />
            </Box>
          )}
          <Typography variant="body1" fontWeight="bold" fontFamily="inherit">
            {empresa.businessName || "PIZZA TO GO"}
          </Typography>
          <Typography variant="body2" fontFamily="inherit">
            ARQUEO DE CAJA
          </Typography>
        </Box>

        <Box mb={2}>
          <Typography variant="body2" fontFamily="inherit">
            Cajero: {shift.cashierName}
          </Typography>
          {shift.cashRegisterName && (
            <Typography variant="body2" fontFamily="inherit">
              Caja: {shift.cashRegisterName}
            </Typography>
          )}
          <Typography variant="body2" fontFamily="inherit">
            Inicio: {formatDate(shift.startTime)}
          </Typography>
          <Typography variant="body2" fontFamily="inherit">
            Cierre: {formatDate(shift.endTime)}
          </Typography>
          <Typography variant="body2" fontFamily="inherit">
            Turno #: {shift.id.split("-")[1] || shift.id}
          </Typography>
        </Box>

        <Box
          mb={1}
          sx={{
            borderBottom: "1px dashed black",
            borderTop: "1px dashed black",
            py: 0.5,
          }}
        >
          <Typography
            variant="body2"
            fontFamily="inherit"
            fontWeight="bold"
            textAlign="center"
          >
            RESUMEN GENERAL DE VENTAS
          </Typography>
        </Box>

        <Box mb={2}>
          <Box display="flex" justifyContent="space-between">
            <Typography variant="body2" fontFamily="inherit">
              Efectivo:
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {general.currencySymbol}
              {shift.totalSales.cash.toFixed(2)}
            </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between">
            <Typography variant="body2" fontFamily="inherit">
              Tarjeta (Datáfono/POS):
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {general.currencySymbol}
              {shift.totalSales.card.toFixed(2)}
            </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between">
            <Typography variant="body2" fontFamily="inherit">
              App / Delivery:
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {general.currencySymbol}
              {shift.totalSales.app.toFixed(2)}
            </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between" mt={1}>
            <Typography variant="body1" fontFamily="inherit" fontWeight="bold">
              TOTAL FACTURADO:
            </Typography>
            <Typography variant="body1" fontFamily="inherit" fontWeight="bold">
              {general.currencySymbol}
              {shift.totalSales.total.toFixed(2)}
            </Typography>
          </Box>
        </Box>

        {shift.expenses && shift.expenses.length > 0 && (
          <>
            <Box
              mb={1}
              sx={{
                borderBottom: "1px dashed black",
                borderTop: "1px dashed black",
                py: 0.5,
              }}
            >
              <Typography
                variant="body2"
                fontFamily="inherit"
                fontWeight="bold"
                textAlign="center"
              >
                GASTOS / EGRESOS ({shift.expenses.length})
              </Typography>
            </Box>

            <Box mb={2}>
              {shift.expenses.map((e, idx) => (
                <Box
                  key={e.id || idx}
                  display="flex"
                  justifyContent="space-between"
                  mb={0.5}
                >
                  <Typography
                    variant="caption"
                    fontFamily="inherit"
                    sx={{ maxWidth: "60%" }}
                  >
                    • {e.reason}
                  </Typography>
                  <Typography variant="caption" fontFamily="inherit">
                    - {general.currencySymbol}
                    {Number(e.amount).toFixed(2)}
                  </Typography>
                </Box>
              ))}
              <Box display="flex" justifyContent="space-between" mt={1}>
                <Typography
                  variant="body2"
                  fontFamily="inherit"
                  fontWeight="bold"
                >
                  TOTAL GASTOS:
                </Typography>
                <Typography
                  variant="body2"
                  fontFamily="inherit"
                  fontWeight="bold"
                >
                  - {general.currencySymbol}
                  {totalExpenses.toFixed(2)}
                </Typography>
              </Box>
            </Box>
          </>
        )}

        <Box
          mb={1}
          sx={{
            borderBottom: "1px dashed black",
            borderTop: "1px dashed black",
            py: 0.5,
          }}
        >
          <Typography
            variant="body2"
            fontFamily="inherit"
            fontWeight="bold"
            textAlign="center"
          >
            ARQUEO DE EFECTIVO (CAJÓN FÍSICO)
          </Typography>
        </Box>

        <Box mb={2}>
          <Box display="flex" justifyContent="space-between">
            <Typography variant="body2" fontFamily="inherit">
              (+) Monto de Apertura:
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {general.currencySymbol}
              {shift.openingAmount.toFixed(2)}
            </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between">
            <Typography variant="body2" fontFamily="inherit">
              (+) Ventas en Efectivo:
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {general.currencySymbol}
              {shift.totalSales.cash.toFixed(2)}
            </Typography>
          </Box>
          {totalExpenses > 0 && (
            <Box display="flex" justifyContent="space-between">
              <Typography variant="body2" fontFamily="inherit">
                (-) Gastos de Caja Chica:
              </Typography>
              <Typography variant="body2" fontFamily="inherit">
                - {general.currencySymbol}
                {totalExpenses.toFixed(2)}
              </Typography>
            </Box>
          )}

          <Box display="flex" justifyContent="space-between" mt={1}>
            <Typography variant="body1" fontFamily="inherit" fontWeight="bold">
              EFECTIVO ESPERADO:
            </Typography>
            <Typography variant="body1" fontFamily="inherit" fontWeight="bold">
              {general.currencySymbol}
              {expectedCash.toFixed(2)}
            </Typography>
          </Box>

          <Box display="flex" justifyContent="space-between" mt={1}>
            <Typography variant="body1" fontFamily="inherit" fontWeight="bold">
              EFECTIVO REAL CONTADO:
            </Typography>
            <Typography variant="body1" fontFamily="inherit" fontWeight="bold">
              {general.currencySymbol}
              {(shift.closingAmount ?? 0).toFixed(2)}
            </Typography>
          </Box>

          <Box display="flex" justifyContent="space-between" mt={1}>
            <Typography variant="body2" fontFamily="inherit">
              Diferencia Efectivo:
            </Typography>
            <Typography variant="body2" fontFamily="inherit" fontWeight="bold">
              {difference >= 0 ? "+" : ""}
              {general.currencySymbol}
              {difference.toFixed(2)}
            </Typography>
          </Box>
        </Box>

        {/* BALANCE Y CUADRE MULTI-MÉTODO */}
        <Box
          mb={1}
          sx={{
            borderBottom: "1px dashed black",
            borderTop: "1px dashed black",
            py: 0.5,
          }}
        >
          <Typography
            variant="body2"
            fontFamily="inherit"
            fontWeight="bold"
            textAlign="center"
          >
            BALANCE MULTI-MÉTODO
          </Typography>
        </Box>

        <Box mb={2}>
          <Box display="flex" justifyContent="space-between">
            <Typography
              variant="caption"
              fontFamily="inherit"
              fontWeight="bold"
            >
              • Efectivo:
            </Typography>
            <Typography variant="caption" fontFamily="inherit">
              Esp: {general.currencySymbol}
              {expectedCash.toFixed(2)} | Real: {general.currencySymbol}
              {(shift.closingAmount ?? 0).toFixed(2)}
            </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between" pl={1} mb={0.5}>
            <Typography
              variant="caption"
              fontFamily="inherit"
              color="text.secondary"
            >
              Dif:
            </Typography>
            <Typography
              variant="caption"
              fontFamily="inherit"
              fontWeight="bold"
            >
              {difference >= 0 ? "+" : ""}
              {general.currencySymbol}
              {difference.toFixed(2)}
            </Typography>
          </Box>

          <Box display="flex" justifyContent="space-between">
            <Typography
              variant="caption"
              fontFamily="inherit"
              fontWeight="bold"
            >
              • Tarjeta (POS):
            </Typography>
            <Typography variant="caption" fontFamily="inherit">
              Esp: {general.currencySymbol}
              {shift.totalSales.card.toFixed(2)} | Vouch:{" "}
              {general.currencySymbol}
              {(shift.declaredCardAmount ?? 0).toFixed(2)}
            </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between" pl={1} mb={0.5}>
            <Typography
              variant="caption"
              fontFamily="inherit"
              color="text.secondary"
            >
              Dif:
            </Typography>
            <Typography
              variant="caption"
              fontFamily="inherit"
              fontWeight="bold"
            >
              {(shift.cardDifference ?? 0) >= 0 ? "+" : ""}
              {general.currencySymbol}
              {(shift.cardDifference ?? 0).toFixed(2)}
            </Typography>
          </Box>

          <Box display="flex" justifyContent="space-between">
            <Typography
              variant="caption"
              fontFamily="inherit"
              fontWeight="bold"
            >
              • App / Transf:
            </Typography>
            <Typography variant="caption" fontFamily="inherit">
              Esp: {general.currencySymbol}
              {shift.totalSales.app.toFixed(2)} | Decl: {general.currencySymbol}
              {(shift.declaredAppAmount ?? 0).toFixed(2)}
            </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between" pl={1} mb={0.5}>
            <Typography
              variant="caption"
              fontFamily="inherit"
              color="text.secondary"
            >
              Dif:
            </Typography>
            <Typography
              variant="caption"
              fontFamily="inherit"
              fontWeight="bold"
            >
              {(shift.appDifference ?? 0) >= 0 ? "+" : ""}
              {general.currencySymbol}
              {(shift.appDifference ?? 0).toFixed(2)}
            </Typography>
          </Box>

          <Box
            display="flex"
            justifyContent="space-between"
            mt={1}
            pt={0.5}
            sx={{ borderTop: "1px dashed #666" }}
          >
            <Typography variant="body2" fontFamily="inherit" fontWeight="bold">
              DIFERENCIA TOTAL:
            </Typography>
            <Typography variant="body2" fontFamily="inherit" fontWeight="bold">
              {(shift.totalDifference ?? difference) >= 0 ? "+" : ""}
              {general.currencySymbol}
              {(shift.totalDifference ?? difference).toFixed(2)}
            </Typography>
          </Box>
        </Box>

        {shift.paymentBreakdown && shift.paymentBreakdown.length > 0 && (
          <Box mb={2}>
            <Typography variant="body2" fontFamily="inherit" fontWeight="bold">
              DESGLOSE POR CUENTA / TERMINAL:
            </Typography>
            {shift.paymentBreakdown.map((payment) => (
              <Box key={payment.methodId} mb={0.5}>
                <Box display="flex" justifyContent="space-between">
                  <Typography variant="caption" fontFamily="inherit">
                    {payment.name} ({payment.transactionCount})
                  </Typography>
                  <Typography variant="caption" fontFamily="inherit">
                    {general.currencySymbol}
                    {payment.grossAmount.toFixed(2)}
                  </Typography>
                </Box>
                {payment.commissionAmount > 0 && (
                  <Typography variant="caption" fontFamily="inherit">
                    Comisión: -{general.currencySymbol}
                    {payment.commissionAmount.toFixed(2)} · Neto:{" "}
                    {general.currencySymbol}
                    {payment.netAmount.toFixed(2)}
                  </Typography>
                )}
              </Box>
            ))}
            <Box display="flex" justifyContent="space-between" mt={0.5}>
              <Typography
                variant="caption"
                fontFamily="inherit"
                fontWeight="bold"
              >
                NETO DESPUÉS DE COMISIONES:
              </Typography>
              <Typography
                variant="caption"
                fontFamily="inherit"
                fontWeight="bold"
              >
                {general.currencySymbol}
                {(shift.netSales ?? shift.totalSales.total).toFixed(2)}
              </Typography>
            </Box>
          </Box>
        )}

        {shift.cashByCurrency && (
          <Box mb={2}>
            <Typography variant="body2" fontFamily="inherit" fontWeight="bold">
              EFECTIVO POR MONEDA
            </Typography>
            <Typography variant="caption" fontFamily="inherit" display="block">
              C$ {shift.cashByCurrency.countedNio.toFixed(2)} contados | C$ {shift.cashByCurrency.expectedNio.toFixed(2)} esperados
            </Typography>
            <Typography variant="caption" fontFamily="inherit" display="block">
              US$ {shift.cashByCurrency.countedUsd.toFixed(2)} contados | US$ {shift.cashByCurrency.expectedUsd.toFixed(2)} esperados
            </Typography>
            <Typography variant="caption" fontFamily="inherit" display="block">
              Equivalente de dólares contados C${shift.cashByCurrency.countedUsdEquivalentNio.toFixed(2)}
            </Typography>
          </Box>
        )}

        {denominationGroups.map(({ symbol, entries }) =>
          entries?.some((entry) => entry.quantity > 0) && (
            <Box key={symbol} mb={2}>
              <Typography
                variant="body2"
                fontFamily="inherit"
                fontWeight="bold"
              >
                DESGLOSE DEL CONTEO ({symbol})
              </Typography>
              {entries
                .filter((entry) => entry.quantity > 0)
                .map((entry) => (
                  <Box
                    key={entry.denomination}
                    display="flex"
                    justifyContent="space-between"
                  >
                    <Typography variant="caption" fontFamily="inherit">
                      {entry.quantity} x {symbol}
                      {entry.denomination.toFixed(2)}
                    </Typography>
                    <Typography variant="caption" fontFamily="inherit">
                      {symbol}
                      {(entry.quantity * entry.denomination).toFixed(2)}
                    </Typography>
                  </Box>
                ))}
            </Box>
          ))}

        {shift.discrepancyReason && (
          <Box mt={2}>
            <Typography variant="body2" fontFamily="inherit" fontWeight="bold">
              Justificación del descuadre:
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {shift.discrepancyReason}
            </Typography>
            {shift.authorizedByName && (
              <Typography variant="caption" fontFamily="inherit">
                Autorizado por: {shift.authorizedByName} (
                {shift.authorizedByRole})
              </Typography>
            )}
          </Box>
        )}

        {shift.notes && (
          <Box mt={2}>
            <Typography variant="body2" fontFamily="inherit" fontWeight="bold">
              Notas:
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {shift.notes}
            </Typography>
          </Box>
        )}

        <Box textAlign="center" mt={3} mb={5}>
          <Typography variant="body2" fontFamily="inherit">
            -- Fin del Arqueo --
          </Typography>
        </Box>
      </Box>
    </>
  );
};

export default ShiftTicketPrint;
