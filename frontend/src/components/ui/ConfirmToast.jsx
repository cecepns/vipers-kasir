import toast from "react-hot-toast";
import { AlertTriangle } from "lucide-react";

/**
 * Show an interactive confirmation toast for delete / destructive actions.
 */
export function confirmAction({
  title = "Konfirmasi Hapus",
  message = "Apakah Anda yakin ingin menghapus data ini?",
  confirmText = "Ya, Hapus",
  cancelText = "Batal",
  onConfirm,
}) {
  toast.custom(
    (t) => (
      <div
        className={`${
          t.visible ? "opacity-100 scale-100" : "opacity-0 scale-95"
        } transition-all duration-200 max-w-sm w-full bg-white shadow-2xl rounded-2xl border border-slate-200 p-4 pointer-events-auto`}
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-rose-50 text-rose-600 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-bold text-slate-800">{title}</h4>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">{message}</p>
            <div className="flex items-center justify-end gap-2 mt-3.5">
              <button
                type="button"
                onClick={() => toast.dismiss(t.id)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
              >
                {cancelText}
              </button>
              <button
                type="button"
                onClick={async () => {
                  toast.dismiss(t.id);
                  if (onConfirm) await onConfirm();
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition"
              >
                {confirmText}
              </button>
            </div>
          </div>
        </div>
      </div>
    ),
    { duration: Infinity, position: "top-center" }
  );
}
