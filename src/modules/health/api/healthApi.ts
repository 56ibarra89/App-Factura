import { getApiBaseUrl as getSharedApiBaseUrl } from "../../../shared/api";

export const getApiBaseUrl = (): string => {
  return getSharedApiBaseUrl();
};

export const checkBackendHealthApi = async (
  timeoutMs = 4000,
): Promise<boolean> => {
  const baseUrl = getApiBaseUrl();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${baseUrl}/health/ready`, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json, text/plain, */*",
      },
    });
    clearTimeout(timeoutId);
    if (!response.ok) {
      return false;
    }
    const contentType = response.headers?.get?.("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const payload = (await response.json().catch(() => null)) as
        | { status?: string; database?: string }
        | null;
      if (payload && payload.status && payload.status !== "ok") {
        return false;
      }
    }
    return true;
  } catch {
    clearTimeout(timeoutId);
    return false;
  }
};
