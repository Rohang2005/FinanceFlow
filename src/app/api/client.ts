type ApiError = {
  error?: { code?: string; message?: string };
};

export const API_BASE_URL =
  (import.meta as any).env?.VITE_API_BASE_URL ?? 'http://localhost:3001';

export function getAuthToken() {
  return localStorage.getItem('authToken');
}

export function clearAuthToken() {
  localStorage.removeItem('authToken');
  localStorage.removeItem('authRole');
}

export function setAuth(token: string, role: 'user' | 'admin') {
  localStorage.setItem('authToken', token);
  localStorage.setItem('authRole', role);
}

export function getAuthRole(): 'user' | 'admin' | null {
  const v = localStorage.getItem('authRole');
  return v === 'admin' ? 'admin' : v === 'user' ? 'user' : null;
}

async function parseJsonSafe(res: Response) {
  return res.json().catch(() => null);
}

function parseFilename(disposition: string | null) {
  if (!disposition) return null;
  const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8?.[1]) return decodeURIComponent(utf8[1]);
  const basic = disposition.match(/filename="([^"]+)"/i);
  return basic?.[1] ?? null;
}

export async function api<T>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.json !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });

  if (res.status === 204) return undefined as T;

  if (!res.ok) {
    const body = (await parseJsonSafe(res)) as ApiError | null;
    const message =
      body?.error?.message ??
      `Request failed: ${res.status} ${res.statusText}`;
    const err = new Error(message) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = body?.error?.code;
    throw err;
  }

  return (await res.json()) as T;
}

export async function downloadFile(path: string, fallbackFileName: string) {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    const body = (await parseJsonSafe(res)) as ApiError | null;
    const message =
      body?.error?.message ??
      `Request failed: ${res.status} ${res.statusText}`;
    const err = new Error(message) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = body?.error?.code;
    throw err;
  }

  const blob = await res.blob();
  const fileName = parseFilename(res.headers.get('Content-Disposition')) ?? fallbackFileName;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export type ReceiptScanPreview = {
  type: 'income' | 'expense';
  category: string;
  amount: number;
  date: string;
  description: string;
  extracted: {
    merchant: string | null;
    dateIso: string | null;
    totalAmount: number | null;
    currency: string | null;
    category: string | null;
    lineItems: Array<{ description: string; amount: number }>;
  };
};

export type ReceiptScanDryRunResponse = {
  ok: true;
  dryRun: true;
  preview: ReceiptScanPreview;
};

export type ReceiptScanSaveResponse = {
  ok: true;
  id: string;
  preview: ReceiptScanPreview;
};

/** Multipart upload to `/receipts/scan`. Do not set Content-Type manually. */
export async function scanReceipt(
  file: File,
  options: { dryRun: boolean },
): Promise<ReceiptScanDryRunResponse | ReceiptScanSaveResponse> {
  const token = getAuthToken();
  const fd = new FormData();
  fd.append('file', file);
  const q = options.dryRun ? '?dryRun=1' : '';
  const res = await fetch(`${API_BASE_URL}/receipts/scan${q}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: fd,
  });

  const body = (await parseJsonSafe(res)) as ApiError | (ReceiptScanDryRunResponse | ReceiptScanSaveResponse) | null;

  if (!res.ok) {
    const message =
      (body as ApiError)?.error?.message ??
      `Request failed: ${res.status} ${res.statusText}`;
    const err = new Error(message) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = (body as ApiError)?.error?.code;
    throw err;
  }

  return body as ReceiptScanDryRunResponse | ReceiptScanSaveResponse;
}
