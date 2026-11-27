import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { UserRole } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const CLASSIFICATION_META: Record<
  number,
  { level: number; name: string; short: string; badgeClass: string; chartColor: string }
> = {
  1: {
    level: 1,
    name: "Ochiq",
    short: "1 — Ochiq",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    chartColor: "#10b981",
  },
  2: {
    level: 2,
    name: "Xizmat uchun",
    short: "2 — Xizmat uchun",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    chartColor: "#f59e0b",
  },
  3: {
    level: 3,
    name: "Maxfiy",
    short: "3 — Maxfiy",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    chartColor: "#f97316",
  },
  4: {
    level: 4,
    name: "O‘ta maxfiy",
    short: "4 — O‘ta maxfiy",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
    chartColor: "#ef4444",
  },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMINISTRATOR: "Super administrator",
  SECURITY_ADMINISTRATOR: "Xavfsizlik administratori",
  STAFF: "Xodim",
  AUDITOR: "Auditor",
};

export const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Faol",
  DRAFT: "Qoralama",
  ARCHIVED: "Arxiv",
};

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("uz-UZ", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}`;
}
