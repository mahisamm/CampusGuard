/**
 * The HTTP client.
 *
 * Three things it does that the previous generated client did not:
 *
 *  1. **Carries the CSRF token.** The session now lives in an HttpOnly cookie
 *     rather than in localStorage, which puts it out of reach of injected script
 *     but means state-changing requests need a token the server can check.
 *  2. **Surfaces the server's message.** Every error response has a stable shape,
 *     so the UI shows "That code is not right. 4 attempts left." instead of the
 *     generic failure text the old client produced by reading a field that the
 *     API never returned.
 *  3. **Never inlines binaries.** Images upload as multipart and download by URL.
 */

import type { ApiErrorBody } from "./types-internal";

const BASE = import.meta.env.VITE_API_URL ?? "";

/** Thrown for any non-2xx response. */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  /** Per-field validation messages, keyed by field name. */
  readonly fields?: Record<string, string>;
  readonly traceId?: string;

  constructor(status: number, body: ApiErrorBody | null, fallback: string) {
    super(body?.error?.trim() || fallback);
    this.name = "ApiError";
    this.status = status;
    this.code = body?.code;
    this.fields = body?.fields;
    this.traceId = body?.traceId;
  }

  get isUnauthenticated() {
    return this.status === 401;
  }
}

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp("(^|;\\s*)" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[2]) : null;
}

/**
 * Ensures an XSRF-TOKEN cookie exists.
 *
 * When this app is served by the backend the cookie arrives with the page. In
 * local development the page comes from the Vite dev server instead, so the
 * first mutating request would otherwise be rejected. One cheap call fixes it.
 */
let csrfPrimed: Promise<void> | null = null;
function primeCsrf(): Promise<void> {
  if (readCookie("XSRF-TOKEN")) return Promise.resolve();
  if (!csrfPrimed) {
    csrfPrimed = fetch(`${BASE}/api/csrf`, { credentials: "include" })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        csrfPrimed = null;
      });
  }
  return csrfPrimed;
}

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  /** Set for multipart; the browser must choose the boundary itself. */
  rawBody?: BodyInit;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const mutating = method !== "GET" && method !== "HEAD";

  if (mutating) await primeCsrf();

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");

  if (mutating) {
    const token = readCookie("XSRF-TOKEN");
    if (token) headers.set("X-XSRF-TOKEN", token);
  }

  let body: BodyInit | undefined;
  if (options.rawBody !== undefined) {
    body = options.rawBody;
  } else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...options,
      method,
      headers,
      body,
      credentials: "include",
    });
  } catch {
    // A rejected fetch is a network-level failure, not an API response.
    throw new ApiError(0, null, "Cannot reach the server. Check your connection and try again.");
  }

  if (response.status === 204) return undefined as T;

  const isJson = (response.headers.get("content-type") ?? "").includes("json");

  if (!response.ok) {
    const payload = isJson ? await response.json().catch(() => null) : null;
    throw new ApiError(response.status, payload, `Request failed (${response.status}).`);
  }

  return isJson ? ((await response.json()) as T) : (undefined as T);
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),

  /** Multipart upload — Content-Type is left unset so the browser sets the boundary. */
  upload: <T>(path: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<T>(path, { method: "POST", rawBody: form });
  },
};

/** Builds a query string, omitting empty values so the server sees clean defaults. */
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const out = search.toString();
  return out ? `?${out}` : "";
}
