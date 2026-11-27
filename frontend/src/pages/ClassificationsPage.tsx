import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, FileText, Info, Layers, Users } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import type { ClassificationStat } from "@/types";
import { ClassificationBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingSkeleton } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";

export function ClassificationsPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [editTarget, setEditTarget] = useState<ClassificationStat | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const isSuperAdmin = currentUser?.role === "SUPER_ADMINISTRATOR";

  const query = useQuery({
    queryKey: ["classifications"],
    queryFn: api.classifications.list,
  });

  const updateMutation = useMutation({
    mutationFn: ({ level, payload }: { level: number; payload: { name: string; description: string } }) =>
      api.classifications.update(level, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["classifications"] });
      setEditTarget(null);
      toast({ title: "Tasniflash darajasi yangilandi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "Xatolik", description: err.message, variant: "error" });
    },
  });

  if (query.isLoading) return <LoadingSkeleton rows={4} />;
  if (query.isError || !query.data) {
    return (
      <ErrorState
        message="Tasniflash darajalarini yuklashda xatolik."
        onRetry={() => query.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tasniflash darajalari</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Bell-LaPadula modeli uchun 4 ta illyustrativ o‘quv tasniflash darajasi
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
        <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          <strong>O‘quv eslatmasi:</strong> Ushbu tasniflash darajalari faqat ta’limiy simulyatsiya belgilari bo‘lib,
          rasmiy davlat yoki harbiy tasnif standartlarini ifodalamaydi.
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {query.data.map((item) => (
          <div
            key={item.level}
            className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-navy-900 text-white flex items-center justify-center font-extrabold text-base">
                    {item.level}
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{item.name}</h2>
                    <div className="mt-0.5">
                      <ClassificationBadge level={item.level} />
                    </div>
                  </div>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditTarget(item);
                      setName(item.name);
                      setDescription(item.description);
                    }}
                    className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    title="Tavsifni tahrirlash"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">{item.description}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-4 border-t border-slate-100 text-xs">
              <div className="flex items-center gap-2 bg-slate-50 rounded-xl p-3">
                <FileText className="h-4 w-4 text-blue-600" />
                <div>
                  <div className="text-slate-500">Hujjatlar soni</div>
                  <div className="text-sm font-bold text-slate-900">{item.document_count}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 bg-slate-50 rounded-xl p-3">
                <Users className="h-4 w-4 text-emerald-600" />
                <div>
                  <div className="text-slate-500">Mos / yuqori ruxsatli</div>
                  <div className="text-sm font-bold text-slate-900">{item.eligible_user_count} foydalanuvchi</div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Tasniflash darajasi #${editTarget?.level ?? ""}`}
        subtitle="O‘zgartirish audit jurnalida qayd etiladi"
      >
        {editTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate({
                level: editTarget.level,
                payload: { name, description },
              });
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomi</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tavsifi</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-xl"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl"
              >
                <Layers className="h-4 w-4" />
                Saqlash
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
