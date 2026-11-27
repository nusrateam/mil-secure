import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, Eye, Plus, Power, Search, UserPlus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { formatDateTime, ROLE_LABELS } from "@/lib/utils";
import type { User, UserRole } from "@/types";
import { ClassificationBadge, RoleBadge } from "@/components/ui/Badges";
import { EmptyState, ErrorState, LoadingSkeleton, Pagination } from "@/components/ui/Feedback";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [clearanceFilter, setClearanceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<User | null>(null);
  const [viewTarget, setViewTarget] = useState<User | null>(null);
  const [statusTarget, setStatusTarget] = useState<User | null>(null);

  const [formState, setFormState] = useState({
    full_name: "",
    username: "",
    department: "Axborot xavfsizligi bo‘limi",
    password: "",
    role: "STAFF" as UserRole,
    clearance_level: 1,
    is_active: true,
  });

  const canManage =
    currentUser?.role === "SUPER_ADMINISTRATOR" ||
    currentUser?.role === "SECURITY_ADMINISTRATOR";

  const usersQuery = useQuery({
    queryKey: ["users", { search, roleFilter, clearanceFilter, statusFilter, page }],
    queryFn: () =>
      api.users.list({
        search: search || undefined,
        role: roleFilter || undefined,
        clearance_level: clearanceFilter || undefined,
        is_active: statusFilter === "" ? undefined : statusFilter === "true",
        page,
        page_size: 10,
      }),
  });

  const createMutation = useMutation({
    mutationFn: api.users.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setCreateOpen(false);
      toast({ title: "Foydalanuvchi yaratildi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "Xatolik", description: err.message, variant: "error" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof api.users.update>[1] }) =>
      api.users.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setEditTarget(null);
      toast({ title: "Foydalanuvchi yangilandi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "Yangilab bo‘lmadi", description: err.message, variant: "error" });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      api.users.updateStatus(id, is_active),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setStatusTarget(null);
      toast({ title: "Foydalanuvchi holati yangilandi", variant: "success" });
    },
    onError: (err: ApiError) => {
      toast({ title: "Xatolik", description: err.message, variant: "error" });
    },
  });

  const openCreateModal = () => {
    setFormState({
      full_name: "",
      username: "",
      department: "Axborot xavfsizligi bo‘limi",
      password: "",
      role: "STAFF",
      clearance_level: 1,
      is_active: true,
    });
    setCreateOpen(true);
  };

  const openEditModal = (u: User) => {
    setFormState({
      full_name: u.full_name,
      username: u.username,
      department: u.department,
      password: "",
      role: u.role,
      clearance_level: u.clearance_level,
      is_active: u.is_active,
    });
    setEditTarget(u);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Foydalanuvchilar</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tizim subyektlari, rollari va MAC ruxsat darajalarini boshqarish
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition"
          >
            <Plus className="h-4 w-4" />
            Yangi foydalanuvchi
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Ism, login yoki bo‘lim..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">Barcha rollar</option>
          {Object.entries(ROLE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={clearanceFilter}
          onChange={(e) => {
            setClearanceFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">Barcha ruxsat darajalari</option>
          <option value="1">1 — Ochiq</option>
          <option value="2">2 — Xizmat uchun</option>
          <option value="3">3 — Maxfiy</option>
          <option value="4">4 — O‘ta maxfiy</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">Barcha holatlar</option>
          <option value="true">Faol</option>
          <option value="false">Nofaol</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        {usersQuery.isLoading ? (
          <div className="p-5"><LoadingSkeleton rows={6} /></div>
        ) : usersQuery.isError ? (
          <div className="p-5">
            <ErrorState
              message="Foydalanuvchilar ro‘yxatini yuklashda xatolik."
              onRetry={() => usersQuery.refetch()}
            />
          </div>
        ) : !usersQuery.data?.items.length ? (
          <div className="p-5">
            <EmptyState title="Foydalanuvchilar topilmadi" />
          </div>
        ) : (
          <div className="p-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Foydalanuvchi</th>
                    <th className="px-4 py-3">Bo‘lim</th>
                    <th className="px-4 py-3">Rol</th>
                    <th className="px-4 py-3">Ruxsat darajasi</th>
                    <th className="px-4 py-3">Holat</th>
                    <th className="px-4 py-3 text-right">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersQuery.data.items.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{u.full_name}</div>
                        <div className="text-xs font-mono text-slate-500">@{u.username}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{u.department}</td>
                      <td className="px-4 py-3">
                        <RoleBadge role={u.role} />
                      </td>
                      <td className="px-4 py-3">
                        <ClassificationBadge level={u.clearance_level} />
                      </td>
                      <td className="px-4 py-3">
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            Faol
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                            Nofaol
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewTarget(u)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            title="Batafsil"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                                title="Tahrirlash"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                disabled={u.id === currentUser?.id}
                                onClick={() => setStatusTarget(u)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-600 disabled:opacity-30"
                                title={u.is_active ? "Nofaol qilish" : "Faollashtirish"}
                              >
                                <Power className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={usersQuery.data.page}
              pageSize={usersQuery.data.page_size}
              total={usersQuery.data.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Yangi foydalanuvchi qo‘shish"
        subtitle="Argon2id xeshlash va MAC ruxsat darajasi bilan"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate(formState);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">To‘liq ism</label>
            <input
              required
              minLength={2}
              value={formState.full_name}
              onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Foydalanuvchi nomi</label>
              <input
                required
                minLength={3}
                value={formState.username}
                onChange={(e) => setFormState({ ...formState, username: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Parol (min 8 belgi)</label>
              <input
                required
                minLength={8}
                type="password"
                value={formState.password}
                onChange={(e) => setFormState({ ...formState, password: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bo‘lim</label>
            <input
              required
              value={formState.department}
              onChange={(e) => setFormState({ ...formState, department: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rol</label>
              <select
                value={formState.role}
                onChange={(e) => setFormState({ ...formState, role: e.target.value as UserRole })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                {currentUser?.role === "SUPER_ADMINISTRATOR" && (
                  <option value="SUPER_ADMINISTRATOR">Super administrator</option>
                )}
                <option value="SECURITY_ADMINISTRATOR">Xavfsizlik administratori</option>
                <option value="STAFF">Xodim</option>
                <option value="AUDITOR">Auditor</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ruxsat darajasi</label>
              <select
                value={formState.clearance_level}
                onChange={(e) =>
                  setFormState({ ...formState, clearance_level: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                <option value={1}>1 — Ochiq</option>
                <option value={2}>2 — Xizmat uchun</option>
                <option value={3}>3 — Maxfiy</option>
                <option value={4}>4 — O‘ta maxfiy</option>
              </select>
            </div>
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
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl"
            >
              <UserPlus className="h-4 w-4" />
              {createMutation.isPending ? "Saqlanmoqda..." : "Yaratish"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Foydalanuvchini tahrirlash"
        subtitle={editTarget ? `@${editTarget.username}` : undefined}
      >
        {editTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const payload: Parameters<typeof api.users.update>[1] = {
                full_name: formState.full_name,
                department: formState.department,
              };
              if (formState.password) payload.password = formState.password;
              if (editTarget.id !== currentUser?.id) {
                payload.role = formState.role;
                payload.clearance_level = formState.clearance_level;
              }
              updateMutation.mutate({ id: editTarget.id, payload });
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">To‘liq ism</label>
              <input
                required
                value={formState.full_name}
                onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bo‘lim</label>
              <input
                required
                value={formState.department}
                onChange={(e) => setFormState({ ...formState, department: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Yangi parol (ixtiyoriy)
              </label>
              <input
                type="password"
                minLength={8}
                placeholder="O‘zgartirmaslik uchun bo‘sh qoldiring"
                value={formState.password}
                onChange={(e) => setFormState({ ...formState, password: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rol</label>
                <select
                  disabled={editTarget.id === currentUser?.id}
                  value={formState.role}
                  onChange={(e) => setFormState({ ...formState, role: e.target.value as UserRole })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white disabled:bg-slate-100"
                >
                  {currentUser?.role === "SUPER_ADMINISTRATOR" && (
                    <option value="SUPER_ADMINISTRATOR">Super administrator</option>
                  )}
                  <option value="SECURITY_ADMINISTRATOR">Xavfsizlik administratori</option>
                  <option value="STAFF">Xodim</option>
                  <option value="AUDITOR">Auditor</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ruxsat darajasi</label>
                <select
                  disabled={editTarget.id === currentUser?.id}
                  value={formState.clearance_level}
                  onChange={(e) =>
                    setFormState({ ...formState, clearance_level: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white disabled:bg-slate-100"
                >
                  <option value={1}>1 — Ochiq</option>
                  <option value={2}>2 — Xizmat uchun</option>
                  <option value={3}>3 — Maxfiy</option>
                  <option value={4}>4 — O‘ta maxfiy</option>
                </select>
              </div>
            </div>
            {editTarget.id === currentUser?.id && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                Xavfsizlik siyosatiga ko‘ra siz o‘z rolingiz yoki ruxsat darajangizni o‘zgartira olmaysiz.
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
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
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl"
              >
                {updateMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* View User Modal */}
      <Modal
        open={Boolean(viewTarget)}
        onClose={() => setViewTarget(null)}
        title="Foydalanuvchi tafsilotlari"
      >
        {viewTarget && (
          <div className="grid grid-cols-2 gap-4 text-sm bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <div className="text-xs text-slate-500">To‘liq ism</div>
              <div className="font-semibold text-slate-900">{viewTarget.full_name}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Login</div>
              <div className="font-mono">@{viewTarget.username}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Bo‘lim</div>
              <div>{viewTarget.department}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Rol</div>
              <div className="mt-1"><RoleBadge role={viewTarget.role} /></div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Ruxsat darajasi</div>
              <div className="mt-1"><ClassificationBadge level={viewTarget.clearance_level} /></div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Yaratilgan sana</div>
              <div className="text-xs">{formatDateTime(viewTarget.created_at)}</div>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Status Toggle */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={() =>
          statusTarget &&
          statusMutation.mutate({ id: statusTarget.id, is_active: !statusTarget.is_active })
        }
        title={statusTarget?.is_active ? "Hisobni nofaol qilish" : "Hisobni faollashtirish"}
        message={
          statusTarget?.is_active
            ? `${statusTarget.full_name} (@${statusTarget.username}) hisobini nofaol qilmoqchimisiz? Faol sessiyalar darhol bekor qilinadi.`
            : `${statusTarget?.full_name} hisobini qayta faollashtirmoqchimisiz?`
        }
        confirmLabel={statusTarget?.is_active ? "Nofaol qilish" : "Faollashtirish"}
        danger={Boolean(statusTarget?.is_active)}
        loading={statusMutation.isPending}
      />
    </div>
  );
}
