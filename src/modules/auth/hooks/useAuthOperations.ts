import { useCallback, useState } from "react";
import type { IAuthService } from "../model/auth-service.types";
import type { AuthPreferencesGateway } from "../api/authPreferencesGateway";
import type { SecureTokenGateway } from "../api/secureTokenGateway";
import { logService } from "../../audit";
import type { LoginLockoutState } from "./useLoginLockout";
import type { PinLockoutState } from "./usePinLockout";
import type { AuthSessionController } from "./useAuthSession";
import type { LoginOutcome, LogoutOptions, LogoutResult } from "../model/auth-service.types";
export type { LogoutOptions };
import {
  PERMISSIONS,
  type PermissionCode,
} from "../model/permission.types";

export interface PinValidationResult {
  success: boolean;
  error?: string;
}

function getAuthenticationError(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Error en la autenticación";
}

interface UseAuthOperationsOptions {
  service: IAuthService;
  session: AuthSessionController;
  loginLockout: LoginLockoutState;
  pinLockout: PinLockoutState;
  tokenGateway: SecureTokenGateway;
  preferencesGateway: AuthPreferencesGateway;
}

export function useAuthOperations({
  service,
  session,
  loginLockout,
  pinLockout,
  tokenGateway,
  preferencesGateway,
}: UseAuthOperationsOptions) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const {
    state: sessionState,
    signIn,
    signOut,
  } = session;
  const {
    isLocked: isPinLocked,
    applyServerLockout,
    resetAttempts: resetPinAttempts,
  } = pinLockout;

  const clearError = useCallback(() => {
    setError("");
  }, []);

  const recordLogoutAudit = useCallback(
    async (options?: LogoutOptions) => {
      const { username, role } = sessionState;
      if (username) {
        await logService.log(
          username,
          role,
          options?.auditAction ?? "LOGOUT",
          options?.auditDetails ?? "Cierre de sesión de usuario",
        );
      }
    },
    [sessionState],
  );

  const completeLogout = useCallback(
    async (options?: LogoutOptions & { skipAudit?: boolean }) => {
      if (!options?.skipAudit) {
        await recordLogoutAudit(options);
      }

      await tokenGateway.clear();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("appfactura:auth-session-changed"));
      }
      signOut();
    },
    [recordLogoutAudit, signOut, tokenGateway],
  );

  const logout = useCallback(
    async (options?: LogoutOptions): Promise<LogoutResult> => {
      if (options?.localOnly) {
        await completeLogout({ ...options, skipAudit: true });
        return { success: true };
      }
      // Auditar antes de /auth/logout porque el servidor revoca tokenVersion inmediatamente
      await recordLogoutAudit(options);
      const result = await service.logout();
      await completeLogout({ ...options, skipAudit: true });
      return result.success ? result : { success: true };
    },
    [completeLogout, recordLogoutAudit, service],
  );

  const logoutAllDevices = useCallback(async (): Promise<LogoutResult> => {
    await recordLogoutAudit({
      auditDetails: "Cierre de sesión en todos los dispositivos",
    });
    const result = await service.logoutAllDevices();
    if (!result.success) return result;

    await completeLogout({ skipAudit: true });
    return result;
  }, [completeLogout, recordLogoutAudit, service]);

  const login = useCallback(
    async (
      username: string,
      password: string,
      remember = false,
      passcode?: string,
    ): Promise<LoginOutcome> => {
      if (loginLockout.isLoginLocked) {
        setError(
          "Sistema bloqueado por múltiples intentos fallidos.",
        );
        return "failed";
      }

      setLoading(true);
      setError("");

      try {
        const result = await service.login(
          username,
          password,
          passcode,
        );

        if (result.success && result.role) {
          const actualUsername =
            result.username || username;

          if (result.access_token) {
            await tokenGateway.store(
              result.access_token,
              result.refresh_token,
            );
          }
          preferencesGateway.applyTheme(
            result.themePreference === "dark"
              ? "dark"
              : "light",
          );
          preferencesGateway.rememberUsername(
            username,
            remember,
          );
          loginLockout.resetLoginAttempts();
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("appfactura:auth-session-changed"),
            );
          }
          signIn({
            username: actualUsername,
            role: result.role,
            email: result.email || "",
            firstName: result.firstName || "",
            lastName: result.lastName || "",
            accessRoleId: result.accessRoleId,
            accessRoleName: result.accessRoleName,
            permissions: result.permissions || [],
          });

          logService.log(
            username,
            result.role,
            "LOGIN_PASSWORD",
            "Inicio de sesión con contraseña",
          );
          return "success";
        }

        if (result.secondFactorRequired) {
          if (passcode) {
            setError("El código no es correcto o ya se usó. Escribe el que muestra ahora el teléfono.");
          }
          return "second-factor";
        }

        if (result.errorMessage) {
          setError(result.errorMessage);
          return "failed";
        }

        const locked =
          loginLockout.registerFailedLogin(username);
        setError(
          locked
            ? "Demasiados intentos. Bloqueado por 60 segundos."
            : `Credenciales incorrectas. Intentos restantes: ${
                5 - loginLockout.loginAttempts - 1
              }`,
        );
        return "failed";
      } catch (err: unknown) {
        setError(getAuthenticationError(err));
        return "failed";
      } finally {
        setLoading(false);
      }
    },
    [
      loginLockout,
      preferencesGateway,
      service,
      signIn,
      tokenGateway,
    ],
  );

  const loginWithPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (isPinLocked) {
        setError("Sistema bloqueado por seguridad.");
        return false;
      }

      setLoading(true);
      setError("");

      try {
        const result = await service.loginWithPin(pin);

        if (result.success) {
          if (result.access_token) {
            await tokenGateway.store(
              result.access_token,
              result.refresh_token,
            );
          }
          preferencesGateway.applyTheme(
            result.themePreference === "dark"
              ? "dark"
              : "light",
          );
          resetPinAttempts();
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("appfactura:auth-session-changed"),
            );
          }
          signIn({
            username: result.username,
            role: result.role,
            email: "",
            firstName: result.firstName,
            lastName: result.lastName,
            accessRoleId: result.accessRoleId,
            accessRoleName: result.accessRoleName,
            permissions: result.permissions || [],
          });

          logService.log(
            result.username,
            result.role,
            "LOGIN_PIN",
            "Inicio de sesión con PIN",
          );
          return true;
        }

        if (result.retryAfterSeconds) {
          applyServerLockout(result.retryAfterSeconds);
          setError(
            `PIN incorrecto. Reintenta en ${result.retryAfterSeconds} segundos.`,
          );
        } else {
          setError(result.errorMessage || "No fue posible validar el PIN.");
        }
        return false;
      } catch (err: unknown) {
        setError(getAuthenticationError(err));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [
      isPinLocked,
      applyServerLockout,
      preferencesGateway,
      resetPinAttempts,
      service,
      signIn,
      tokenGateway,
    ],
  );

  const validatePinForAction = useCallback(
    async (
      pin: string,
      requiredPermission: PermissionCode = PERMISSIONS.AUTHORIZATIONS_APPROVE,
    ): Promise<PinValidationResult> => {
      if (isPinLocked) {
        return {
          success: false,
          error: "Sistema bloqueado por seguridad",
        };
      }

      try {
        const result = await service.loginWithPin(pin);
        if (
          result.success &&
          result.permissions.includes(requiredPermission)
        ) {
          resetPinAttempts();
          return { success: true };
        }

        if (!result.success && result.retryAfterSeconds) {
          applyServerLockout(result.retryAfterSeconds);
          return {
            success: false,
            error: `PIN incorrecto. Reintenta en ${result.retryAfterSeconds} segundos.`,
          };
        }

        return {
          success: false,
          error: result.success
            ? "Este usuario no tiene permiso para autorizar esta acción."
            : result.errorMessage || "No fue posible validar el PIN.",
        };
      } catch {
        return {
          success: false,
          error: "Error en la validación",
        };
      }
    },
    [
      isPinLocked,
      applyServerLockout,
      resetPinAttempts,
      service,
    ],
  );

  return {
    loading,
    error,
    clearError,
    login,
    loginWithPin,
    logout,
    logoutAllDevices,
    validatePinForAction,
  };
}
