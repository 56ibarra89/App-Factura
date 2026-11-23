import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth";
import { useGeneralSettings } from "../../settings";
import {
  shiftRepository as defaultShiftRepository,
  type IShiftRepository,
} from "../api/shiftRepository";
import { useCaja } from "../model/CajaContext";
import type {
  CashDenominationCount,
  Shift,
  ShiftCloseCount,
  ShiftClosePreview,
} from "../model/cash-register.types";
import {
  receiptPrinter,
  type ReceiptPrinter,
} from "../../../shared/printing";
import { printerDispatcherService } from "../../devices";

export function useCloseCashRegister(
  printer: ReceiptPrinter = receiptPrinter,
  repository: IShiftRepository = defaultShiftRepository,
) {
  const navigate = useNavigate();
  const { role, logout } = useAuth();
  const { currentShift, cerrarCaja } = useCaja();
  const { config } = useGeneralSettings();
  const [closeType, setCloseTypeState] = useState<'HANDOVER' | 'END_OF_DAY'>('HANDOVER');
  const [amount, setAmountState] = useState("");
  const [usdAmount, setUsdAmountState] = useState("");
  const [declaredCardAmount, setDeclaredCardAmountState] = useState("");
  const [declaredAppAmount, setDeclaredAppAmountState] = useState("");
  const [loading, setLoading] = useState(false);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [error, setError] = useState("");
  const [printShift, setPrintShift] = useState<Shift | null>(null);
  const [preview, setPreview] = useState<ShiftClosePreview | null>(null);
  const [blockersOpen, setBlockersOpen] = useState(false);
  const [requiresAuthorization, setRequiresAuthorization] = useState(false);
  const [discrepancyReason, setDiscrepancyReason] = useState("");
  const [authorizationPin, setAuthorizationPin] = useState("");
  const [denominationBreakdown, setDenominationBreakdown] = useState<
    CashDenominationCount[] | undefined
  >();
  const [usdDenominationBreakdown, setUsdDenominationBreakdown] =
    useState<CashDenominationCount[]>();
  const previewRequest = useRef(0);

  const refreshPreview = useCallback(
    async (
      counted?: ShiftCloseCount | number,
      typeOverride?: 'HANDOVER' | 'END_OF_DAY',
    ) => {
      if (!currentShift?.id) return null;
      const request = ++previewRequest.current;
      setPreflightLoading(true);
      const targetCloseType = typeOverride ?? closeType;
      try {
        const result = await repository.getClosePreview(
          currentShift.id,
          counted,
          targetCloseType,
        );
        if (request !== previewRequest.current) return null;
        setPreview(result);
        if (targetCloseType === 'END_OF_DAY') {
          setBlockersOpen(!result.canClose);
        } else {
          setBlockersOpen(false);
        }
        if (counted !== undefined) {
          setRequiresAuthorization(result.requiresAuthorization === true);
        }
        return result;
      } catch (caught: unknown) {
        if (request !== previewRequest.current) return null;
        setError(
          caught instanceof Error
            ? caught.message
            : "No fue posible validar el turno antes del cierre.",
        );
        return null;
      } finally {
        if (request === previewRequest.current) setPreflightLoading(false);
      }
    },
    [currentShift?.id, repository, closeType],
  );

  useEffect(() => {
    void refreshPreview();
    return () => { previewRequest.current += 1; };
  }, [refreshPreview]);

  const resetAuthorization = () => {
    setRequiresAuthorization(false);
    setDiscrepancyReason("");
    setAuthorizationPin("");
  };

  const setCloseType = (type: 'HANDOVER' | 'END_OF_DAY') => {
    if (type === closeType) return;
    resetAuthorization();
    setCloseTypeState(type);
  };

  const requiresUsdCount = preview?.requiresUsdCount === true;
  const usdCents = Number(usdAmount) * 100;
  const validUsd =
    !requiresUsdCount ||
    (usdAmount.trim() !== "" && Number.isFinite(usdCents) && usdCents >= 0 &&
      Math.abs(usdCents - Math.round(usdCents)) < 1e-7);
  const validAmount =
    amount.trim() !== "" &&
    Number.isFinite(Number(amount)) &&
    Number(amount) >= 0 &&
    (declaredCardAmount.trim() === "" ||
      (Number.isFinite(Number(declaredCardAmount)) &&
        Number(declaredCardAmount) >= 0)) &&
    (declaredAppAmount.trim() === "" ||
      (Number.isFinite(Number(declaredAppAmount)) &&
        Number(declaredAppAmount) >= 0));

  const validAuthorization =
    !requiresAuthorization ||
    (discrepancyReason.trim().length >= 5 &&
      /^\d{6}$/.test(authorizationPin));
  const canSubmit =
    validAmount && validUsd &&
    Boolean(preview?.canClose) &&
    validAuthorization &&
    !loading &&
    !preflightLoading;

  const setAmount = (value: string) => {
    setAmountState(value);
    setDenominationBreakdown(undefined);
    resetAuthorization();
  };

  const setUsdAmount = (value: string) => {
    setUsdAmountState(value);
    setUsdDenominationBreakdown(undefined);
    resetAuthorization();
  };

  const setDeclaredCardAmount = (value: string) => {
    setDeclaredCardAmountState(value);
    resetAuthorization();
  };

  const setDeclaredAppAmount = (value: string) => {
    setDeclaredAppAmountState(value);
    resetAuthorization();
  };

  const applyDenominationBreakdown = (
    entries: CashDenominationCount[],
    total: number,
  ) => {
    setDenominationBreakdown(entries);
    setAmountState(total.toFixed(2));
    resetAuthorization();
  };

  const applyUsdDenominationBreakdown = (
    entries: CashDenominationCount[],
    total: number,
  ) => {
    setUsdDenominationBreakdown(entries);
    setUsdAmountState(total.toFixed(2));
    resetAuthorization();
  };

  const completeClose = async (authorizationNeeded: boolean) => {
    const cardNum = Number(declaredCardAmount) || 0;
    const appNum = Number(declaredAppAmount) || 0;

    const closedShift = await cerrarCaja({
      closingAmount: Number(amount) || 0,
      countedUsd: requiresUsdCount ? Number(usdAmount) : undefined,
      declaredCardAmount: cardNum,
      declaredAppAmount: appNum,
      discrepancyReason: authorizationNeeded
        ? discrepancyReason.trim()
        : undefined,
      authorizationPin: authorizationNeeded ? authorizationPin : undefined,
      denominationBreakdown,
      usdDenominationBreakdown: requiresUsdCount ? usdDenominationBreakdown : undefined,
      closeType,
    });
    setPrintShift(closedShift);

    if (config.autoPrintReceipt) {
      try {
        const cashierPrinter =
          await printerDispatcherService.getCashierPrinter();
        await printer.print({
          renderDelayMs: 500,
          settleDelayMs: 1000,
          deviceName: cashierPrinter?.windowsDeviceName,
        });
      } catch (printError: unknown) {
        console.error(
          "La caja cerró, pero no se pudo imprimir el arqueo:",
          printError,
        );
      }
    }

    if (role === "admin") {
      navigate("/home", { replace: true });
    } else {
      const logoutResult = await logout();
      navigate(logoutResult.success ? "/" : "/home", { replace: true });
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError("");
    try {
      const latestPreview = await refreshPreview(
        {
          cash: Number(amount) || 0,
          usd: requiresUsdCount ? Number(usdAmount) : undefined,
          card: Number(declaredCardAmount) || 0,
          app: Number(declaredAppAmount) || 0,
        },
        closeType,
      );
      if (!latestPreview?.canClose) {
        if (closeType === 'END_OF_DAY') {
          setBlockersOpen(true);
        }
        return;
      }
      if (Boolean(latestPreview.requiresUsdCount) !== requiresUsdCount) {
        setAmountState("");
        setUsdAmountState("");
        setDenominationBreakdown(undefined);
        setUsdDenominationBreakdown(undefined);
        resetAuthorization();
        setError("El efectivo del turno cambió. Revisa las monedas y vuelve a ingresar el conteo.");
        return;
      }

      const authorizationNeeded =
        latestPreview.requiresAuthorization === true;
      setRequiresAuthorization(authorizationNeeded);
      if (
        authorizationNeeded &&
        (discrepancyReason.trim().length < 5 ||
          !/^\d{6}$/.test(authorizationPin))
      ) {
        return;
      }

      await completeClose(authorizationNeeded);
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Error al cerrar la caja. Por favor, intenta de nuevo.",
      );
      await refreshPreview(
        {
          cash: Number(amount) || 0,
          usd: requiresUsdCount ? Number(usdAmount) : undefined,
          card: Number(declaredCardAmount) || 0,
          app: Number(declaredAppAmount) || 0,
        },
        closeType,
      );
    } finally {
      setLoading(false);
    }
  };

  return {
    closeType,
    setCloseType,
    amount,
    setAmount,
    usdAmount,
    setUsdAmount,
    requiresUsdCount,
    incompleteUsdHistory: preview?.incompleteUsdHistory === true,
    declaredCardAmount,
    setDeclaredCardAmount,
    declaredAppAmount,
    setDeclaredAppAmount,
    applyDenominationBreakdown,
    denominationBreakdown,
    applyUsdDenominationBreakdown,
    usdDenominationBreakdown,
    loading,
    preflightLoading,
    error,
    requiresAuthorization,
    discrepancyReason,
    setDiscrepancyReason,
    authorizationPin,
    setAuthorizationPin,
    canSubmit,
    currentShift,
    printShift,
    preview,
    blockersOpen,
    setBlockersOpen,
    handleSubmit,
    handleCancel: () => navigate("/home"),
    handleReviewOrders: () => navigate("/ordenes"),
    refreshPreview,
  };
}
