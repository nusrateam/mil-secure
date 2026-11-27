import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoginPage } from "@/pages/LoginPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { UsersPage } from "@/pages/UsersPage";
import { DocumentsPage } from "@/pages/DocumentsPage";
import { MacSimulatorPage } from "@/pages/MacSimulatorPage";
import { AccessRequestsPage } from "@/pages/AccessRequestsPage";
import { AuditLogsPage } from "@/pages/AuditLogsPage";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { ClassificationsPage } from "@/pages/ClassificationsPage";
import { SettingsPage } from "@/pages/SettingsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] text-sm text-slate-500">
        MIL-SECURE yuklanmoqda...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RoleRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: string[];
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route
          path="users"
          element={
            <RoleRoute allowedRoles={["SUPER_ADMINISTRATOR", "SECURITY_ADMINISTRATOR", "AUDITOR"]}>
              <UsersPage />
            </RoleRoute>
          }
        />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="simulator" element={<MacSimulatorPage />} />
        <Route path="access-requests" element={<AccessRequestsPage />} />
        <Route
          path="audit-logs"
          element={
            <RoleRoute allowedRoles={["SUPER_ADMINISTRATOR", "SECURITY_ADMINISTRATOR", "AUDITOR"]}>
              <AuditLogsPage />
            </RoleRoute>
          }
        />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="classifications" element={<ClassificationsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
