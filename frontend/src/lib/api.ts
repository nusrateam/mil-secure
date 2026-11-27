import type {
  AccessRequestItem,
  AccessTrendsResponse,
  AnalyticsOverview,
  AuditLogItem,
  AuthResponse,
  ClassificationStat,
  DocumentDetail,
  DocumentListItem,
  MACEvaluateResponse,
  MACSimulatorOptions,
  PaginatedResponse,
  SystemSettings,
  User,
} from "@/types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown> | null;

  constructor(message: string, status: number, data: Record<string, unknown> | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const method = (init.method || "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrf = inMemoryCsrfToken || getCookie("mil_secure_csrf");
    if (csrf) {
      headers.set("X-CSRF-Token", csrf);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    let parsed: Record<string, unknown> | null = null;
    let message = `So‘rov xatosi (${response.status})`;
    try {
      parsed = await response.json();
      if (typeof parsed?.detail === "string") {
        message = parsed.detail;
      } else if (
        parsed?.detail &&
        typeof parsed.detail === "object" &&
        "message" in parsed.detail &&
        typeof (parsed.detail as { message?: unknown }).message === "string"
      ) {
        message = (parsed.detail as { message: string }).message;
      } else if (typeof parsed?.reason === "string") {
        message = parsed.reason;
      }
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(message, response.status, parsed);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

function toQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      qs.set(k, String(v));
    }
  });
  const s = qs.toString();
  return s ? `?${s}` : "";
}

export const api = {
  auth: {
    login: async (username: string, password: string): Promise<AuthResponse> => {
      const res = await request<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      setCsrfToken(res.csrf_token);
      return res;
    },
    logout: async (): Promise<void> => {
      try {
        await request("/auth/logout", { method: "POST" });
      } finally {
        setCsrfToken(null);
      }
    },
    me: () => request<User>("/auth/me"),
  },

  users: {
    list: (params: {
      search?: string;
      role?: string;
      clearance_level?: number | string;
      is_active?: boolean | string;
      page?: number;
      page_size?: number;
    }) => request<PaginatedResponse<User>>(`/users${toQuery(params)}`),
    get: (id: number) => request<User>(`/users/${id}`),
    create: (payload: {
      full_name: string;
      username: string;
      department: string;
      password: string;
      role: string;
      clearance_level: number;
      is_active: boolean;
    }) => request<User>("/users", { method: "POST", body: JSON.stringify(payload) }),
    update: (
      id: number,
      payload: Partial<{
        full_name: string;
        department: string;
        password: string;
        role: string;
        clearance_level: number;
        is_active: boolean;
      }>
    ) => request<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    updateStatus: (id: number, is_active: boolean) =>
      request<User>(`/users/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      }),
  },

  documents: {
    list: (params: {
      search?: string;
      classification_level?: number | string;
      owner_id?: number | string;
      status?: string;
      sort_by?: string;
      sort_dir?: string;
      page?: number;
      page_size?: number;
    }) => request<PaginatedResponse<DocumentListItem>>(`/documents${toQuery(params)}`),
    get: (id: number) => request<DocumentDetail>(`/documents/${id}`),
    create: (payload: {
      title: string;
      description: string;
      classification_level: number;
      content: string;
      status?: string;
    }) => request<DocumentListItem>("/documents", { method: "POST", body: JSON.stringify(payload) }),
    update: (
      id: number,
      payload: Partial<{
        title: string;
        description: string;
        classification_level: number;
        content: string;
        status: string;
      }>
    ) => request<DocumentListItem>(`/documents/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
    remove: (id: number) => request<{ message: string }>(`/documents/${id}`, { method: "DELETE" }),
  },

  mac: {
    options: () => request<MACSimulatorOptions>("/mac/options"),
    evaluate: (payload: { user_id: number; document_id: number; action: "READ" | "WRITE" }) =>
      request<MACEvaluateResponse>("/mac/evaluate", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  },

  accessRequests: {
    list: (params: { status?: string; page?: number; page_size?: number }) =>
      request<PaginatedResponse<AccessRequestItem>>(`/access-requests${toQuery(params)}`),
    create: (payload: { document_id: number; requested_action: "READ" | "WRITE"; reason: string }) =>
      request<AccessRequestItem>("/access-requests", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    approve: (id: number, review_note?: string) =>
      request<AccessRequestItem>(`/access-requests/${id}/approve`, {
        method: "POST",
        body: JSON.stringify({ review_note }),
      }),
    reject: (id: number, review_note?: string) =>
      request<AccessRequestItem>(`/access-requests/${id}/reject`, {
        method: "POST",
        body: JSON.stringify({ review_note }),
      }),
  },

  auditLogs: {
    list: (params: {
      date_from?: string;
      date_to?: string;
      actor?: string;
      action?: string;
      decision?: string;
      search?: string;
      page?: number;
      page_size?: number;
    }) => request<PaginatedResponse<AuditLogItem>>(`/audit-logs${toQuery(params)}`),
    exportUrl: (params: {
      date_from?: string;
      date_to?: string;
      actor?: string;
      action?: string;
      decision?: string;
      search?: string;
    }) => `${API_BASE}/audit-logs/export${toQuery(params)}`,
  },

  analytics: {
    overview: () => request<AnalyticsOverview>("/analytics/overview"),
    trends: (days = 7) => request<AccessTrendsResponse>(`/analytics/access-trends?days=${days}`),
  },

  classifications: {
    list: () => request<ClassificationStat[]>("/classifications"),
    update: (level: number, payload: { name?: string; description?: string }) =>
      request<ClassificationStat>(`/classifications/${level}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
  },

  settings: {
    get: () => request<SystemSettings>("/settings"),
    update: (
      payload: Partial<{
        app_name: string;
        tagline: string;
        session_timeout_minutes: number;
        audit_retention_days: number;
        max_login_attempts: number;
        login_window_minutes: number;
        educational_banner: string;
      }>
    ) => request<SystemSettings>("/settings", { method: "PATCH", body: JSON.stringify(payload) }),
  },
};
