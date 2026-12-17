import { API_TIMEOUT_MS, resolveApiBaseUrl } from '../config/apiConfig';
import { AuthResponse } from '../types/models';
import { tokenStorage } from './tokenStorage';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type UnauthorizedListener = () => void;
let unauthorizedListener: UnauthorizedListener | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setUnauthorizedListener(listener: UnauthorizedListener | null) {
  unauthorizedListener = listener;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = API_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new ApiError(408, 'TIMEOUT', 'Server bilan aloqa vaqti tugadi');
    }
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Serverga ulanib bo‘lmadi. Internet yoki backend ishlayotganini tekshiring.'
    );
  } finally {
    clearTimeout(timer);
  }
}

async function performSingleFlightRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const refreshToken = await tokenStorage.getRefreshToken();
      if (!refreshToken) return null;

      const baseUrl = resolveApiBaseUrl();
      const res = await fetchWithTimeout(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        await tokenStorage.clearTokens();
        unauthorizedListener?.();
        return null;
      }

      const data = (await res.json()) as AuthResponse;
      await tokenStorage.saveTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    auth?: boolean;
    retryOnAuthError?: boolean;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const {
    method = 'GET',
    body,
    auth = true,
    retryOnAuthError = true,
    timeoutMs,
  } = options;

  const baseUrl = resolveApiBaseUrl();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = await tokenStorage.getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetchWithTimeout(
    `${baseUrl}${path}`,
    {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    },
    timeoutMs
  );

  if (res.status === 401 && auth && retryOnAuthError) {
    const newAccessToken = await performSingleFlightRefresh();
    if (newAccessToken) {
      return apiRequest<T>(path, {
        method,
        body,
        auth,
        retryOnAuthError: false,
        timeoutMs,
      });
    }
  }

  return parseJsonResponse<T>(res);
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const errObj = (parsed as { error?: { code?: string; message?: string } })?.error;
    throw new ApiError(
      res.status,
      errObj?.code ?? 'API_ERROR',
      errObj?.message ?? `Xatolik yuz berdi (${res.status})`
    );
  }

  return parsed as T;
}

export interface UploadableImageFile {
  uri: string;
  name: string;
  type: string;
}

export interface UploadImageInput {
  base64?: string | null;
  file?: UploadableImageFile;
}

export async function apiUploadImage<T>(
  path: string,
  input: UploadImageInput
): Promise<T> {
  const base64 = input.base64?.trim();
  if (base64) {
    return apiRequest<T>(path, {
      method: 'POST',
      body: { imageBase64: base64 },
      timeoutMs: 30_000,
    });
  }
  if (!input.file) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Rasm fayli topilmadi');
  }
  return apiUploadFile<T>(path, input.file);
}

export async function apiUploadFile<T>(
  path: string,
  file: UploadableImageFile,
  retryOnAuthError = true
): Promise<T> {
  const baseUrl = resolveApiBaseUrl();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  const token = await tokenStorage.getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.type,
  } as unknown as Blob);

  const res = await fetchWithTimeout(
    `${baseUrl}${path}`,
    {
      method: 'POST',
      headers,
      body: formData,
    },
    30_000
  );

  if (res.status === 401 && retryOnAuthError) {
    const newAccessToken = await performSingleFlightRefresh();
    if (newAccessToken) {
      return apiUploadFile<T>(path, file, false);
    }
  }

  return parseJsonResponse<T>(res);
}
