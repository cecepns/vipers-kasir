import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { Plus, Pencil, Trash2, UserCog, Loader2 } from "lucide-react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { useDebounce } from "@/hooks/useDebounce";
import SearchInput from "@/components/ui/SearchInput";
import SelectDropdown from "@/components/ui/SelectDropdown";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import { confirmAction } from "@/components/ui/ConfirmToast";

const ROLE_OPTIONS = [
  { value: "kasir", label: "Kasir" },
  { value: "admin", label: "Admin" },
  { value: "owner", label: "Owner" },
];

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    username: "",
    email: "",
    role: "kasir",
    password: "",
    pin: "123456",
    is_active: 1,
  });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.USERS.LIST, { page, limit, search: debouncedSearch });
      setUsers(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, limit]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", username: "", email: "", role: "kasir", password: "", pin: "123456", is_active: 1 });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({
      name: u.name,
      username: u.username,
      email: u.email || "",
      role: u.role,
      password: "",
      pin: "",
      is_active: u.is_active ?? 1,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Nama wajib diisi");
    if (!editing && (!form.username.trim() || form.password.length < 6)) {
      return toast.error("Username & password minimal 6 karakter wajib diisi");
    }

    setSaving(true);
    try {
      if (editing) {
        await request.put(API_ENDPOINTS.USERS.UPDATE(editing.id), form);
        toast.success("Pengguna diperbarui");
      } else {
        await request.post(API_ENDPOINTS.USERS.CREATE, form);
        toast.success("Pengguna ditambahkan");
      }
      setModalOpen(false);
      fetchUsers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (u) => {
    confirmAction({
      title: "Hapus Pengguna",
      message: `Yakin ingin menghapus akun "${u.name}"?`,
      onConfirm: async () => {
        try {
          await request.del(API_ENDPOINTS.USERS.DELETE(u.id));
          toast.success("Pengguna dihapus");
          fetchUsers();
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
          <h1 className="text-xl font-bold text-slate-800">Manajemen Pengguna</h1>
          <p className="text-xs text-slate-500">Kelola akun internal Owner, Admin, dan Kasir</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-semibold transition"
        >
          <Plus className="w-4 h-4" />
          Tambah Pengguna
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Cari nama, username, atau email..." className="max-w-md" />
        {loading ? (
          <SkeletonLoader rows={4} />
        ) : users.length === 0 ? (
          <EmptyState icon={UserCog} title="Tidak ada pengguna" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-400">
                  <th className="py-3 px-3">Nama</th>
                  <th className="py-3 px-3">Username</th>
                  <th className="py-3 px-3 hidden sm:table-cell">Email</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-semibold text-slate-800">{u.name}</td>
                    <td className="py-3 px-3 text-xs text-slate-500">{u.username}</td>
                    <td className="py-3 px-3 text-xs text-slate-500 hidden sm:table-cell">{u.email || "-"}</td>
                    <td className="py-3 px-3">
                      <Badge variant={u.role === "owner" ? "success" : "info"} className="capitalize">
                        {u.role}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={u.is_active ? "success" : "danger"}>
                        {u.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button type="button" onClick={() => openEdit(u)} className="p-2 text-slate-500 hover:text-[#1B4332]" title="Edit">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => handleDelete(u)} className="p-2 text-slate-500 hover:text-rose-600" title="Hapus">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} limit={limit} total={pagination.total} totalPages={pagination.totalPages} onPageChange={setPage} onLimitChange={setLimit} />
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Pengguna" : "Tambah Pengguna"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Lengkap *</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl" />
          </div>
          {!editing && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Username *</label>
              <input type="text" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl" />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email (opsional)</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl" />
          </div>
          <SelectDropdown label="Role *" options={ROLE_OPTIONS} value={form.role} onChange={(val) => setForm({ ...form, role: val || "kasir" })} isSearchable={false} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                {editing ? "Password Baru (opsional)" : "Password *"}
              </label>
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editing} className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                {editing ? "PIN Baru (opsional)" : "PIN Kasir"}
              </label>
              <input type="password" inputMode="numeric" maxLength={8} value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} placeholder="123456" className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          {editing && (
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.is_active)}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked ? 1 : 0 })}
                className="w-4 h-4 accent-[#1B4332] rounded"
              />
              <span className="text-xs font-semibold text-slate-700">Akun Aktif</span>
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold text-white bg-[#1B4332] rounded-xl flex items-center gap-1.5">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
