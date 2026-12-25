import React from "react";
import {
  Box,
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";

interface InvoiceUsageTableProps {
  title: string;
  headers: string[];
  rows: { key: string; cells: (string | number)[] }[];
  emptyMessage: string;
  onDownload: () => void;
}

const InvoiceUsageTable: React.FC<InvoiceUsageTableProps> = ({
  title,
  headers,
  rows,
  emptyMessage,
  onDownload,
}) => (
  <Box sx={{ mt: 4 }}>
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, mb: 1 }}>
      <Typography variant="h6" fontWeight={600}>
        {title}
      </Typography>
      <Button
        variant="outlined"
        startIcon={<DownloadIcon />}
        disabled={rows.length === 0}
        onClick={onDownload}
        sx={{ borderRadius: 2, textTransform: "none" }}
      >
        Descargar CSV
      </Button>
    </Box>
    <Card elevation={0} sx={{ borderRadius: 2, border: "1px solid", borderColor: "divider", overflow: "hidden" }}>
      <TableContainer>
        <Table size="small">
          <TableHead sx={{ bgcolor: "action.hover" }}>
            <TableRow>
              {headers.map((header) => (
                <TableCell key={header}>
                  <Typography fontWeight={600}>{header}</Typography>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={headers.length} align="center" sx={{ py: 4 }}>
                  <Typography color="text.secondary">{emptyMessage}</Typography>
                </TableCell>
              </TableRow>
            )}
            {rows.map(({ key, cells }) => (
              <TableRow key={key} hover>
                {cells.map((cell, index) => (
                  <TableCell key={headers[index]}>{cell}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  </Box>
);

export default InvoiceUsageTable;
