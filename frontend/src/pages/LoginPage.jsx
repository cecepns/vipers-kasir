import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Lock, User, KeyRound, Loader2, Download, Smartphone } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import Modal from "@/components/ui/Modal";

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

  // PWA Install Prompt state
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    setIsInstalled(standalone);

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      toast.success("Vipers Kasir berhasil diinstal!");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    setInstallGuideOpen(true);
  };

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
    <div className="min-h-screen bg-gradient-to-br from-[#1B4332] via-[#2D6A4F] to-[#081C15] flex items-center justify-center p-4 relative">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src="/icon.svg"
            alt="Logo Vipers Kasir"
            className="w-16 h-16 aspect-square object-contain rounded-2xl shadow-lg mb-3"
          />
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

      {/* Floating PWA Install Button */}
      {!isInstalled && (
        <button
          type="button"
          onClick={handleInstallPwa}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-2xl bg-white/95 backdrop-blur-md text-slate-800 shadow-2xl border border-white/60 hover:scale-[1.03] active:scale-95 transition-all"
        >
          <img
            src="/icon.svg"
            alt="Install Vipers Kasir"
            className="w-8 h-8 aspect-square object-contain shrink-0 rounded-lg"
          />
          <div className="text-left leading-tight">
            <p className="text-xs font-bold text-[#1B4332]">Install Aplikasi</p>
            <p className="text-[10px] text-slate-500">Buka lebih cepat & offline</p>
          </div>
          <Download className="w-4 h-4 text-[#1B4332] ml-1 shrink-0" />
        </button>
      )}

      {/* Manual Install Guide Modal (fallback for iOS / desktop browsers without prompt) */}
      <Modal
        isOpen={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        title="Install Vipers Kasir (PWA)"
        size="sm"
      >
        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <img
              src="/icon.svg"
              alt="Logo Vipers Kasir"
              className="w-12 h-12 aspect-square object-contain shrink-0 rounded-xl"
            />
            <div>
              <p className="font-bold text-slate-800 text-sm">Vipers Kasir</p>
              <p className="text-[11px] text-slate-500">Aplikasi Kasir & Keuangan Offline-Ready</p>
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-slate-800 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#1B4332]" />
              Cara Install Manual:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Android / Chrome Desktop:</strong> Klik ikon menu browser (⋮) lalu pilih{" "}
                <strong>Install app / Tambahkan ke Layar Utama</strong>.
              </li>
              <li>
                <strong>iPhone / iPad (Safari):</strong> Ketuk ikon <strong>Share</strong> (kotak dengan panah ke atas) lalu pilih{" "}
                <strong>Add to Home Screen</strong>.
              </li>
            </ul>
          </div>
        </div>
      </Modal>
    </div>
  );
}
