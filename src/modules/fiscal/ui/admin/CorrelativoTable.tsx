import React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Card,
  Typography,
  Chip,
  IconButton,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import type {
  Correlativo,
  CorrelativoStatus,
} from "../../model/fiscal.types";
import { getRangeUsage } from "../../model/invoiceRange";
import { formatBusinessDate } from "../../../../shared/format";

interface CorrelativoTableProps {
  correlativos: Correlativo[];
  loading: boolean;
  onDelete: (id: string) => void;
  onUpdate?: (correlativo: Correlativo) => void;
}

const CorrelativoTable: React.FC<CorrelativoTableProps> = ({
  correlativos,
  loading,
  onDelete,
  onUpdate,
}) => {
  const getStatusColor = (status: CorrelativoStatus) => {
    switch (status) {
      case "Activo":
        return "success";
      case "Agotado":
        return "warning";
      case "Vencido":
        return "error";
      case "Reservado":
        return "info";
      default:
        return "default";
    }
  };

  return (
    <Card elevation={0} sx={{ borderRadius: 2, border: "1px solid", borderColor: "divider", overflow: "hidden" }}>
      <TableContainer component={Paper} elevation={0}>
        <Table size="small">
          <TableHead sx={{ bgcolor: "action.hover" }}>
            <TableRow>
              <TableCell><Typography fontWeight={600}>Resolución DGI</Typography></TableCell>
              <TableCell><Typography fontWeight={600}>Prefijo</Typography></TableCell>
              <TableCell><Typography fontWeight={600}>Rango</Typography></TableCell>
              <TableCell><Typography fontWeight={600}>Próximo</Typography></TableCell>
              <TableCell><Typography fontWeight={600}>Usadas</Typography></TableCell>
              <TableCell><Typography fontWeight={600}>Restantes</Typography></TableCell>
              <TableCell><Typography fontWeight={600}>Vigencia</Typography></TableCell>
              <TableCell><Typography fontWeight={600}>Estado</Typography></TableCell>
              <TableCell align="right"><Typography fontWeight={600}>Acciones</Typography></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {correlativos.length === 0 && !loading && (
              <TableRow>
                <TableCell colSpan={9} align="center" sx={{ py: 5 }}>
                  <Typography color="text.secondary">No hay talonarios registrados.</Typography>
                </TableCell>
              </TableRow>
            )}
            {correlativos.map((row) => {
              const { used, remaining } = getRangeUsage(row);
              return (
              <TableRow key={row.id} hover>
                <TableCell>{row.resolutionNumber}</TableCell>
                <TableCell>{row.prefix}</TableCell>
                <TableCell>{row.startNumber} - {row.endNumber}</TableCell>
                <TableCell>{remaining > 0 ? row.currentNumber : "—"}</TableCell>
                <TableCell>{used}</TableCell>
                <TableCell>{remaining}</TableCell>
                <TableCell>{formatBusinessDate(row.issueDate)} al {formatBusinessDate(row.expirationDate)}</TableCell>
                <TableCell>
                  <Chip
                    label={row.status === "Reservado" ? "Para emergencias" : row.status}
                    color={getStatusColor(row.status)}
                    size="small"
                    sx={{ fontWeight: 600 }}
                  />
                </TableCell>
                <TableCell align="right">
                  {onUpdate && (
                    <IconButton
                      size="small"
                      onClick={() => onUpdate(row)}
                      color="primary"
                    >
                      <EditIcon fontSize="small" />
                    </IconButton>
                  )}
                  <IconButton
                    size="small"
                    onClick={() => onDelete(row.id)}
                    color="error"
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
};

export default CorrelativoTable;
