import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Navigate, useNavigate } from "react-router-dom";
import { AlertCircle, Eye, EyeOff, Lock, Shield, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api";

const loginSchema = z.object({
  username: z.string().min(2, "Foydalanuvchi nomi kamida 2 ta belgidan iborat bo‘lishi kerak"),
  password: z.string().min(1, "Parol kiritilishi shart"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_USERS = [
  { label: "Super Admin (4-daraja)", username: "admin", password: "MilSec!Admin2026#" },
  { label: "Xavfsizlik Admin (3-daraja)", username: "security", password: "MilSec!Sec2026#" },
  { label: "Xodim / Operator (1-daraja)", username: "operator", password: "MilSec!Staff2026#" },
  { label: "Auditor (2-daraja)", username: "inspector", password: "MilSec!Audit2026#" },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  if (user) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setErrorMessage(null);
    try {
      await login(values.username, values.password);
      navigate("/");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Server bilan bog‘lanishda xatolik yuz berdi.");
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F7FB]">
      {/* Left Tactical Dark Navy Panel */}
      <div className="lg:w-1/2 cyber-grid-bg text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-blue-600/20 border border-blue-400/30 flex items-center justify-center">
            <Shield className="h-6 w-6 text-blue-400" />
          </div>
          <div>
            <div className="text-xl font-extrabold tracking-wider">MIL-SECURE</div>
            <div className="text-xs text-blue-300">Majburiy kirishni boshqarish platformasi</div>
          </div>
        </div>

        <div className="my-12 lg:my-0 max-w-lg">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-500/15 border border-blue-400/25 px-3.5 py-1 text-xs font-semibold text-blue-200 mb-5">
            <ShieldCheck className="h-4 w-4 text-blue-400" />
            Bell-LaPadula MAC O‘quv Simulyatsiyasi
          </div>
          <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
            “Xavfsizlik — bizning ustuvor vazifamiz”
          </h1>
          <p className="mt-4 text-sm lg:text-base text-slate-300 leading-relaxed">
            Ushbu platforma ko‘p darajali axborot xavfsizligi, <strong className="text-white">No Read Up</strong> va{" "}
            <strong className="text-white">No Write Down</strong> tamoyillari hamda rollarga asoslangan ruxsatlarni
            amaliy o‘rganish uchun mo‘ljallangan.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-900/70 border border-slate-700/70 p-3.5">
              <div className="font-bold text-blue-300">4 ta o‘quv darajasi</div>
              <div className="text-slate-400 mt-1">Ochiq, Xizmat uchun, Maxfiy, O‘ta maxfiy</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-700/70 p-3.5">
              <div className="font-bold text-emerald-300">To‘liq audit nazorati</div>
              <div className="text-slate-400 mt-1">Barcha ALLOW va DENY qarorlari qayd etiladi</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400 border-t border-slate-800 pt-4">
          O‘quv simulyatsiyasi. Real harbiy, davlat yoki maxfiy ma’lumotlar bilan ishlash uchun mo‘ljallanmagan.
        </div>
      </div>

      {/* Right Login Card */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-card p-7 sm:p-9">
          <div className="text-center mb-7">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Tizimga kirish</h2>
            <p className="text-sm text-slate-500 mt-1">Davom etish uchun akkauntingizga kiring</p>
          </div>

          {errorMessage && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Foydalanuvchi nomi
              </label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                placeholder="admin"
                {...register("username")}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              {errors.username && (
                <p className="text-xs text-red-600 mt-1">{errors.username.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Parol
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  {...register("password")}
                  className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Parolni ko‘rsatish"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
            >
              {isSubmitting ? "Tekshirilmoqda..." : "Kirish"}
            </button>
          </form>

          {/* Educational Dev Demo Accounts */}
          <div className="mt-7 pt-5 border-t border-slate-100">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
              O‘quv demo hisoblar (faqat lokal ishlab chiqish uchun)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_USERS.map((demo) => (
                <button
                  key={demo.username}
                  type="button"
                  onClick={() => {
                    setValue("username", demo.username);
                    setValue("password", demo.password);
                  }}
                  className="text-left px-2.5 py-2 rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition"
                >
                  <div className="text-[11px] font-semibold text-slate-800 truncate">{demo.label}</div>
                  <div className="text-[10px] font-mono text-slate-500">@{demo.username}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
