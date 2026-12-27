import { apiClient } from "../../../shared/api";
import type { UserAccount } from "../model/account.types";
import type { SecurityReview } from "../model/securityReviewDomain";

export interface UserProfile extends UserAccount {
  themePreference?: "light" | "dark";
  failedLoginAttempts?: number;
  lockedUntil?: string;
  lockoutLevel?: number;
}

export type UserMutationPayload = Partial<
  Pick<
    UserProfile,
    | "username"
    | "email"
    | "firstName"
    | "lastName"
    | "pin"
    | "password"
    | "role"
    | "accessRoleId"
    | "isActive"
    | "workDays"
    | "themePreference"
    | "currentPassword"
  >
>;

export interface UserDirectoryGateway {
  list(): Promise<UserProfile[]>;
  listDirectory?(): Promise<UserProfile[]>;
}

export interface UserAdministrationGateway {
  create(payload: UserMutationPayload): Promise<UserProfile>;
  update(id: string, payload: UserMutationPayload): Promise<UserProfile>;
  delete(id: string): Promise<void>;
  unlock(id: string): Promise<void>;
  getSecurityReview(): Promise<SecurityReview>;
}

export interface UserProfileGateway {
  findByUsername(username: string): Promise<UserProfile>;
  updateOwn(payload: UserMutationPayload): Promise<UserProfile>;
}

export interface SecondFactorGateway {
  prepareSecondFactor(currentPassword: string): Promise<{ secret: string; secretUri: string }>;
  enableSecondFactor(payload: {
    currentPassword: string;
    secret: string;
    passcode: string;
  }): Promise<{ recoveryCodes: string[] }>;
  disableSecondFactor(payload: { currentPassword: string; passcode?: string }): Promise<void>;
}

export interface UserScheduleGateway {
  addExtraDay(id: string, date: string, notes?: string): Promise<void>;
  removeExtraDay(id: string, date: string): Promise<void>;
}

type UsersHttpAdapter = UserDirectoryGateway &
  UserAdministrationGateway &
  UserProfileGateway &
  SecondFactorGateway &
  UserScheduleGateway;

/** Escribir mal la contraseña no significa que la sesión haya terminado. */
const isWrongPassword = (message: string) => message === "La contraseña actual es incorrecta.";

function postSecondFactor<T>(action: "prepare" | "enable" | "disable", payload: object): Promise<T> {
  return apiClient(`/users/me/second-factor/${action}`, {
    method: "POST",
    body: JSON.stringify(payload),
    isOperationRejection: isWrongPassword,
  });
}

export const usersGateway: UsersHttpAdapter = {
  list: () => apiClient("/users"),
  listDirectory: () => apiClient("/users/directory"),
  getSecurityReview: () => apiClient("/users/security-review"),
  findByUsername: (username) =>
    apiClient(`/users/username/${encodeURIComponent(username)}`),

  create: (payload) =>
    apiClient("/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  update: (id, payload) =>
    apiClient(`/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  updateOwn: (payload) =>
    apiClient("/users/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
      isOperationRejection: (message) => !!payload.currentPassword && isWrongPassword(message),
    }),

  prepareSecondFactor: (currentPassword) => postSecondFactor("prepare", { currentPassword }),
  enableSecondFactor: (payload) => postSecondFactor("enable", payload),
  disableSecondFactor: (payload) => postSecondFactor("disable", payload),

  async delete(id) {
    await apiClient(`/users/${id}`, { method: "DELETE" });
  },

  async unlock(id) {
    await apiClient(`/users/${id}/unlock`, { method: "POST" });
  },

  async addExtraDay(id, date, notes) {
    await apiClient(`/users/${id}/extra-days`, {
      method: "POST",
      body: JSON.stringify({ date, notes }),
    });
  },

  async removeExtraDay(id, date) {
    await apiClient(`/users/${id}/extra-days/${encodeURIComponent(date)}`, {
      method: "DELETE",
    });
  },
};
