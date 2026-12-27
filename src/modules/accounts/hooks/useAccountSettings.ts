import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth";
import { getThemePreference, setThemePreference, type ThemePreference } from "../../../shared/preferences";
import { validatePasswordStrength } from "../../../shared/validation";
import {
  usersGateway,
  type UserMutationPayload,
  type UserProfile,
  type UserProfileGateway,
} from "../api/usersGateway";
import type { AccountData, CredentialKind } from "../model/account.types";

function profileFields(user: UserProfile): AccountData {
  return {
    nombreCompleto: [user.firstName, user.lastName].filter(Boolean).join(" ").trim(),
    nombreUsuario: user.username,
    email: user.email || "",
    secondFactorEnabled: user.secondFactorEnabled,
  };
}

function saveError(error: unknown, conflict: string) {
  const message = error instanceof Error ? error.message : "";
  if (message.toLowerCase().includes("existe")) return conflict;
  return message || "No se pudieron guardar los cambios. Inténtalo de nuevo.";
}

export function useAccountSettings(gateway: UserProfileGateway = usersGateway) {
  const { username, role, updateUsername, logout } = useAuth();
  const [profile, setProfile] = useState<AccountData>();
  const [draft, setDraft] = useState<AccountData>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const loadedUsername = useRef<string | undefined>(undefined);
  const [saving, setSaving] = useState<"profile" | "theme" | "security" | null>(null);
  const [notice, setNotice] = useState<{ severity: "success" | "error" | "info"; message: string }>();
  const isAdmin = role === "admin";
  const canEditEmail = isAdmin;

  useEffect(() => {
    if (!username || loadedUsername.current === username) return;
    let active = true;
    loadedUsername.current = undefined;
    setLoadFailed(false);
    setProfile(undefined);
    setDraft(undefined);
    gateway.findByUsername(username).then((user) => {
      if (!active) return;
      const fields = profileFields(user);
      loadedUsername.current = username;
      setProfile(fields);
      setDraft(fields);
      if (user.themePreference) setThemePreference(user.themePreference);
    }).catch(() => {
      if (active) setLoadFailed(true);
    });
    return () => { active = false; };
  }, [gateway, username, attempt]);

  function changeField(field: keyof AccountData, value: string) {
    if (draft) setDraft({ ...draft, [field]: value });
    setNotice(undefined);
  }

  async function saveProfile() {
    if (!draft || !profile || saving) return;
    const nombre = draft.nombreCompleto.trim();
    const usuario = draft.nombreUsuario.trim();
    const email = draft.email.trim();
    const changes: UserMutationPayload = {};
    if (usuario.length < 3) {
      setNotice({ severity: "error", message: "El nombre de usuario debe tener al menos 3 caracteres." });
      return;
    }
    if (usuario !== profile.nombreUsuario) changes.username = usuario;
    if (nombre !== profile.nombreCompleto) {
      const [firstName, ...rest] = nombre.split(/\s+/);
      const lastName = rest.join(" ");
      if (!firstName || firstName.length > 80 || lastName.length > 80) {
        setNotice({ severity: "error", message: "Escribe un nombre válido. El nombre y los apellidos admiten hasta 80 caracteres cada uno." });
        return;
      }
      changes.firstName = firstName;
      changes.lastName = lastName;
    }
    if (canEditEmail && email !== profile.email) {
      if (!email) {
        setNotice({ severity: "error", message: "Escribe un correo para sustituir el actual." });
        return;
      }
      changes.email = email;
    }
    if (!Object.keys(changes).length) {
      setDraft(profile);
      setNotice({ severity: "info", message: "No hay cambios pendientes." });
      return;
    }

    setSaving("profile");
    setNotice(undefined);
    try {
      const saved = profileFields(await gateway.updateOwn(changes));
      loadedUsername.current = saved.nombreUsuario;
      setDraft(saved);
      setProfile(saved);
      if (username !== saved.nombreUsuario) updateUsername(saved.nombreUsuario);
      setNotice({ severity: "success", message: "Perfil actualizado." });
    } catch (error) {
      setNotice({ severity: "error", message: saveError(error, "El usuario o el correo ya está en uso.") });
    } finally {
      setSaving(null);
    }
  }

  async function changeTheme(mode: ThemePreference) {
    const previous = getThemePreference();
    if (saving || previous === mode) return;
    setSaving("theme");
    setNotice(undefined);
    setThemePreference(mode);
    try {
      await gateway.updateOwn({ themePreference: mode });
    } catch {
      setThemePreference(previous);
      setNotice({ severity: "error", message: "No se pudo guardar el tema. Se restauró el anterior." });
    } finally {
      setSaving(null);
    }
  }

  async function saveCredential(kind: CredentialKind, currentPassword: string, value: string, confirm: string) {
    if (saving) return;
    if (!currentPassword) return "Escribe tu contraseña actual.";
    if (kind === "pin") {
      if (!/^\d{6}$/.test(value)) return "El PIN debe tener exactamente 6 dígitos.";
    } else {
      const error = validatePasswordStrength(value);
      if (error) return "La nueva contraseña requiere " + error + ".";
      if (value !== confirm) return "Las contraseñas no coinciden.";
    }

    setSaving("security");
    try {
      await gateway.updateOwn({ currentPassword, [kind]: value });
      await logout({ localOnly: true });
    } catch (error) {
      return saveError(error, "Ese PIN ya está en uso. Elige otro.");
    } finally {
      setSaving(null);
    }
  }

  return {
    profile, draft, canEditEmail, saving, loadFailed, notice,
    // Lo activan los administradores; quien dejó de serlo todavía puede quitarlo.
    offersSecondFactor: profile?.secondFactorEnabled === true ||
      (isAdmin && profile?.secondFactorEnabled === false),
    setSecondFactorEnabled: (secondFactorEnabled: boolean) =>
      setProfile((current) => current && { ...current, secondFactorEnabled }),
    unsaved: profile?.nombreCompleto !== draft?.nombreCompleto ||
      profile?.nombreUsuario !== draft?.nombreUsuario || profile?.email !== draft?.email,
    retry: () => setAttempt((n) => n + 1),
    clearNotice: () => setNotice(undefined),
    changeField, saveProfile, changeTheme, saveCredential,
  };
}
