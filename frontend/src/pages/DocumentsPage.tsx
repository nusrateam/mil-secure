import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, Eye, Lock, Plus, Search, ShieldX, Trash2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { formatDateTime, STATUS_LABELS } from "@/lib/utils";
import type { DocumentDetail, DocumentListItem } from "@/types";
import { ClassificationBadge } from "@/components/ui/Badges";
import { EmptyState, ErrorState, LoadingSkeleton, Pagination } from "@/components/ui/Feedback";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";

export function DocumentsPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [classFilter, setClassFilter] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<DocumentListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(null);

  const [viewDocMeta, setViewDocMeta] = useState<DocumentListItem | null>(null);
  const [viewResult, setViewResult] = useState<
    | { status: "loading" }
    | { status: "allow"; detail: DocumentDetail }
    | { status: "deny"; reason: string; rule: string; policyVersion?: string; auditId?: number }
    | null
  >(null);

  const [formState, setFormState] = useState({
    title: "",
    description: "",
    classification_level: currentUser?.clearance_level ?? 1,
    content: "",
    status: "ACTIVE",
  });

  const canCreateOrEdit = currentUser?.role !== "AUDITOR";

  const docsQuery = useQuery({
    queryKey: ["documents", { search, classFilter, sortBy, sortDir, page }],
    queryFn: () =>
      api.documents.list({
        search: search || undefined,
        classification_level: classFilter || undefined,
        sort_by: sortBy,
        sort_dir: sortDir,
        page,
        page_size: 10,
      }),
  });

  const createMutation = useMutation({
    mutationFn: api.documents.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      setCreateOpen(false);
      toast({ title: "Hujjat yaratildi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "MAC siyosati rad etdi", description: err.message, variant: "error" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof api.documents.update>[1] }) =>
      api.documents.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      setEditTarget(null);
      toast({ title: "Hujjat yangilandi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "Tahrirlash rad etildi", description: err.message, variant: "error" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.documents.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      setDeleteTarget(null);
      toast({ title: "Hujjat o‘chirildi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "O‘chirish rad etildi", description: err.message, variant: "error" });
    },
  });

  const openDocument = async (doc: DocumentListItem) => {
    setViewDocMeta(doc);
    setViewResult({ status: "loading" });
    try {
      const detail = await api.documents.get(doc.id);
      setViewResult({ status: "allow", detail });
    } catch (err) {
      if (err instanceof ApiError) {
        const data = err.data || {};
        setViewResult({
          status: "deny",
          reason: err.message,
          rule: typeof data.rule_evaluated === "string" ? data.rule_evaluated : "No Read Up",
          policyVersion: typeof data.policy_version === "string" ? data.policy_version : "BLP-1.0",
          auditId: typeof data.audit_id === "number" ? data.audit_id : undefined,
        });
      } else {
        setViewResult({
          status: "deny",
          reason: "Hujjatga kirishda xatolik yuz berdi.",
          rule: "Default Deny",
        });
      }
    }
  };

  const openCreateModal = () => {
    createMutation.reset();
    setFormState({
      title: "",
      description: "",
      classification_level: currentUser?.clearance_level ?? 1,
      content: "",
      status: "ACTIVE",
    });
    setCreateOpen(true);
  };

  const openEditModal = (doc: DocumentListItem) => {
    updateMutation.reset();
    setFormState({
      title: doc.title,
      description: doc.description,
      classification_level: doc.classification_level,
      content: "",
      status: doc.status,
    });
    setEditTarget(doc);
  };

  const isWriteDownCreateBlocked = Boolean(
    currentUser && formState.classification_level < currentUser.clearance_level
  );
  const isWriteDownEditBlocked = Boolean(
    currentUser && editTarget && currentUser.clearance_level > editTarget.classification_level
  );

  const canReadDocMac = (doc: DocumentListItem) =>
    Boolean(currentUser && currentUser.clearance_level >= doc.classification_level);

  const canWriteDocMac = (doc: DocumentListItem) =>
    Boolean(currentUser && currentUser.clearance_level <= doc.classification_level);

  const canModifyDoc = (doc: DocumentListItem) => {
    if (!currentUser || currentUser.role === "AUDITOR") return false;
    if (currentUser.role === "STAFF" && doc.owner_id !== currentUser.id) return false;
    return canWriteDocMac(doc);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hujjatlar</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tasniflangan o‘quv hujjatlari — har bir ochish va yozish backend MAC dvigateli orqali tekshiriladi
          </p>
        </div>
        {canCreateOrEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition"
          >
            <Plus className="h-4 w-4" />
            Yangi hujjat
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Hujjat nomi..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>
        <select
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">Barcha tasnif darajalari</option>
          <option value="1">1 — Ochiq</option>
          <option value="2">2 — Xizmat uchun</option>
          <option value="3">3 — Maxfiy</option>
          <option value="4">4 — O‘ta maxfiy</option>
        </select>
        <select
          value={`${sortBy}:${sortDir}`}
          onChange={(e) => {
            const [b, d] = e.target.value.split(":");
            setSortBy(b);
            setSortDir(d);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="created_at:desc">Eng yangilari</option>
          <option value="classification_level:desc">Tasnif darajasi (yuqoridan)</option>
          <option value="classification_level:asc">Tasnif darajasi (quyidan)</option>
          <option value="title:asc">Nomi bo‘yicha (A–Z)</option>
        </select>
      </div>

      {/* Documents Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        {docsQuery.isLoading ? (
          <div className="p-5"><LoadingSkeleton rows={6} /></div>
        ) : docsQuery.isError ? (
          <div className="p-5">
            <ErrorState message="Hujjatlarni yuklashda xatolik." onRetry={() => docsQuery.refetch()} />
          </div>
        ) : !docsQuery.data?.items.length ? (
          <div className="p-5">
            <EmptyState title="Hujjatlar topilmadi" />
          </div>
        ) : (
          <div className="p-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Nomi</th>
                    <th className="px-4 py-3">Tasnif darajasi</th>
                    <th className="px-4 py-3">MAC huquqlari</th>
                    <th className="px-4 py-3">Muallif</th>
                    <th className="px-4 py-3">Holat</th>
                    <th className="px-4 py-3">Sana</th>
                    <th className="px-4 py-3 text-right">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docsQuery.data.items.map((doc) => {
                    const readAllow = canReadDocMac(doc);
                    const writeAllow = canModifyDoc(doc);
                    return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openDocument(doc)}
                          className="text-left font-semibold text-slate-900 hover:text-blue-600 transition"
                        >
                          {doc.title}
                        </button>
                        <div className="text-xs text-slate-500 line-clamp-1">{doc.description}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <ClassificationBadge level={doc.classification_level} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span
                            className={`px-2 py-0.5 rounded-md border ${
                              readAllow
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-red-50 text-red-700 border-red-200"
                            }`}
                          >
                            O‘qish: {readAllow ? "ALLOW" : "DENY"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border ${
                              writeAllow
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-red-50 text-red-700 border-red-200"
                            }`}
                          >
                            Yozish: {writeAllow ? "ALLOW" : "DENY"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{doc.owner_name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {STATUS_LABELS[doc.status] ?? doc.status}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(doc.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDocument(doc)}
                            className={`p-1.5 rounded-lg ${
                              readAllow
                                ? "text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                                : "text-red-500 hover:bg-red-50"
                            }`}
                            title={
                              readAllow
                                ? "Hujjatni ochish (O‘qish ruxsat etilgan)"
                                : "No Read Up — o‘qish rad etiladi (tekshirish)"
                            }
                          >
                            {readAllow ? <Eye className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                          </button>
                          {writeAllow ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(doc)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                title="Tahrirlash"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(doc)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                                title="O‘chirish"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          ) : (
                            !canWriteDocMac(doc) &&
                            currentUser?.role !== "AUDITOR" && (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 text-slate-500 text-[11px] font-medium"
                                title={`No Write Down: ${currentUser?.clearance_level}-daraja ${doc.classification_level}-darajaga yoza olmaydi`}
                              >
                                <Lock className="h-3 w-3" />
                                No Write Down
                              </span>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={docsQuery.data.page}
              pageSize={docsQuery.data.page_size}
              total={docsQuery.data.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Document Viewer Modal */}
      <Modal
        open={Boolean(viewDocMeta)}
        onClose={() => {
          setViewDocMeta(null);
          setViewResult(null);
        }}
        title={viewDocMeta?.title || "Hujjat"}
        subtitle={viewDocMeta ? `Muallif: ${viewDocMeta.owner_name}` : undefined}
        maxWidth="max-w-2xl"
      >
        {viewResult?.status === "loading" && <LoadingSkeleton rows={4} />}

        {viewResult?.status === "allow" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                MAC QARORI: ALLOW ({viewResult.detail.policy_version})
              </div>
              <ClassificationBadge level={viewResult.detail.classification_level} />
            </div>

            <div className="text-xs text-slate-500">{viewResult.detail.description}</div>

            <div className="rounded-xl bg-slate-900 text-slate-100 p-4 font-mono text-xs whitespace-pre-wrap leading-relaxed">
              {viewResult.detail.content}
            </div>
          </div>
        )}

        {viewResult?.status === "deny" && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
                <ShieldX className="h-6 w-6" />
              </div>
              <div>
                <div className="text-base font-extrabold text-red-800">KIRISH RAD ETILDI (DENY)</div>
                <div className="text-xs text-red-600">Qoida: {viewResult.rule}</div>
              </div>
            </div>
            <p className="text-sm text-red-900 bg-white/80 rounded-xl p-3 border border-red-100">
              {viewResult.reason}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-700 pt-1">
              <span>
                Siyosat: <strong>{viewResult.policyVersion}</strong>
                {viewResult.auditId ? ` • Audit ID: #${viewResult.auditId}` : ""}
              </span>
              <Link
                to="/access-requests"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700"
              >
                <Lock className="h-3.5 w-3.5" />
                Kirish so‘rovi yuborish
              </Link>
            </div>
          </div>
        )}
      </Modal>

      {/* Create Document Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          createMutation.reset();
          setCreateOpen(false);
        }}
        title="Yangi hujjat yaratish"
        subtitle="Bell-LaPadula No Write Down: ruxsat darajangizdan past tasnifga yozish taqiqlanadi"
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate(formState);
          }}
          className="space-y-4"
        >
          {isWriteDownCreateBlocked && currentUser && (
            <div className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-800">
              <ShieldX className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">No Write Down ogohlantirishi</div>
                <p className="mt-0.5">
                  Sizning ruxsat darajangiz ({currentUser.clearance_level}-daraja) tanlangan tasniflash darajasidan (
                  {formState.classification_level}-daraja) yuqori. Yuborilganda backend MAC dvigateli buni rad etadi.
                </p>
              </div>
            </div>
          )}
          {createMutation.isError && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-800">
              {createMutation.error.message}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Hujjat nomi</label>
            <input
              required
              minLength={3}
              value={formState.title}
              onChange={(e) => setFormState({ ...formState, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Qisqa tavsif</label>
            <input
              required
              minLength={3}
              value={formState.description}
              onChange={(e) => setFormState({ ...formState, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tasniflash darajasi</label>
              <select
                value={formState.classification_level}
                onChange={(e) =>
                  setFormState({ ...formState, classification_level: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                {[
                  { lvl: 1, label: "1 — Ochiq" },
                  { lvl: 2, label: "2 — Xizmat uchun" },
                  { lvl: 3, label: "3 — Maxfiy" },
                  { lvl: 4, label: "4 — O‘ta maxfiy" },
                ].map((opt) => {
                  const blocked = Boolean(currentUser && opt.lvl < currentUser.clearance_level);
                  return (
                    <option key={opt.lvl} value={opt.lvl} disabled={blocked}>
                      {opt.label}
                      {blocked ? " (No Write Down — taqiqlangan)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Holat</label>
              <select
                value={formState.status}
                onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                <option value="ACTIVE">Faol</option>
                <option value="DRAFT">Qoralama</option>
                <option value="ARCHIVED">Arxiv</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hujjat matni (sintetik o‘quv mazmuni)
            </label>
            <textarea
              required
              rows={5}
              value={formState.content}
              onChange={(e) => setFormState({ ...formState, content: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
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
              {createMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Document Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => {
          updateMutation.reset();
          setEditTarget(null);
        }}
        title="Hujjatni tahrirlash"
        subtitle="Tahrirlash No Write Down qoidasiga bo‘ysunadi"
        maxWidth="max-w-xl"
      >
        {editTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const payload: Parameters<typeof api.documents.update>[1] = {
                title: formState.title,
                description: formState.description,
                classification_level: formState.classification_level,
                status: formState.status,
              };
              if (formState.content.trim()) {
                payload.content = formState.content;
              }
              updateMutation.mutate({ id: editTarget.id, payload });
            }}
            className="space-y-4"
          >
            {isWriteDownEditBlocked && currentUser && (
              <div className="flex items-start gap-3 rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-900">
                <ShieldX className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold text-red-800">
                    TAHRIRLASH RAD ETILDI — No Write Down (★-xossa)
                  </div>
                  <p className="mt-1">
                    Sizning ruxsat darajangiz ({currentUser.clearance_level}-daraja) ushbu hujjat darajasidan (
                    {editTarget.classification_level}-daraja) yuqori. Bell–LaPadula qoidasiga ko‘ra yuqori darajadagi
                    foydalanuvchi quyi darajadagi hujjatga yoza olmaydi.
                  </p>
                </div>
              </div>
            )}
            {updateMutation.isError && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-800">
                {updateMutation.error.message}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hujjat nomi</label>
              <input
                required
                disabled={isWriteDownEditBlocked}
                value={formState.title}
                onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tavsif</label>
              <input
                required
                disabled={isWriteDownEditBlocked}
                value={formState.description}
                onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tasnif darajasi</label>
                <select
                  disabled={isWriteDownEditBlocked}
                  value={formState.classification_level}
                  onChange={(e) =>
                    setFormState({ ...formState, classification_level: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {[
                    { lvl: 1, label: "1 — Ochiq" },
                    { lvl: 2, label: "2 — Xizmat uchun" },
                    { lvl: 3, label: "3 — Maxfiy" },
                    { lvl: 4, label: "4 — O‘ta maxfiy" },
                  ].map((opt) => {
                    const blocked = Boolean(currentUser && opt.lvl < currentUser.clearance_level);
                    return (
                      <option key={opt.lvl} value={opt.lvl} disabled={blocked}>
                        {opt.label}
                        {blocked ? " (No Write Down — taqiqlangan)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Holat</label>
                <select
                  disabled={isWriteDownEditBlocked}
                  value={formState.status}
                  onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white disabled:bg-slate-100 disabled:text-slate-500"
                >
                  <option value="ACTIVE">Faol</option>
                  <option value="DRAFT">Qoralama</option>
                  <option value="ARCHIVED">Arxiv</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Yangi matn (ixtiyoriy — bo‘sh qoldirilsa eski matn saqlanadi)
              </label>
              <textarea
                rows={4}
                disabled={isWriteDownEditBlocked}
                value={formState.content}
                onChange={(e) => setFormState({ ...formState, content: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  updateMutation.reset();
                  setEditTarget(null);
                }}
                className="px-4 py-2 text-sm border border-slate-300 rounded-xl"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={isWriteDownEditBlocked || updateMutation.isPending}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {updateMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Hujjatni o‘chirish"
        message={`“${deleteTarget?.title}” hujjatini o‘chirmoqchimisiz? MAC No Write Down siyosati o‘chirishda ham tekshiriladi.`}
        confirmLabel="O‘chirish"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
