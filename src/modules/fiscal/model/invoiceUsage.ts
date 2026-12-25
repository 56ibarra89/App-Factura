import {
  formatBusinessDate,
  getBusinessDateString,
  getPreviousBusinessMonthDateString,
} from "../../../shared/format";

/** Facturas consecutivas de una misma serie; un salto en la numeración abre otra fila. */
export interface UsedInvoiceRange {
  resolutionNumber: string;
  series: string;
  firstNumber: number;
  lastNumber: number;
  firstInvoiceNumber: string;
  lastInvoiceNumber: string;
  count: number;
}

export interface VoidedInvoice {
  resolutionNumber: string;
  series: string;
  number: number;
  invoiceNumber: string;
  issuedAt: string | null;
  voidedAt: string;
}

export interface InvoiceUsageReport {
  month: string;
  ranges: UsedInvoiceRange[];
  voided: VoidedInvoice[];
}

export const getCurrentMonth = (now: Date = new Date()): string =>
  getBusinessDateString(now).slice(0, 7);

/** El mes que normalmente se declara: el último ya terminado. */
export const getPreviousMonth = (now: Date = new Date()): string =>
  getPreviousBusinessMonthDateString(now).slice(0, 7);

/** Números sin factura entre dos filas de un mismo talonario. */
export const getNumberingGaps = (ranges: UsedInvoiceRange[]): string[] =>
  ranges.flatMap((range, index) => {
    const previous = ranges
      .slice(0, index)
      .reverse()
      .find(
        ({ resolutionNumber, series }) =>
          resolutionNumber === range.resolutionNumber && series === range.series,
      );
    if (!previous) return [];
    const first = previous.lastNumber + 1;
    const last = range.firstNumber - 1;
    if (last < first) return [];
    return [`${range.series}${first}${last > first ? ` a ${range.series}${last}` : ""}`];
  });

const toCsv = (rows: (string | number)[][]): string =>
  rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");

// Columnas de la facturación computarizada en la guía DMI V2.1 de la DGI.
export const buildUsedInvoicesCsv = (ranges: UsedInvoiceRange[], branch: string): string =>
  toCsv([
    ["Sucursal", "Factura inicial", "Factura final", "Serie"],
    ...ranges.map((row) => [branch.trim(), row.firstNumber, row.lastNumber, row.series]),
  ]);

export const buildVoidedInvoicesCsv = (voided: VoidedInvoice[], branch: string): string =>
  toCsv([
    ["Sucursal", "No. factura anulada", "Serie", "Fecha de anulación"],
    ...voided.map((row) => [
      branch.trim(),
      row.number,
      row.series,
      formatBusinessDate(row.voidedAt),
    ]),
  ]);
