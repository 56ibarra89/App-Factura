import { useState, useEffect, useCallback, useRef } from "react";
import { checkBackendHealthApi } from "../api/healthApi";
import type {
  HealthState,
  UseBackendHealthOptions,
  UseBackendHealthReturn,
} from "../model/health.types";

export const useBackendHealth = (
  options: UseBackendHealthOptions = {},
): UseBackendHealthReturn => {
  const { retryIntervalMs = 4000, timeoutMs = 4000 } = options;

  const [state, setState] = useState<HealthState>({
    status: "checking",
    error: null,
    retryCount: 0,
    lastChecked: null,
  });

  const [isChecking, setIsChecking] = useState<boolean>(false);
  const isMountedRef = useRef<boolean>(true);

  const pendingCheck = useRef<Promise<boolean> | null>(null);

  const runCheck = useCallback(async (): Promise<boolean> => {
    setIsChecking(true);
    const isOk = await checkBackendHealthApi(timeoutMs);

    if (!isMountedRef.current) return isOk;

    if (isOk) {
      setState({
        status: "connected",
        error: null,
        retryCount: 0,
        lastChecked: new Date(),
      });
    } else {
      setState((prev) => ({
        status: "disconnected",
        error: "El servidor backend no está respondiendo o no está disponible.",
        retryCount: prev.retryCount + 1,
        lastChecked: new Date(),
      }));
    }

    setIsChecking(false);
    return isOk;
  }, [timeoutMs]);

  const checkHealth = useCallback(() => {
    // El montaje doble en desarrollo y el botón de reintento comparten la consulta.
    pendingCheck.current ??= runCheck().finally(() => {
      pendingCheck.current = null;
    });
    return pendingCheck.current;
  }, [runCheck]);

  useEffect(() => {
    isMountedRef.current = true;
    checkHealth();

    return () => {
      isMountedRef.current = false;
    };
  }, [checkHealth]);

  useEffect(() => {
    if (state.status !== "disconnected" || isChecking) return;

    const timer = setTimeout(() => {
      checkHealth();
    }, retryIntervalMs);

    return () => clearTimeout(timer);
  }, [state.status, state.retryCount, isChecking, retryIntervalMs, checkHealth]);

  return {
    ...state,
    isChecking,
    retryConnection: checkHealth,
  };
};
