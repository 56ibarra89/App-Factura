import { useState } from "react";
import { getApiBaseUrl, isLocalServerUrl } from "../../../shared/api";
import { usersGateway, type SecondFactorGateway } from "../api/usersGateway";

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "No se pudo completar. Inténtalo de nuevo.";
}

/** Activa o quita el código del teléfono de la propia cuenta. */
export function useSecondFactor(
  onChanged: (enabled: boolean) => void,
  gateway: SecondFactorGateway = usersGateway,
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [setup, setSetup] = useState<{ secret: string; secretUri: string }>();
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>();
  // En la nube, para quitarlo también hace falta un código.
  const [needsCodeToDisable] = useState(() => !isLocalServerUrl(getApiBaseUrl()));

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return {
    busy, error, setup, recoveryCodes, needsCodeToDisable,
    clearError: () => setError(""),
    prepare: (currentPassword: string) => run(async () => {
      setSetup(await gateway.prepareSecondFactor(currentPassword));
      setPassword(currentPassword);
    }),
    enable: (passcode: string) => run(async () => {
      if (!setup) return;
      const result = await gateway.enableSecondFactor({
        currentPassword: password, secret: setup.secret, passcode,
      });
      setPassword("");
      setRecoveryCodes(result.recoveryCodes);
      onChanged(true);
    }),
    disable: (currentPassword: string, passcode: string, onDone: () => void) => run(async () => {
      await gateway.disableSecondFactor({
        currentPassword, ...(passcode ? { passcode } : {}),
      });
      onChanged(false);
      onDone();
    }),
  };
}
