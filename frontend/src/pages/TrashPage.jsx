import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { Trash2, RotateCcw } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { formatDateTime } from "@/utils/format";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import { confirmAction } from "@/components/ui/ConfirmToast";

export default function TrashPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.TRASH.LIST);
      setItems(res.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  const handleRestore = async (item) => {
    try {
      await request.post(API_ENDPOINTS.TRASH.RESTORE, { type: item.item_type, id: item.id });
      toast.success("Data berhasil dipulihkan");
      loadTrash();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handlePermanentDelete = (item) => {
    confirmAction({
      title: "Hapus Permanen",
      message: `Data "${item.name}" akan dihapus permanen dan tidak dapat dikembalikan.`,
      onConfirm: async () => {
        try {
          await request.del(API_ENDPOINTS.TRASH.DELETE(item.item_type, item.id));
          toast.success("Data dihapus permanen");
          loadTrash();
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Tong Sampah</h1>
        <p className="text-xs text-slate-500">Pulihkan atau hapus permanen data yang telah dihapus</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5">
        {loading ? (
          <SkeletonLoader rows={4} />
        ) : items.length === 0 ? (
          <EmptyState icon={Trash2} title="Tong sampah kosong" description="Tidak ada data yang dihapus." />
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <div key={`${item.item_type}-${item.id}`} className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-800">{item.name}</p>
                    <Badge>{item.item_type}</Badge>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Dihapus pada {formatDateTime(item.deleted_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRestore(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-[#1B4332] hover:bg-emerald-100 text-xs font-bold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Pulihkan
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePermanentDelete(item)}
                    className="p-2 rounded-xl text-rose-500 hover:bg-rose-50"
                    title="Hapus Permanen"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
