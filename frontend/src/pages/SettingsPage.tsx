import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Database, Lock, Save, Settings as SettingsIcon, Shield } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { cn, formatDateTime } from "@/lib/utils";
import { ErrorState, LoadingSkeleton } from "@/components/ui/Feedback";

type SettingsTab = "general" | "security" | "policy" | "system";

export function SettingsPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<SettingsTab>("general");
  const isSuperAdmin = currentUser?.role === "SUPER_ADMINISTRATOR";

  const query = useQuery({
    queryKey: ["system-settings"],
    queryFn: api.settings.get,
  });

  const [formState, setFormState] = useState({
    app_name: "MIL-SECURE",
    tagline: "",
    session_timeout_minutes: 30,
    audit_retention_days: 90,
    max_login_attempts: 5,
    login_window_minutes: 5,
    educational_banner: "",
  });

  useEffect(() => {
    if (query.data) {
      setFormState({
        app_name: query.data.app_name,
        tagline: query.data.tagline,
        session_timeout_minutes: query.data.session_timeout_minutes,
        audit_retention_days: query.data.audit_retention_days,
        max_login_attempts: query.data.max_login_attempts,
        login_window_minutes: query.data.login_window_minutes,
        educational_banner: query.data.educational_banner,
      });
    }
  }, [query.data]);

  const updateMutation = useMutation({
    mutationFn: api.settings.update,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-settings"] });
      toast({ title: "Tizim sozlamalari saqlandi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "Saqlab bo‘lmadi", description: err.message, variant: "error" });
    },
  });

  if (query.isLoading) return <LoadingSkeleton rows={5} />;
  if (query.isError || !query.data) {
    return (
      <ErrorState message="Sozlamalarni yuklashda xatolik." onRetry={() => query.refetch()} />
    );
  }

  const data = query.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tizim sozlamalari</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Ilova profili, sessiya va xavfsizlik parametrlari, siyosat versiyasi va tizim holati
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="flex flex-wrap gap-1 border-b border-slate-200 px-4 pt-3 bg-slate-50/70">
          {[
            { id: "general" as const, label: "Umumiy", icon: SettingsIcon },
            { id: "security" as const, label: "Xavfsizlik", icon: Lock },
            { id: "policy" as const, label: "MAC Siyosati", icon: Shield },
            { id: "system" as const, label: "Tizim ma’lumotlari", icon: Database },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition",
                  tab === item.id
                    ? "border-blue-600 text-blue-600 bg-white rounded-t-xl"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate(formState);
          }}
          className="p-6 space-y-5"
        >
          {tab === "general" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ilova nomi</label>
                <input
                  disabled={!isSuperAdmin}
                  value={formState.app_name}
                  onChange={(e) => setFormState({ ...formState, app_name: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Shior (Tagline)</label>
                <input
                  disabled={!isSuperAdmin}
                  value={formState.tagline}
                  onChange={(e) => setFormState({ ...formState, tagline: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-50"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  O‘quv ogohlantirish matni
                </label>
                <input
                  disabled={!isSuperAdmin}
                  value={formState.educational_banner}
                  onChange={(e) => setFormState({ ...formState, educational_banner: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-50"
                />
              </div>
            </div>
          )}

          {tab === "security" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sessiya vaqti (daqiqa)
                </label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  disabled={!isSuperAdmin}
                  value={formState.session_timeout_minutes}
                  onChange={(e) =>
                    setFormState({ ...formState, session_timeout_minutes: Number(e.target.value) })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Audit saqlash muddati (kun)
                </label>
                <input
                  type="number"
                  min={7}
                  max={3650}
                  disabled={!isSuperAdmin}
                  value={formState.audit_retention_days}
                  onChange={(e) =>
                    setFormState({ ...formState, audit_retention_days: Number(e.target.value) })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Maksimal noto‘g‘ri kirish urinishlari
                </label>
                <input
                  type="number"
                  min={3}
                  max={20}
                  disabled={!isSuperAdmin}
                  value={formState.max_login_attempts}
                  onChange={(e) =>
                    setFormState({ ...formState, max_login_attempts: Number(e.target.value) })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bloklash oynasi (daqiqa)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  disabled={!isSuperAdmin}
                  value={formState.login_window_minutes}
                  onChange={(e) =>
                    setFormState({ ...formState, login_window_minutes: Number(e.target.value) })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-50"
                />
              </div>
            </div>
          )}

          {tab === "policy" && (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">{data.active_policy_name}</span>
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
                    {data.active_policy_version}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{data.active_policy_description}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                  <div className="font-bold text-emerald-900">No Read Up — Faol</div>
                  <p className="text-emerald-800 mt-0.5">subject.clearance &gt;= object.classification</p>
                </div>
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                  <div className="font-bold text-emerald-900">No Write Down — Faol</div>
                  <p className="text-emerald-800 mt-0.5">subject.clearance &lt;= object.classification</p>
                </div>
              </div>
            </div>
          )}

          {tab === "system" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Tizim holati</div>
                <div className="mt-1 inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Ishlayapti
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Ma’lumotlar bazasi</div>
                <div className="mt-1 font-semibold text-slate-900">{data.database_engine}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Ishlash muhiti</div>
                <div className="mt-1 font-mono text-slate-900">{data.environment}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Oxirgi yangilanish</div>
                <div className="mt-1 text-slate-900">{formatDateTime(data.updated_at)}</div>
              </div>
            </div>
          )}

          {(tab === "general" || tab === "security") && (
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              {!isSuperAdmin ? (
                <p className="text-xs text-slate-500">
                  Faqat Super administrator tizim sozlamalarini o‘zgartira oladi.
                </p>
              ) : (
                <span className="text-xs text-slate-500">
                  Barcha o‘zgarishlar audit jurnalida qayd etiladi.
                </span>
              )}
              {isSuperAdmin && (
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  <Save className="h-4 w-4" />
                  {updateMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
