import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Store, Lock, User, KeyRound, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [authType, setAuthType] = useState("password"); // password | pin
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    username: "",
    password: "",
    pin: "",
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.username.trim()) {
      return toast.error("Username wajib diisi");
    }

    setLoading(true);
    try {
      await login(
        authType === "pin"
          ? { username: form.username, pin: form.pin }
          : { username: form.username, password: form.password }
      );
      toast.success("Selamat datang kembali!");
      navigate("/");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1B4332] via-[#2D6A4F] to-[#081C15] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-[#1B4332] text-white flex items-center justify-center shadow-lg mb-3">
            <Store className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-800">Vipers Kasir</h1>
          <p className="text-xs text-slate-500 mt-1">
            Aplikasi Kasir Internal, Stok FIFO & Keuangan
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Username atau Email
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="owner"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Metode Masuk:</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAuthType("password")}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  authType === "password"
                    ? "bg-emerald-50 text-[#1B4332]"
                    : "text-slate-400 hover:text-slate-600"
                }`}
              >
                Password
              </button>
              <button
                type="button"
                onClick={() => setAuthType("pin")}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  authType === "pin"
                    ? "bg-emerald-50 text-[#1B4332]"
                    : "text-slate-400 hover:text-slate-600"
                }`}
              >
                PIN
              </button>
            </div>
          </div>

          {authType === "pin" ? (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                PIN Kasir
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={form.pin}
                  onChange={(e) => setForm({ ...form, pin: e.target.value })}
                  placeholder="••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Masuk Aplikasi
          </button>
        </form>

        <div className="mt-5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 text-[11px] text-emerald-800">
          <p className="font-semibold">Akun Demo Default:</p>
          <p>
            Username: <strong>owner</strong> · Password: <strong>password123</strong> · PIN: <strong>123456</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
