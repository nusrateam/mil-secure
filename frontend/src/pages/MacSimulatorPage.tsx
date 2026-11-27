import React, { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BookOpen, CheckCircle2, Cpu, ShieldAlert, ShieldX } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/contexts/ToastContext";
import { CLASSIFICATION_META, cn, formatDateTime } from "@/lib/utils";
import type { MACEvaluateResponse } from "@/types";
import { ClassificationBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingSkeleton } from "@/components/ui/Feedback";

export function MacSimulatorPage() {
  const { toast } = useToast();
  const [selectedUserId, setSelectedUserId] = useState<number>(0);
  const [selectedDocId, setSelectedDocId] = useState<number>(0);
  const [action, setAction] = useState<"READ" | "WRITE">("READ");
  const [result, setResult] = useState<MACEvaluateResponse | null>(null);

  const optionsQuery = useQuery({
    queryKey: ["mac-options"],
    queryFn: api.mac.options,
  });

  useEffect(() => {
    if (optionsQuery.data) {
      if (!selectedUserId && optionsQuery.data.users.length > 0) {
        setSelectedUserId(optionsQuery.data.users[0].id);
      }
      if (!selectedDocId && optionsQuery.data.documents.length > 0) {
        setSelectedDocId(optionsQuery.data.documents[0].id);
      }
    }
  }, [optionsQuery.data, selectedUserId, selectedDocId]);

  const evaluateMutation = useMutation({
    mutationFn: api.mac.evaluate,
    onSuccess: (res) => {
      setResult(res);
    },
    onError: (err: ApiError) => {
      toast({ title: "Tekshirish xatosi", description: err.message, variant: "error" });
    },
  });

  if (optionsQuery.isLoading) return <LoadingSkeleton rows={6} />;
  if (optionsQuery.isError || !optionsQuery.data) {
    return (
      <ErrorState
        message="Simulyator parametrlarini yuklab bo‘lmadi."
        onRetry={() => optionsQuery.refetch()}
      />
    );
  }

  const { users, documents } = optionsQuery.data;

  const handleEvaluate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !selectedDocId) return;
    evaluateMutation.mutate({
      user_id: selectedUserId,
      document_id: selectedDocId,
      action,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">MAC Policy Simulator</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Bell-LaPadula modeli asosida real backend MAC dvigatelini interaktiv sinovdan o‘tkazing
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Parametrlar */}
        <form
          onSubmit={handleEvaluate}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-card p-6 space-y-5"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <Cpu className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Parametrlar</h2>
          </div>

          <div>
            <label htmlFor="sim-user" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Foydalanuvchi (Subyekt)
            </label>
            <select
              id="sim-user"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} (@{u.username}) — {u.clearance_level}-daraja (
                  {CLASSIFICATION_META[u.clearance_level]?.name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sim-doc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Hujjat (Obyekt)
            </label>
            <select
              id="sim-doc"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.classification_level} — {CLASSIFICATION_META[d.classification_level]?.name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">Amal turi</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAction("READ")}
                className={cn(
                  "py-2.5 px-3 rounded-xl text-sm font-semibold border transition",
                  action === "READ"
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                )}
              >
                O‘qish (READ)
              </button>
              <button
                type="button"
                onClick={() => setAction("WRITE")}
                className={cn(
                  "py-2.5 px-3 rounded-xl text-sm font-semibold border transition",
                  action === "WRITE"
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                )}
              >
                Yozish (WRITE)
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={evaluateMutation.isPending}
            className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition disabled:opacity-60"
          >
            {evaluateMutation.isPending ? "Tekshirilmoqda..." : "Tekshirish"}
          </button>
        </form>

        {/* Right: Natija */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-card p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">Natija</h2>
            {result && (
              <span className="text-xs font-mono text-slate-500">
                Siyosat: {result.policy_version}
              </span>
            )}
          </div>

          {!result ? (
            <div className="py-14 text-center space-y-2">
              <ShieldAlert className="h-10 w-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Tekshirish natijasini ko‘rish uchun “Tekshirish” tugmasini bosing
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Qaror brauzerda emas, to‘g‘ridan-to‘g‘ri backend <code className="font-mono">/api/v1/mac/evaluate</code>{" "}
                xizmati tomonidan hisoblanadi va audit jurnaliga yoziladi.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div
                className={cn(
                  "rounded-2xl border p-5 flex items-center gap-4",
                  result.allowed
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-red-50 border-red-200"
                )}
              >
                {result.allowed ? (
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 shrink-0" />
                ) : (
                  <ShieldX className="h-10 w-10 text-red-600 shrink-0" />
                )}
                <div>
                  <div
                    className={cn(
                      "text-xl font-extrabold tracking-wide",
                      result.allowed ? "text-emerald-800" : "text-red-800"
                    )}
                  >
                    {result.allowed ? "RUXSAT BERILDI (ALLOW)" : "RAD ETILDI (DENY)"}
                  </div>
                  <div className="text-xs font-semibold text-slate-700 mt-0.5">
                    Tekshirilgan qoida: <span className="underline">{result.rule_evaluated}</span> • Amal:{" "}
                    {result.action}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-slate-50 rounded-xl p-4 border border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">Subyekt (Foydalanuvchi)</div>
                  <div className="font-semibold text-slate-900">{result.subject_full_name}</div>
                  <div className="mt-1">
                    <ClassificationBadge level={result.subject_clearance} />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Obyekt (Hujjat)</div>
                  <div className="font-semibold text-slate-900">{result.object_title}</div>
                  <div className="mt-1">
                    <ClassificationBadge level={result.object_classification} />
                  </div>
                </div>
              </div>

              <div
                className={cn(
                  "rounded-xl p-4 text-sm border",
                  result.allowed
                    ? "bg-emerald-50/50 border-emerald-200 text-emerald-900"
                    : "bg-red-50/50 border-red-200 text-red-900"
                )}
              >
                <div className="text-xs font-bold uppercase mb-1">Izoh</div>
                <p>{result.reason}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-1">
                <span>Audit ID: #{result.audit_id ?? "—"}</span>
                <span>Vaqt: {formatDateTime(result.timestamp)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Educational Explanation Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900">
          <BookOpen className="h-5 w-5 text-blue-600" />
          <span>O‘quv qo‘llanma: MAC va Bell-LaPadula modeli</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs leading-relaxed">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <h3 className="font-bold text-slate-900 mb-1.5">Mandatory Access Control (MAC)</h3>
            <p className="text-slate-600">
              Kirish qarorlari foydalanuvchi xohishiga emas, balki markaziy xavfsizlik siyosati hamda subyekt va obyektning
              tasniflash darajalariga qat’iy asoslanadi.
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-4">
            <h3 className="font-bold text-emerald-900 mb-1.5">No Read Up (Simple Security)</h3>
            <p className="text-emerald-800">
              Foydalanuvchi o‘z ruxsat darajasidan yuqori tasniflangan hujjatni o‘qiy olmaydi:
              <code className="block font-mono mt-1 font-semibold">clearance &gt;= classification</code>
            </p>
          </div>
          <div className="rounded-xl bg-amber-50/60 border border-amber-200 p-4">
            <h3 className="font-bold text-amber-900 mb-1.5">No Write Down (*-xossa)</h3>
            <p className="text-amber-800">
              Yuqori darajadagi subyekt maxfiy ma’lumot sizib chiqishini oldini olish uchun quyi darajadagi hujjatga yoza olmaydi:
              <code className="block font-mono mt-1 font-semibold">clearance &lt;= classification</code>
            </p>
          </div>
          <div className="rounded-xl bg-blue-50/60 border border-blue-200 p-4">
            <h3 className="font-bold text-blue-900 mb-1.5">MAC va RBAC farqi</h3>
            <p className="text-blue-800">
              RBAC (rollar) foydalanuvchi qaysi modul/funksiyani bajara olishini boshqaradi; MAC esa maxfiylik darajalarini himoya qiladi — hatto Administrator ham MAC qoidalarini chetlab o‘ta olmaydi.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
