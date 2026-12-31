import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import type { AuditChange } from "../model/audit.types";

export function AuditChangesTable({ changes }: { changes: AuditChange[] }) {
  if (changes.length === 0) return null;

  return (
    <Box sx={{ mb: 3, overflowX: "auto" }}>
      <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
        Qué cambió
      </Typography>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Dato</TableCell>
            <TableCell>Antes</TableCell>
            <TableCell>Después</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {changes.map(({ field, before, after }) => (
            <TableRow key={field}>
              <TableCell sx={{ fontWeight: 600 }}>{field}</TableCell>
              <TableCell sx={{ color: "text.secondary", wordBreak: "break-word" }}>
                {before ?? "—"}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, wordBreak: "break-word" }}>
                {after ?? "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}
