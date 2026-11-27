import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import { CLASSIFICATION_META, formatDateTime, formatShortDate } from "@/lib/utils";
import { DecisionBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingSkeleton } from "@/components/ui/Feedback";

export function AnalyticsPage() {
  const [days, setDays] = useState<7 | 30>(30);

  const overviewQuery = useQuery({
    queryKey: ["analytics-overview"],
    queryFn: api.analytics.overview,
  });

  const trendsQuery = useQuery({
    queryKey: ["analytics-trends", days],
    queryFn: () => api.analytics.trends(days),
  });

  if (overviewQuery.isLoading || trendsQuery.isLoading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <ErrorState
        message="Tahlil ma’lumotlarini yuklashda xatolik."
        onRetry={() => overviewQuery.refetch()}
      />
    );
  }

  const overview = overviewQuery.data;
  const trendData = (trendsQuery.data?.series ?? []).map((pt) => ({
    ...pt,
    label: formatShortDate(pt.date),
  }));

  const pieData = overview.documents_by_classification.map((item) => ({
    ...item,
    fill: CLASSIFICATION_META[item.level]?.chartColor ?? "#64748b",
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Xavfsizlik tahlillari</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            MAC qarorlari, hujjatlar tasnifi va foydalanuvchi faolligi statistikasi
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setDays(7)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              days === 7 ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Oxirgi 7 kun
          </button>
          <button
            type="button"
            onClick={() => setDays(30)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              days === 30 ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Oxirgi 30 kun
          </button>
        </div>
      </div>

      {/* Trend & Pie Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-card p-5">
          <h2 className="text-base font-bold text-slate-900">Ruxsat va rad etilganlar dinamikasi</h2>
          <p className="text-xs text-slate-500 mt-0.5">Kunlik ALLOW / DENY qarorlari soni</p>
          <div className="h-64 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="allow"
                  name="Ruxsat (ALLOW)"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="deny"
                  name="Rad etildi (DENY)"
                  stroke="#ef4444"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-card p-5">
          <h2 className="text-base font-bold text-slate-900">Tasniflar taqsimoti</h2>
          <p className="text-xs text-slate-500 mt-0.5">Har bir tasnif darajasidagi hujjatlar soni</p>
          <div className="h-64 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.level} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Activity by User */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5">
        <h2 className="text-base font-bold text-slate-900">Foydalanuvchilar faolligi</h2>
        <p className="text-xs text-slate-500 mt-0.5">Foydalanuvchilar bo‘yicha ruxsat va rad etish hodisalari</p>
        <div className="h-64 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={overview.activity_by_user} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="username" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="allow" name="ALLOW" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="deny" name="DENY" fill="#ef4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Security Events */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">So‘nggi xavfsizlik hodisalari</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {overview.recent_events.map((ev) => (
            <div key={ev.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-bold text-slate-900">{ev.actor_username || "tizim"}</span>
                <span className="mx-2 text-slate-300">•</span>
                <span className="font-semibold text-slate-700">{ev.action}</span>
                <p className="text-slate-500 mt-0.5">{ev.reason}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-slate-400">{formatDateTime(ev.timestamp)}</span>
                <DecisionBadge decision={ev.decision} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
