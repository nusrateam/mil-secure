import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, Search, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { AuditLogItem } from "@/types";
import { DecisionBadge } from "@/components/ui/Badges";
import { EmptyState, ErrorState, LoadingSkeleton, Pagination } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";

export function AuditLogsPage() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [actor, setActor] = useState("");
  const [decision, setDecision] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const logsQuery = useQuery({
    queryKey: ["audit-logs", { dateFrom, dateTo, actor, decision, search, page }],
    queryFn: () =>
      api.auditLogs.list({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        actor: actor || undefined,
        decision: decision || undefined,
        search: search || undefined,
        page,
        page_size: 15,
      }),
  });

  const exportUrl = api.auditLogs.exportUrl({
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    actor: actor || undefined,
    decision: decision || undefined,
    search: search || undefined,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Audit jurnali</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            O‘zgartirib bo‘lmaydigan (append-only) xavfsizlik hodisalari va MAC qarorlari jurnali
          </p>
        </div>
        <a
          href={exportUrl}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm"
        >
          <Download className="h-4 w-4" />
          Eksport (CSV)
        </a>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Qidirish..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl"
          />
        </div>
        <input
          type="text"
          value={actor}
          onChange={(e) => {
            setActor(e.target.value);
            setPage(1);
          }}
          placeholder="Foydalanuvchi (login)..."
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl"
        />
        <select
          value={decision}
          onChange={(e) => {
            setDecision(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">Barcha natijalar</option>
          <option value="ALLOW">ALLOW</option>
          <option value="DENY">DENY</option>
          <option value="INFO">INFO</option>
        </select>
        <input
          type="date"
          aria-label="Boshlanish sanasi"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl"
        />
        <input
          type="date"
          aria-label="Tugash sanasi"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        {logsQuery.isLoading ? (
          <div className="p-5"><LoadingSkeleton rows={6} /></div>
        ) : logsQuery.isError ? (
          <div className="p-5">
            <ErrorState message="Audit jurnalini yuklashda xatolik." onRetry={() => logsQuery.refetch()} />
          </div>
        ) : !logsQuery.data?.items.length ? (
          <div className="p-5">
            <EmptyState title="Audit yozuvlari topilmadi" />
          </div>
        ) : (
          <div className="p-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Vaqt</th>
                    <th className="px-4 py-3">Foydalanuvchi</th>
                    <th className="px-4 py-3">Amal</th>
                    <th className="px-4 py-3">Resurs</th>
                    <th className="px-4 py-3">Natija</th>
                    <th className="px-4 py-3">Sabab</th>
                    <th className="px-4 py-3 text-right">Batafsil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logsQuery.data.items.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-800">
                        {log.actor_username || "tizim"}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-800">{log.action}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {log.resource_type}
                        {log.resource_id ? ` #${log.resource_id}` : ""}
                      </td>
                      <td className="px-4 py-3">
                        <DecisionBadge decision={log.decision} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                        {log.reason}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Yozuv tafsiloti"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={logsQuery.data.page}
              pageSize={logsQuery.data.page_size}
              total={logsQuery.data.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Audit Detail Modal */}
      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={`Audit yozuvi #${selectedLog?.id ?? ""}`}
        subtitle="Append-only xavfsizlik hodisasi"
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Ushbu audit yozuvi tizim tomonidan himoyalangan va tahrirlab bo‘lmaydi.</span>
            </div>
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <div className="text-slate-500">Vaqt</div>
                <div className="font-semibold text-slate-900">{formatDateTime(selectedLog.timestamp)}</div>
              </div>
              <div>
                <div className="text-slate-500">Foydalanuvchi</div>
                <div className="font-mono font-semibold text-slate-900">
                  {selectedLog.actor_username || "tizim"}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Amal</div>
                <div className="font-semibold text-slate-900">{selectedLog.action}</div>
              </div>
              <div>
                <div className="text-slate-500">Natija</div>
                <div className="mt-0.5"><DecisionBadge decision={selectedLog.decision} /></div>
              </div>
              <div>
                <div className="text-slate-500">Resurs</div>
                <div className="font-mono text-slate-800">
                  {selectedLog.resource_type} ({selectedLog.resource_id || "—"})
                </div>
              </div>
              <div>
                <div className="text-slate-500">Siyosat versiyasi</div>
                <div className="font-mono text-slate-800">{selectedLog.policy_version}</div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-500">Sabab</div>
                <div className="text-slate-900 mt-0.5">{selectedLog.reason}</div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-500">Request ID</div>
                <div className="font-mono text-slate-700 break-all">{selectedLog.request_id}</div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
