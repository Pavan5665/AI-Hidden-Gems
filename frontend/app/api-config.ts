export const API_URL = (process.env.NEXT_PUBLIC_API_URL?.trim() || "http://127.0.0.1:8000").replace(/\/+$/, "");
export const ACCESS_TOKEN_KEY = "access_token";

export function apiErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail.map((item: { msg?: unknown }) => typeof item?.msg === "string" ? item.msg : "").filter(Boolean);
    if (messages.length) return [...new Set(messages)].join(". ");
  }
  return fallback;
}

export async function authenticatedFetch(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) {
    window.location.replace("/auth");
    throw new Error("Sign in to continue.");
  }
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(path, { ...options, headers });
  if (response.status === 401) {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.location.replace("/auth");
    throw new Error("Your session expired. Please sign in again.");
  }
  return response;
}
