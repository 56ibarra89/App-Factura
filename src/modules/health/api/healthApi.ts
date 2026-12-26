import { getApiBaseUrl as getSharedApiBaseUrl } from "../../../shared/api";

export const getApiBaseUrl = (): string => {
  return getSharedApiBaseUrl();
};

export const checkBackendHealthApi = async (
  timeoutMs = 4000,
): Promise<boolean> => {
  const baseUrl = getApiBaseUrl();
  // Sin dirección, la consulta llegaría a quien sirve la página y no a la API.
  if (!baseUrl) return false;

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
    if (!response.ok) {
      return false;
    }
    const payload = (await response.json()) as
      | { status?: string; database?: string }
      | null;
    return payload?.status === "ok" && payload.database === "up";
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
};
