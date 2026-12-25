import { useState } from "react";
import { Box, Typography } from "@mui/material";
import { BackButton, PageHeader } from "../../../shared/ui";
import type { Invoice } from "../model/invoice.types";
import InvoiceDetailsDialog from "../ui/InvoiceDetailsDialog";
import { invoiceGateway } from "../api/invoiceGateway";
import { useInvoiceHistory } from "../hooks/useInvoiceHistory";
import InvoiceFilters from "../ui/InvoiceFilters";
import InvoiceTable from "../ui/InvoiceTable";
import { PERMISSIONS, PinValidationDialog, useAuth } from "../../auth";
import { receiptPrinter, type ReceiptPrinter } from "../../../shared/printing";
import { printerDispatcherService } from "../../devices";

interface InvoicesPageProps {
  printer?: ReceiptPrinter;
}

const InvoicesPage = ({ printer = receiptPrinter }: InvoicesPageProps) => {
  const {
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    searchQuery,
    setSearchQuery,
    selectedPaymentMethod,
    setSelectedPaymentMethod,
    paymentMethodOptions,
    loading,
    orders,
    totalRows,
    page,
    rowsPerPage,
    changePage,
    changeRowsPerPage,
    handleSearchClick,
  } = useInvoiceHistory();

  const { role } = useAuth();
  const [selectedOrder, setSelectedOrder] = useState<Invoice | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [orderToPrint, setOrderToPrint] = useState<Invoice | null>(null);
  const [isViewOnly, setIsViewOnly] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDownloadPdf = async () => {
    if (!selectedOrder) return;
    setDownloadingPdf(true);
    try {
      await invoiceGateway.downloadPdf(
        selectedOrder.id,
        selectedOrder.invoiceNumber,
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrint = (order: Invoice) => {
    setIsViewOnly(false);

    if (role === "admin") {
      setSelectedOrder(order);
      setPreviewOpen(true);
    } else {
      setOrderToPrint(order);
      setPinDialogOpen(true);
    }
  };

  const handleView = (order: Invoice) => {
    setSelectedOrder(order);
    setIsViewOnly(true);
    setPreviewOpen(true);
  };

  const handlePinSuccess = () => {
    if (orderToPrint) {
      setSelectedOrder(orderToPrint);
      setPreviewOpen(true);
    }
    setPinDialogOpen(false);
    setOrderToPrint(null);
  };

  const handleClosePreview = () => {
    setPreviewOpen(false);
    setSelectedOrder(null);
  };

  const handleConfirmPrint = async () => {
    const cashierPrinter = await printerDispatcherService.getCashierPrinter();
    await printer.print({
      settleDelayMs: 500,
      deviceName: cashierPrinter?.windowsDeviceName,
    });
    handleClosePreview();
  };

  return (
    <Box
      minHeight="100vh"
      sx={{
        bgcolor: "background.default",
        pt: 4,
        pb: 4,
        px: { xs: 2, md: 6 },
      }}
    >
      <PageHeader
        title="Consultar Facturas"
        startContent={<BackButton to="/home" />}
      />

      <Typography variant="body1" color="text.secondary" mb={3} mt={2}>
        Consulta el registro histórico de ventas. Filtra por rango de fechas,
        método de pago o busca por cliente/cajero/ID.
      </Typography>

      <InvoiceFilters
        startDate={startDate}
        setStartDate={setStartDate}
        endDate={endDate}
        setEndDate={setEndDate}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        selectedPaymentMethod={selectedPaymentMethod}
        onPaymentMethodChange={setSelectedPaymentMethod}
        paymentMethodOptions={paymentMethodOptions}
        onSearchClick={handleSearchClick}
      />

      <InvoiceTable
        orders={orders}
        totalRows={totalRows}
        page={page}
        rowsPerPage={rowsPerPage}
        loading={loading}
        onPrintClick={handlePrint}
        onViewClick={handleView}
        onPageChange={changePage}
        onRowsPerPageChange={changeRowsPerPage}
      />

      {selectedOrder && (
        <InvoiceDetailsDialog
          open={previewOpen}
          onClose={handleClosePreview}
          cart={selectedOrder.items}
          subTotal={selectedOrder.subTotal || 0}
          taxAmount={selectedOrder.taxAmount || 0}
          discountAmount={selectedOrder.discountAmount || 0}
          total={selectedOrder.total}
          customerName={selectedOrder.customerName}
          customerRuc={selectedOrder.customerRuc}
          customerAddress={selectedOrder.customerAddress}
          orderType={selectedOrder.orderType}
          invoiceNumber={selectedOrder.invoiceNumber || "Sin Factura"}
          invoiceResolution={selectedOrder.invoiceResolution}
          cashierName={selectedOrder.cashierName}
          tableId={selectedOrder.tableId}
          timestamp={selectedOrder.paidAt ?? selectedOrder.timestamp}
          cancelled={selectedOrder.status === "cancelled"}
          title={`Factura #${selectedOrder.invoiceNumber || "Sin Factura"} - ${selectedOrder.customerName || "Cliente"}`}
          confirmText="Imprimir"
          showConfirmButton={!isViewOnly}
          onConfirm={handleConfirmPrint}
          onDownloadPdf={handleDownloadPdf}
          downloadingPdf={downloadingPdf}
        />
      )}

      {/* Security Dialog for Reprinting */}
      <PinValidationDialog
        open={pinDialogOpen}
        onClose={() => {
          setPinDialogOpen(false);
          setOrderToPrint(null);
        }}
        onSuccess={handlePinSuccess}
        title="Autorización de Reimpresión"
        requiredPermission={PERMISSIONS.AUTHORIZATIONS_APPROVE}
      />
    </Box>
  );
};

export default InvoicesPage;
