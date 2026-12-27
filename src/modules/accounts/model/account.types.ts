import type { UserRole } from "../../auth";

export interface UserAccount {
  id: string;
  username: string;
  email?: string;
  firstName: string;
  lastName: string;
  pin?: string;
  hasPin?: boolean;
  secondFactorEnabled?: boolean;
  password?: string;
  currentPassword?: string;
  role: UserRole;
  accessRoleId?: string;
  accessRoleName?: string;
  isActive: boolean;
  createdAt: string;
  lastVisit?: string;
  workDays?: string[];
  extraDays?: { date: string; notes?: string }[];
}

export interface AccountData {
  nombreCompleto: string;
  nombreUsuario: string;
  email: string;
  /** Ausente en servidores que no ofrecen el código del teléfono. */
  secondFactorEnabled?: boolean;
}

export type AccountSection = "profile" | "appearance" | "security";
export type CredentialKind = "password" | "pin";
