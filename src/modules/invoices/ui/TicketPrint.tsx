import { Box, Typography, GlobalStyles } from "@mui/material";
import type { OrderItem } from "../../orders";
import { useCompanySettings, useGeneralSettings } from "../../settings";
import {
  BUSINESS_TIME_ZONE,
  formatItemName,
} from "../../../shared/format";
import { useAuth } from "../../auth";

interface TicketPrintProps {
  cart: OrderItem[];
  subTotal: number;
  discountAmount?: number;
  taxAmount: number;
  total: number;
  customerName?: string;
  customerRuc?: string;
  customerAddress?: string;
  orderType?: string;
  tableId?: string | null;
  invoiceNumber?: string;
  invoiceResolution?: string;
  cashierName?: string;
  timestamp?: Date | string;
  cancelled?: boolean;
}

const TicketPrint = ({
  cart,
  subTotal,
  discountAmount = 0,
  taxAmount,
  total,
  customerName,
  customerRuc,
  customerAddress,
  orderType,
  tableId,
  invoiceNumber = "000001",
  invoiceResolution,
  cashierName,
  timestamp,
  cancelled = false,
}: TicketPrintProps) => {
  const { config: empresa } = useCompanySettings();
  const { config: general } = useGeneralSettings();
  const { firstName, lastName, username } = useAuth();

  const currentCashier = firstName ? `${firstName} ${lastName || ""}`.trim() : username;
  const displayCashier = cashierName || currentCashier;
  const isFiscalInvoice = Boolean(invoiceNumber && invoiceNumber !== "000001" && invoiceNumber !== "Sin Factura" && !invoiceNumber.startsWith("PED-"));

  const formatDate = () => {
    const parsed = timestamp ? new Date(timestamp) : new Date();
    const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    return d.toLocaleString("es-NI", {
      timeZone: BUSINESS_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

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
            {empresa.businessName}
          </Typography>
          {empresa.ruc && (
            <Typography variant="body2" fontFamily="inherit">
              RUC: {empresa.ruc}
            </Typography>
          )}
          <Typography variant="body2" fontFamily="inherit">
            {empresa.address}
          </Typography>
          <Typography variant="body2" fontFamily="inherit">
            Tel: {empresa.phone}
          </Typography>
          {empresa.email && (
            <Typography variant="body2" fontFamily="inherit">
              Correo: {empresa.email}
            </Typography>
          )}
          {isFiscalInvoice && invoiceResolution && (
            <Typography variant="body2" fontFamily="inherit" fontSize="10px" mt={1}>
              Resolución DGI: {invoiceResolution}
            </Typography>
          )}
          {cancelled && (
            <Typography variant="h6" fontFamily="inherit" fontWeight="bold" mt={1}>
              *** ANULADO ***
            </Typography>
          )}
        </Box>

        <Box mb={2}>
          <Typography variant="body2" fontFamily="inherit">
            Fecha: {formatDate()}
          </Typography>
          <Typography variant="body2" fontFamily="inherit">
            {isFiscalInvoice ? `Ticket #: ${invoiceNumber}` : `Pedido #: ${invoiceNumber}`}
          </Typography>
          {tableId && (
            <Typography variant="body2" fontFamily="inherit" fontWeight="bold">
              Mesa: {tableId}
            </Typography>
          )}
          {orderType && (
            <Typography variant="body2" fontFamily="inherit">
              Tipo: {orderType.toUpperCase()}
            </Typography>
          )}
          {customerName && (
            <Typography variant="body2" fontFamily="inherit">
              Cliente: {customerName}
            </Typography>
          )}
          {customerRuc && (
            <Typography variant="body2" fontFamily="inherit">
              RUC del cliente: {customerRuc}
            </Typography>
          )}
          {customerAddress && (
            <Typography variant="body2" fontFamily="inherit">
              Dirección: {customerAddress}
            </Typography>
          )}
          <Typography variant="body2" fontFamily="inherit">
            Le atendió: {displayCashier}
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
          <Box display="flex" justifyContent="space-between">
            <Typography
              variant="body2"
              fontFamily="inherit"
              sx={{ width: "15%" }}
            >
              CANT
            </Typography>
            <Typography
              variant="body2"
              fontFamily="inherit"
              sx={{ width: "55%" }}
            >
              DESCRIP
            </Typography>
            <Typography
              variant="body2"
              fontFamily="inherit"
              sx={{ width: "30%", textAlign: "right" }}
            >
              TOTAL
            </Typography>
          </Box>
        </Box>

        <Box mb={2}>
          {cart.map((item, idx) => {
            const itemTotal =
              item.price *
              Math.max(0, item.quantity - (item.giftQuantity || 0));
            const nameFormatted = formatItemName(item.name, item.size);

            return (
              <Box key={idx} mb={1}>
                <Box display="flex" justifyContent="space-between">
                  <Typography
                    variant="body2"
                    fontFamily="inherit"
                    sx={{ width: "15%" }}
                  >
                    {item.quantity}
                  </Typography>
                  <Typography
                    variant="body2"
                    fontFamily="inherit"
                    sx={{ width: "55%" }}
                  >
                    {nameFormatted}
                  </Typography>
                  <Typography
                    variant="body2"
                    fontFamily="inherit"
                    sx={{ width: "30%", textAlign: "right" }}
                  >
                    {itemTotal.toFixed(2)}
                  </Typography>
                </Box>
                <Typography variant="body2" fontFamily="inherit" sx={{ pl: "15%" }}>
                  P. unit.: {item.price.toFixed(2)}
                </Typography>
                {Number(item.giftQuantity) > 0 && (
                  <Typography variant="body2" fontFamily="inherit" sx={{ pl: "15%" }}>
                    Cortesía: {item.giftQuantity} sin valor comercial
                  </Typography>
                )}
                {item.comboSelections?.map((selection, sIdx) => {
                  const sizeText =
                    selection.size && selection.size !== "único"
                      ? ` (${selection.size})`
                      : "";
                  const surcharge =
                    Number(selection.extraPrice || 0) +
                    (selection.extras ?? []).reduce(
                      (sum, extra) => sum + extra.price,
                      0,
                    );
                  const extraText =
                    surcharge > 0 ? ` (+${surcharge.toFixed(2)})` : "";
                  return (
                    <Box
                      display="flex"
                      justifyContent="space-between"
                      key={`combo-sel-${sIdx}`}
                      pl={1.5}
                    >
                      <Typography
                        variant="body2"
                        fontFamily="inherit"
                        sx={{ width: "15%", fontSize: "0.75rem" }}
                      />
                      <Typography
                        variant="body2"
                        fontFamily="inherit"
                        sx={{ width: "85%", fontSize: "0.75rem" }}
                      >
                        - {selection.quantity}x {selection.productName}
                        {sizeText}
                        {extraText}
                        {selection.extras?.length
                          ? ` — Extras: ${selection.extras.map((extra) => extra.name).join(", ")}`
                          : ""}
                      </Typography>
                    </Box>
                  );
                })}
                {item.extras?.map((extra, eIdx) => (
                  <Box
                    display="flex"
                    justifyContent="space-between"
                    key={`extra-${eIdx}`}
                    pl={2}
                  >
                    <Typography
                      variant="body2"
                      fontFamily="inherit"
                      sx={{ width: "15%" }}
                    ></Typography>
                    <Typography
                      variant="body2"
                      fontFamily="inherit"
                      sx={{ width: "55%" }}
                    >
                      + {extra.name}
                    </Typography>
                    <Typography
                      variant="body2"
                      fontFamily="inherit"
                      sx={{ width: "30%", textAlign: "right" }}
                    >
                      {extra.price.toFixed(2)}
                    </Typography>
                  </Box>
                ))}
              </Box>
            );
          })}
        </Box>

        <Box mb={2} sx={{ borderTop: "1px dashed black", pt: 1 }}>
          <Box display="flex" justifyContent="space-between">
            <Typography variant="body2" fontFamily="inherit">
              Subtotal:
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {general.currencySymbol}
              {subTotal.toFixed(2)}
            </Typography>
          </Box>
          {discountAmount > 0 && (
            <Box display="flex" justifyContent="space-between">
              <Typography variant="body2" fontFamily="inherit">
                Descuento:
              </Typography>
              <Typography variant="body2" fontFamily="inherit">
                -{general.currencySymbol}
                {discountAmount.toFixed(2)}
              </Typography>
            </Box>
          )}
          <Box display="flex" justifyContent="space-between">
            <Typography variant="body2" fontFamily="inherit">
              IVA:
            </Typography>
            <Typography variant="body2" fontFamily="inherit">
              {general.currencySymbol}
              {taxAmount.toFixed(2)}
            </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between" mt={1}>
            <Typography variant="body1" fontFamily="inherit" fontWeight="bold">
              TOTAL:
            </Typography>
            <Typography variant="body1" fontFamily="inherit" fontWeight="bold">
              {general.currencySymbol}
              {total.toFixed(2)}
            </Typography>
          </Box>
        </Box>

        <Box textAlign="center" mt={3} mb={5}>
          <Typography variant="body2" fontFamily="inherit">
            {empresa.ticketFooter}
          </Typography>
        </Box>
      </Box>
    </>
  );
};

export default TicketPrint;
