import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { Plus, Pencil, Trash2, Users, Truck, Phone, MapPin, Loader2 } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { useDebounce } from "@/hooks/useDebounce";
import SearchInput from "@/components/ui/SearchInput";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import { confirmAction } from "@/components/ui/ConfirmToast";

export default function ContactsPage({ type = "customers" }) {
  const isCustomer = type === "customers";
  const label = isCustomer ? "Pelanggan" : "Supplier";
  const endpoints = isCustomer ? API_ENDPOINTS.CUSTOMERS : API_ENDPOINTS.SUPPLIERS;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", address: "", notes: "" });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request.get(endpoints.LIST, {
        page,
        limit,
        search: debouncedSearch,
      });
      setItems(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [endpoints.LIST, page, limit, debouncedSearch]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, limit, type]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", phone: "", address: "", notes: "" });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      name: item.name || "",
      phone: item.phone || "",
      address: item.address || "",
      notes: item.notes || "",
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error(`Nama ${label} wajib diisi`);

    setSaving(true);
    try {
      if (editing) {
        await request.put(endpoints.UPDATE(editing.id), form);
        toast.success(`${label} berhasil diperbarui`);
      } else {
        await request.post(endpoints.CREATE, form);
        toast.success(`${label} berhasil ditambahkan`);
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item) => {
    confirmAction({
      title: `Hapus ${label}`,
      message: `Yakin ingin menghapus "${item.name}"?`,
      onConfirm: async () => {
        try {
          await request.del(endpoints.DELETE(item.id));
          toast.success(`${label} berhasil dihapus`);
          fetchData();
        } catch (err) {
          toast.error(err.message);
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Daftar {label}</h1>
          <p className="text-xs text-slate-500">Kelola data kontak {label.toLowerCase()} toko Anda</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-semibold transition shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Tambah {label}
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={`Cari nama, telepon, atau alamat ${label.toLowerCase()}...`}
          className="max-w-md"
        />

        {loading ? (
          <SkeletonLoader rows={5} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={isCustomer ? Users : Truck}
            title={`Belum ada ${label}`}
            description={`Tambahkan ${label.toLowerCase()} pertama Anda untuk mempermudah transaksi.`}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-400">
                  <th className="py-3 px-3">Nama {label}</th>
                  <th className="py-3 px-3">Telepon</th>
                  <th className="py-3 px-3 hidden sm:table-cell">Alamat</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => openEdit(item)}
                    className="hover:bg-emerald-50/40 cursor-pointer transition"
                  >
                    <td className="py-3 px-3">
                      <p className="font-semibold text-slate-800">{item.name}</p>
                      {item.notes && <p className="text-xs text-slate-400 truncate max-w-xs">{item.notes}</p>}
                    </td>
                    <td className="py-3 px-3 text-slate-600 text-xs">
                      {item.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {item.phone}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600 text-xs hidden sm:table-cell">
                      {item.address ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-xs">{item.address}</span>
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#1B4332] hover:bg-emerald-50 transition"
                          title="Edit"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={page}
          limit={limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${label}` : `Tambah ${label}`}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nama {label} *
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              No. Telepon / WhatsApp
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="0812xxxxxxxx"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Alamat
            </label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Catatan
            </label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1B4332]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1B4332] rounded-xl flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
