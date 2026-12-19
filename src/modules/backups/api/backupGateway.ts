import { ApiClientError, apiClient, authorizedFetch } from "../../../shared/api";

export const MAX_BACKUP_UPLOAD_BYTES = 100 * 1024 * 1024;
export const MAX_BACKUP_UPLOAD_MB = MAX_BACKUP_UPLOAD_BYTES / (1024 * 1024);

export function getBackupFileValidationError(file: File): string | null {
  if (!file.name.toLowerCase().endsWith(".sql")) {
    return "Selecciona un archivo de respaldo con extensión .sql";
  }
  if (file.size === 0) {
    return "El archivo de respaldo está vacío";
  }
  if (file.size > MAX_BACKUP_UPLOAD_BYTES) {
    return `El respaldo supera el límite de ${MAX_BACKUP_UPLOAD_MB} MB`;
  }
  return null;
}

export type BackupType = 'AUTOMATIC' | 'MANUAL' | 'SHIFT_CLOSE' | 'SAFETY_SNAPSHOT';
export type BackupLocation = 'LOCAL' | 'CLOUD' | 'SYNCED';

export interface BackupItem {
  filename: string;
  sizeBytes: number;
  sizeMb: number;
  createdAt: string;
  type: BackupType;
  location: BackupLocation;
}

export interface BackupConfig {
  enabled: boolean;
  hour: number;
  minute: number;
  backupOnShiftClose: boolean;
  retentionDays: number;
  minFreeDiskMb?: number;
  failureAlertThreshold?: number;
}

export interface BackupStatus {
  externalDestinationConfigured: boolean;
  singleDiskRisk: boolean;
  availableDiskBytes: number | null;
  availableDiskMb: number | null;
  totalDiskBytes: number | null;
  totalDiskMb: number | null;
  minFreeDiskMb: number;
  lowDiskAlert: boolean;
  failureAlertThreshold: number;
  consecutiveFailures: number;
  repeatedFailureAlert: boolean;
  lastAttemptAt: string | null;
  lastResult: "SUCCESS" | "FAILED" | null;
  lastBackupFilename: string | null;
  lastBackupType: BackupType | null;
  lastSizeBytes: number | null;
  lastSizeMb: number | null;
  lastError: string | null;
}

export interface RestoreResult {
  success: boolean;
  safetySnapshot: string;
  restoredFrom: string;
  message: string;
}

export interface BackupGateway {
  list(): Promise<BackupItem[]>;
  getStatus?(): Promise<BackupStatus | null>;
  generate(): Promise<BackupItem>;
  getConfig(): Promise<BackupConfig>;
  updateConfig(config: Partial<BackupConfig>): Promise<BackupConfig>;
  download(filename: string): Promise<void>;
  restore(filename: string): Promise<RestoreResult>;
  restoreFromFile(file: File): Promise<RestoreResult>;
  delete(filename: string): Promise<{ success: boolean; message: string }>;
}

export const backupGateway: BackupGateway = {
  async list(): Promise<BackupItem[]> {
    const data = await apiClient("/backups");
    return data || [];
  },

  async getStatus(): Promise<BackupStatus | null> {
    try {
      return await apiClient<BackupStatus>("/backups/status");
    } catch (error: unknown) {
      if (error instanceof ApiClientError && error.status === 404) {
        return null;
      }
      throw error;
    }
  },

  async generate(): Promise<BackupItem> {
    return apiClient("/backups/generate", {
      method: "POST",
      timeoutMs: 120_000,
    });
  },

  async getConfig(): Promise<BackupConfig> {
    return apiClient("/backups/config");
  },

  async updateConfig(config: Partial<BackupConfig>): Promise<BackupConfig> {
    return apiClient("/backups/config", {
      method: "PUT",
      body: JSON.stringify(config),
    });
  },

  async download(filename: string): Promise<void> {
    const response = await authorizedFetch(
      `/backups/${encodeURIComponent(filename)}/download`,
      {
        timeoutMs: 120_000,
      },
    );

    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const downloadAnchor = document.createElement("a");
    downloadAnchor.href = blobUrl;
    downloadAnchor.download = filename;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
    window.setTimeout(() => {
      window.URL.revokeObjectURL(blobUrl);
    }, 1000);
  },

  async restore(filename: string): Promise<RestoreResult> {
    return apiClient("/backups/restore", {
      method: "POST",
      body: JSON.stringify({ filename }),
      timeoutMs: 120_000,
    });
  },

  async restoreFromFile(file: File): Promise<RestoreResult> {
    const validationError = getBackupFileValidationError(file);
    if (validationError) throw new Error(validationError);

    const formData = new FormData();
    formData.append("file", file);
    return apiClient("/backups/restore", {
      method: "POST",
      body: formData,
      timeoutMs: 120_000,
    });
  },

  async delete(filename: string): Promise<{ success: boolean; message: string }> {
    return apiClient(`/backups/${encodeURIComponent(filename)}`, {
      method: "DELETE",
    });
  },
};
