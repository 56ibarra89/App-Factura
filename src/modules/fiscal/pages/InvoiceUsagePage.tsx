import React, { useState } from "react";
import { Alert, Box, CircularProgress, TextField } from "@mui/material";
import { BackButton, PageHeader } from "../../../shared/ui";
import { formatBusinessDate } from "../../../shared/format";
import { useInvoiceUsage } from "../hooks/useInvoiceUsage";
import {
  buildUsedInvoicesCsv,
  buildVoidedInvoicesCsv,
  getCurrentMonth,
  getNumberingGaps,
  getPreviousMonth,
} from "../model/invoiceUsage";
import InvoiceUsageTable from "../ui/admin/InvoiceUsageTable";
import { downloadCsv } from "../utils/downloadCsv";

const InvoiceUsagePage: React.FC = () => {
  const [month, setMonth] = useState(() => getPreviousMonth());
  const [branch, setBranch] = useState("");
  const { report, loading, error } = useInvoiceUsage(month);
  const gaps = report ? getNumberingGaps(report.ranges) : [];

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "background.default",
        py: 4,
        px: { xs: 2, md: 6 },
      }}
    >
      <PageHeader
        title="Reporte Mensual de Facturas"
        startContent={<BackButton to="/admin" />}
      />

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mt: 5, mb: 2 }}>
        <TextField
          label="Mes a declarar"
          type="month"
          size="small"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
          inputProps={{ max: getCurrentMonth() }}
          InputLabelProps={{ shrink: true }}
          sx={{ width: 220 }}
        />
        <TextField
          label="Sucursal"
          size="small"
          value={branch}
          onChange={(event) => setBranch(event.target.value)}
          helperText="Escribe el nombre que reportas a la DGI. Se agrega a los archivos."
          sx={{ flex: "1 1 320px" }}
        />
      </Box>

      <Alert severity="info" sx={{ mb: 2 }}>
        Estos son los datos que pide la guía DMI V2.1 de la DGI para la facturación
        computarizada. Las facturas usadas incluyen las anuladas.
      </Alert>
      {month === getCurrentMonth() && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Este mes todavía no termina. El reporte puede cambiar.
        </Alert>
      )}
      {gaps.length > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          La numeración tiene saltos. No hay factura para: {gaps.join(", ")}.
        </Alert>
      )}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {loading && (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress />
        </Box>
      )}

      {report && (
        <>
          <InvoiceUsageTable
            title="Facturas usadas"
            headers={["Serie", "Factura inicial", "Factura final", "Cantidad", "Como se imprimió", "Resolución DGI"]}
            rows={report.ranges.map((row) => ({
              key: `${row.resolutionNumber}|${row.series}|${row.firstNumber}`,
              cells: [
                row.series || "Sin serie",
                row.firstNumber,
                row.lastNumber,
                row.count,
                `${row.firstInvoiceNumber} a ${row.lastInvoiceNumber}`,
                row.resolutionNumber,
              ],
            }))}
            emptyMessage="No se emitieron facturas en este mes."
            onDownload={() =>
              downloadCsv(`facturas_usadas_${report.month}.csv`, buildUsedInvoicesCsv(report.ranges, branch))
            }
          />
          <InvoiceUsageTable
            title="Facturas anuladas"
            headers={["Serie", "No. factura", "Fecha de anulación", "Fecha de emisión", "Como se imprimió", "Resolución DGI"]}
            rows={report.voided.map((row) => ({
              key: row.invoiceNumber,
              cells: [
                row.series || "Sin serie",
                row.number,
                formatBusinessDate(row.voidedAt),
                row.issuedAt ? formatBusinessDate(row.issuedAt) : "—",
                row.invoiceNumber,
                row.resolutionNumber,
              ],
            }))}
            emptyMessage="No se anularon facturas en este mes."
            onDownload={() =>
              downloadCsv(`facturas_anuladas_${report.month}.csv`, buildVoidedInvoicesCsv(report.voided, branch))
            }
          />
        </>
      )}
    </Box>
  );
};

export default InvoiceUsagePage;
