import React from "react";
import { CLASSIFICATION_META, cn, ROLE_LABELS } from "@/lib/utils";
import type { UserRole } from "@/types";

export function ClassificationBadge({ level }: { level: number }) {
  const meta = CLASSIFICATION_META[level] ?? CLASSIFICATION_META[1];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        meta.badgeClass
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {meta.short}
    </span>
  );
}

export function DecisionBadge({ decision }: { decision: string }) {
  if (decision === "ALLOW" || decision === "TASDIQLANGAN") {
    return (
      <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-bold text-emerald-700">
        {decision}
      </span>
    );
  }
  if (decision === "DENY" || decision === "RAD ETILGAN") {
    return (
      <span className="inline-flex items-center rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-xs font-bold text-red-700">
        {decision}
      </span>
    );
  }
  if (decision === "KUTILMOQDA") {
    return (
      <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-bold text-amber-700">
        {decision}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
      {decision}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole | string }) {
  const label = ROLE_LABELS[role as UserRole] ?? role;
  const styles: Record<string, string> = {
    SUPER_ADMINISTRATOR: "bg-indigo-50 text-indigo-700 border-indigo-200",
    SECURITY_ADMINISTRATOR: "bg-blue-50 text-blue-700 border-blue-200",
    AUDITOR: "bg-amber-50 text-amber-800 border-amber-200",
    STAFF: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
        styles[role] ?? "bg-slate-100 text-slate-700 border-slate-200"
      )}
    >
      {label}
    </span>
  );
}
