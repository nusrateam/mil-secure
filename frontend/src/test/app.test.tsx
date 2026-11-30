import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { AppRoutes } from "@/App";
import { api } from "@/lib/api";

const mockAdmin = {
  id: 1,
  full_name: "Dilshodbek Karimov",
  username: "admin",
  department: "Bosh boshqaruv markazi",
  role: "SUPER_ADMINISTRATOR" as const,
  clearance_level: 4,
  is_active: true,
  created_at: "2026-11-01T08:00:00Z",
  updated_at: "2026-11-01T08:00:00Z",
};

function renderAt(route: string) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[route]}>
            <AppRoutes />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe("MIL-SECURE Frontend Core Flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders login page and signs in user", async () => {
    vi.spyOn(api.auth, "me").mockRejectedValue(new Error("401"));
    const loginSpy = vi.spyOn(api.auth, "login").mockResolvedValue({
      user: mockAdmin,
      csrf_token: "csrf-1",
      access_token: "tok-1",
      expires_at: "2026-12-01T00:00:00Z",
      message: "OK",
    });
    vi.spyOn(api.analytics, "overview").mockResolvedValue({
      total_users: 13,
      active_users: 12,
      total_documents: 22,
      pending_requests: 3,
      allowed_actions: 14,
      denied_actions: 6,
      documents_by_classification: [
        { level: 1, name: "Ochiq", code: "OCHIQ", color: "emerald", count: 5 },
      ],
      recent_events: [],
      activity_by_user: [],
    });
    vi.spyOn(api.analytics, "trends").mockResolvedValue({
      days: 7,
      series: [{ date: "2026-11-27", allow: 3, deny: 1 }],
    });

    renderAt("/login");
    expect(await screen.findByText("Tizimga kirish")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Foydalanuvchi nomi"), {
      target: { value: "admin" },
    });
    fireEvent.change(screen.getByLabelText("Parol"), {
      target: { value: "MilSec!Admin2026#" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Kirish" }));

    await waitFor(() => expect(loginSpy).toHaveBeenCalledWith("admin", "MilSec!Admin2026#"));
    expect(await screen.findByText("Boshqaruv paneli")).toBeInTheDocument();
  });

  it("navigates dashboard and shows document listing", async () => {
    vi.spyOn(api.auth, "me").mockResolvedValue(mockAdmin);
    vi.spyOn(api.analytics, "overview").mockResolvedValue({
      total_users: 13,
      active_users: 12,
      total_documents: 22,
      pending_requests: 3,
      allowed_actions: 14,
      denied_actions: 6,
      documents_by_classification: [],
      recent_events: [],
      activity_by_user: [],
    });
    vi.spyOn(api.documents, "list").mockResolvedValue({
      items: [
        {
          id: 10,
          title: "Davlat axborot tizimi xavfsizlik strategiyasi",
          description: "O‘quv hujjati",
          classification_level: 3,
          classification_name: "MAXFIY",
          owner_id: 1,
          owner_name: "Dilshodbek Karimov",
          status: "ACTIVE",
          created_at: "2026-11-20T08:00:00Z",
          updated_at: "2026-11-20T08:00:00Z",
        },
      ],
      total: 1,
      page: 1,
      page_size: 10,
    });

    renderAt("/documents");
    expect(
      await screen.findByText("Davlat axborot tizimi xavfsizlik strategiyasi")
    ).toBeInTheDocument();
  });

  it("evaluates MAC decision via backend simulator endpoint", async () => {
    vi.spyOn(api.auth, "me").mockResolvedValue(mockAdmin);
    vi.spyOn(api.analytics, "overview").mockResolvedValue({
      total_users: 13,
      active_users: 12,
      total_documents: 22,
      pending_requests: 3,
      allowed_actions: 14,
      denied_actions: 6,
      documents_by_classification: [],
      recent_events: [],
      activity_by_user: [],
    });
    vi.spyOn(api.mac, "options").mockResolvedValue({
      users: [
        { id: 3, full_name: "Sardorbek Rustamov", username: "operator", clearance_level: 1, is_active: true },
      ],
      documents: [{ id: 12, title: "Maxfiy hisobot", classification_level: 3 }],
    });
    const evalSpy = vi.spyOn(api.mac, "evaluate").mockResolvedValue({
      decision: "DENY",
      allowed: false,
      action: "READ",
      rule_evaluated: "No Read Up",
      reason: "Rad etildi: No Read Up qoidasi buzildi.",
      subject_id: 3,
      subject_username: "operator",
      subject_full_name: "Sardorbek Rustamov",
      subject_clearance: 1,
      object_id: 12,
      object_title: "Maxfiy hisobot",
      object_classification: 3,
      policy_version: "BLP-1.0",
      timestamp: "2026-11-27T08:00:00Z",
      audit_id: 99,
    });

    renderAt("/simulator");
    const btn = await screen.findByRole("button", { name: "Tekshirish" });
    fireEvent.click(btn);

    await waitFor(() => expect(evalSpy).toHaveBeenCalled());
    expect(await screen.findByText("RAD ETILDI (DENY)")).toBeInTheDocument();
    expect(screen.getByText("Rad etildi: No Read Up qoidasi buzildi.")).toBeInTheDocument();
  });

  it("views audit logs table", async () => {
    vi.spyOn(api.auth, "me").mockResolvedValue(mockAdmin);
    vi.spyOn(api.analytics, "overview").mockResolvedValue({
      total_users: 13,
      active_users: 12,
      total_documents: 22,
      pending_requests: 3,
      allowed_actions: 14,
      denied_actions: 6,
      documents_by_classification: [],
      recent_events: [],
      activity_by_user: [],
    });
    vi.spyOn(api.auditLogs, "list").mockResolvedValue({
      items: [
        {
          id: 55,
          timestamp: "2026-11-27T08:00:00Z",
          actor_id: 3,
          actor_username: "operator",
          action: "ACCESS_DENIED",
          resource_type: "document",
          resource_id: "12",
          decision: "DENY",
          reason: "No Read Up qoidasi buzildi",
          policy_version: "BLP-1.0",
          request_id: "req-55",
          ip_address: "127.0.0.1",
        },
      ],
      total: 1,
      page: 1,
      page_size: 15,
    });

    renderAt("/audit-logs");
    expect(await screen.findByText("ACCESS_DENIED")).toBeInTheDocument();
    expect(screen.getByText("No Read Up qoidasi buzildi")).toBeInTheDocument();
  });

  it("enforces Bell-LaPadula read/write permissions in documents UI", async () => {
    vi.spyOn(api.auth, "me").mockResolvedValue(mockAdmin);
    vi.spyOn(api.analytics, "overview").mockResolvedValue({
      total_users: 13,
      active_users: 12,
      total_documents: 2,
      pending_requests: 0,
      allowed_actions: 5,
      denied_actions: 1,
      documents_by_classification: [],
      recent_events: [],
      activity_by_user: [],
    });
    vi.spyOn(api.documents, "list").mockResolvedValue({
      items: [
        {
          id: 24,
          title: "Level 2 Doc",
          description: "Lower doc",
          classification_level: 2,
          classification_name: "XIZMAT UCHUN",
          owner_id: 3,
          owner_name: "Staff",
          status: "ACTIVE",
          created_at: "2026-11-27T08:00:00Z",
          updated_at: "2026-11-27T08:00:00Z",
        },
        {
          id: 26,
          title: "Level 4 Doc",
          description: "Top secret doc",
          classification_level: 4,
          classification_name: "O‘TA MAXFIY",
          owner_id: 1,
          owner_name: "Admin",
          status: "ACTIVE",
          created_at: "2026-11-27T08:00:00Z",
          updated_at: "2026-11-27T08:00:00Z",
        },
      ],
      total: 2,
      page: 1,
      page_size: 10,
    });

    renderAt("/documents");
    expect(await screen.findByText("Level 2 Doc")).toBeInTheDocument();
    // Level 4 admin can read both (2x O‘qish: ALLOW), cannot write Level 2 (Yozish: DENY), can write Level 4 (Yozish: ALLOW)
    expect(screen.getAllByText("O‘qish: ALLOW")).toHaveLength(2);
    expect(screen.getByText("Yozish: DENY")).toBeInTheDocument();
    expect(screen.getByText("Yozish: ALLOW")).toBeInTheDocument();
    expect(screen.getByText("No Write Down")).toBeInTheDocument();
    expect(screen.getAllByTitle("Tahrirlash")).toHaveLength(1);
  });
});
