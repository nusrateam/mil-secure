import React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  Clock,
  FileText,
  ShieldX,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { CLASSIFICATION_META, formatDateTime, formatShortDate } from "@/lib/utils";
import { DecisionBadge } from "@/components/ui/Badges";
import { ErrorState, LoadingSkeleton } from "@/components/ui/Feedback";

export function DashboardPage() {
  const overviewQuery = useQuery({
    queryKey: ["analytics-overview"],
    queryFn: api.analytics.overview,
  });

  const trendsQuery = useQuery({
    queryKey: ["analytics-trends", 7],
    queryFn: () => api.analytics.trends(7),
  });

  if (overviewQuery.isLoading || trendsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 bg-slate-200 rounded-lg animate-pulse" />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <ErrorState
        message="Boshqaruv paneli ma’lumotlarini yuklashda xatolik yuz berdi."
        onRetry={() => overviewQuery.refetch()}
      />
    );
  }

  const data = overviewQuery.data;
  const trendData = (trendsQuery.data?.series ?? []).map((pt) => ({
    ...pt,
    label: formatShortDate(pt.date),
  }));

  const metricCards = [
    {
      label: "Jami foydalanuvchilar",
      value: data.total_users,
      icon: Users,
      iconBg: "bg-blue-50 text-blue-600",
    },
    {
      label: "Faol foydalanuvchilar",
      value: data.active_users,
      icon: UserCheck,
      iconBg: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "Jami hujjatlar",
      value: data.total_documents,
      icon: FileText,
      iconBg: "bg-sky-50 text-sky-600",
    },
    {
      label: "Kutilayotgan so‘rovlar",
      value: data.pending_requests,
      icon: Clock,
      iconBg: "bg-amber-50 text-amber-600",
    },
    {
      label: "Ruxsat berilgan amallar",
      value: data.allowed_actions,
      icon: CheckCircle2,
      iconBg: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Rad etilgan amallar",
      value: data.denied_actions,
      icon: ShieldX,
      iconBg: "bg-red-50 text-red-600",
    },
  ];

  const pieData = data.documents_by_classification.map((item) => ({
    ...item,
    fill: CLASSIFICATION_META[item.level]?.chartColor ?? "#64748b",
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Boshqaruv paneli</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tizimning real ma’lumotlar bazasiga asoslangan umumiy ko‘rsatkichlari
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/simulator"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition"
          >
            <Activity className="h-4 w-4" />
            MAC Simulator
          </Link>
        </div>
      </div>

      {/* 6 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className="text-2xl font-extrabold text-slate-900 mt-1">{card.value}</p>
              </div>
              <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Donut Chart */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-card p-5">
          <h2 className="text-base font-bold text-slate-900">Tasniflar bo‘yicha hujjatlar</h2>
          <p className="text-xs text-slate-500 mt-0.5">O‘quv tasniflash darajalari taqsimoti</p>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="h-52 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.level} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-extrabold text-slate-900">{data.total_documents}</span>
                <span className="text-[11px] text-slate-500">hujjat</span>
              </div>
            </div>

            <div className="space-y-2.5">
              {pieData.map((item) => (
                <div key={item.level} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.fill }}
                    />
                    <span className="font-medium text-slate-700">{item.name}</span>
                  </div>
                  <span className="font-bold text-slate-900">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 7-Day Area Chart */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">So‘nggi 7 kun</h2>
              <p className="text-xs text-slate-500 mt-0.5">Ruxsat (ALLOW) va rad etish (DENY) qarorlari dinamikasi</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Ruxsat
              </span>
              <span className="inline-flex items-center gap-1.5 text-red-700 font-semibold">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                Rad etildi
              </span>
            </div>
          </div>

          <div className="h-56 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="allowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="denyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="allow"
                  name="Ruxsat (ALLOW)"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#allowGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="deny"
                  name="Rad etildi (DENY)"
                  stroke="#ef4444"
                  strokeWidth={2}
                  fill="url(#denyGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">So‘nggi faoliyat</h2>
            <p className="text-xs text-slate-500">Oxirgi qayd etilgan xavfsizlik va MAC hodisalari</p>
          </div>
          <Link to="/analytics" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
            Batafsil tahlillar →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Vaqt</th>
                <th className="px-5 py-3">Foydalanuvchi</th>
                <th className="px-5 py-3">Amal</th>
                <th className="px-5 py-3">Resurs</th>
                <th className="px-5 py-3">Natija</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recent_events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {formatDateTime(ev.timestamp)}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-800">
                    {ev.actor_username || "tizim"}
                  </td>
                  <td className="px-5 py-3 text-xs font-semibold text-slate-800">{ev.action}</td>
                  <td className="px-5 py-3 text-xs text-slate-600">
                    {ev.resource_type}
                    {ev.resource_id ? ` #${ev.resource_id}` : ""}
                  </td>
                  <td className="px-5 py-3">
                    <DecisionBadge decision={ev.decision} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
