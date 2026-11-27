import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Info, Plus, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { formatDateTime } from "@/lib/utils";
import type { AccessRequestItem } from "@/types";
import { ClassificationBadge, DecisionBadge } from "@/components/ui/Badges";
import { EmptyState, ErrorState, LoadingSkeleton, Pagination } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";

export function AccessRequestsPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    item: AccessRequestItem;
    mode: "approve" | "reject";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const [docId, setDocId] = useState<number>(0);
  const [reqAction, setReqAction] = useState<"READ" | "WRITE">("READ");
  const [reason, setReason] = useState("");

  const canReview =
    currentUser?.role === "SUPER_ADMINISTRATOR" ||
    currentUser?.role === "SECURITY_ADMINISTRATOR";
  const canCreate = currentUser?.role !== "AUDITOR";

  const requestsQuery = useQuery({
    queryKey: ["access-requests", { statusFilter, page }],
    queryFn: () =>
      api.accessRequests.list({
        status: statusFilter || undefined,
        page,
        page_size: 10,
      }),
  });

  const docsQuery = useQuery({
    queryKey: ["mac-options-for-requests"],
    queryFn: api.mac.options,
    enabled: canCreate,
  });

  const createMutation = useMutation({
    mutationFn: api.accessRequests.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["access-requests"] });
      setCreateOpen(false);
      setReason("");
      toast({ title: "Kirish so‘rovi yuborildi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "Xatolik", description: err.message, variant: "error" });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, mode, note }: { id: number; mode: "approve" | "reject"; note: string }) =>
      mode === "approve"
        ? api.accessRequests.approve(id, note)
        : api.accessRequests.reject(id, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["access-requests"] });
      setReviewTarget(null);
      setReviewNote("");
      toast({ title: "So‘rov ko‘rib chiqildi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "Xatolik", description: err.message, variant: "error" });
    },
  });

  const openCreate = () => {
    const firstDoc = docsQuery.data?.documents?.[0]?.id ?? 0;
    setDocId(firstDoc);
    setReqAction("READ");
    setReason("");
    setCreateOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kirish so‘rovlari</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Hujjatlarga ma’muriy kirish so‘rovlari va ularni ko‘rib chiqish jarayoni
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Yangi so‘rov
          </button>
        )}
      </div>

      {/* MAC educational rule reminder */}
      <div className="flex items-start gap-3 rounded-2xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-900">
        <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
        <span>
          <strong>Muhim xavfsizlik qoidasi:</strong> Kirish so‘rovining tasdiqlanishi (TASDIQLANGAN) foydalanuvchining
          ruxsat darajasini (clearance) oshirmaydi va MAC (Bell-LaPadula) tekshiruvini bekor qilmaydi.
        </span>
      </div>

      {/* Status tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { val: "", label: "Barchasi" },
          { val: "KUTILMOQDA", label: "Kutilmoqda" },
          { val: "TASDIQLANGAN", label: "Tasdiqlangan" },
          { val: "RAD ETILGAN", label: "Rad etilgan" },
        ].map((tab) => (
          <button
            key={tab.val || "all"}
            type="button"
            onClick={() => {
              setStatusFilter(tab.val);
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
              statusFilter === tab.val
                ? "bg-navy-900 text-white border-navy-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        {requestsQuery.isLoading ? (
          <div className="p-5"><LoadingSkeleton rows={5} /></div>
        ) : requestsQuery.isError ? (
          <div className="p-5">
            <ErrorState message="So‘rovlarni yuklashda xatolik." onRetry={() => requestsQuery.refetch()} />
          </div>
        ) : !requestsQuery.data?.items.length ? (
          <div className="p-5">
            <EmptyState title="Kirish so‘rovlari mavjud emas" />
          </div>
        ) : (
          <div className="p-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">So‘rovchi</th>
                    <th className="px-4 py-3">Hujjat</th>
                    <th className="px-4 py-3">Amal / Sabab</th>
                    <th className="px-4 py-3">Holat</th>
                    <th className="px-4 py-3">Sana</th>
                    {canReview && <th className="px-4 py-3 text-right">Ko‘rib chiqish</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requestsQuery.data.items.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{req.requester_name}</div>
                        <div className="text-xs text-slate-500">
                          @{req.requester_username} • {req.requester_clearance}-daraja
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{req.document_title}</div>
                        <div className="mt-1">
                          <ClassificationBadge level={req.document_classification} />
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <span className="inline-block font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-1.5">
                          {req.requested_action}
                        </span>
                        <span className="text-xs text-slate-700">{req.reason}</span>
                        {req.review_note && (
                          <p className="text-[11px] text-slate-500 mt-1 italic">
                            Izoh ({req.reviewer_name}): {req.review_note}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <DecisionBadge decision={req.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(req.created_at)}
                      </td>
                      {canReview && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {req.status === "KUTILMOQDA" ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewTarget({ item: req, mode: "approve" });
                                  setReviewNote("");
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Tasdiqlash
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewTarget({ item: req, mode: "reject" });
                                  setReviewNote("");
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                              >
                                <X className="h-3.5 w-3.5" />
                                Rad etish
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Ko‘rib chiqilgan</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={requestsQuery.data.page}
              pageSize={requestsQuery.data.page_size}
              total={requestsQuery.data.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Create Request Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Yangi kirish so‘rovi yuborish"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate({
              document_id: docId,
              requested_action: reqAction,
              reason,
            });
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Hujjatni tanlang</label>
            <select
              required
              value={docId}
              onChange={(e) => setDocId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
            >
              {(docsQuery.data?.documents ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.classification_level}-daraja)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Amal turi</label>
            <select
              value={reqAction}
              onChange={(e) => setReqAction(e.target.value as "READ" | "WRITE")}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
            >
              <option value="READ">O‘qish (READ)</option>
              <option value="WRITE">Yozish (WRITE)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Asos (sabab)</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="So‘rov yuborish sababini yozing..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm border border-slate-300 rounded-xl"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl"
            >
              {createMutation.isPending ? "Yuborilmoqda..." : "Yuborish"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget?.mode === "approve" ? "So‘rovni tasdiqlash" : "So‘rovni rad etish"}
        subtitle={reviewTarget?.item.document_title}
      >
        {reviewTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reviewMutation.mutate({
                id: reviewTarget.item.id,
                mode: reviewTarget.mode,
                note: reviewNote,
              });
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ko‘rib chiqish izohi
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Ma’muriy izoh kiriting..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-xl"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={reviewMutation.isPending}
                className={`px-4 py-2 text-sm font-semibold text-white rounded-xl ${
                  reviewTarget.mode === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {reviewTarget.mode === "approve" ? "Tasdiqlash" : "Rad etish"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
