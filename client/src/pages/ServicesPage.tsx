import { useState, type FormEvent } from 'react';
import { Plus, Pencil, Trash2, Search, Scissors, Check, X } from 'lucide-react';
import type { ServiceItem } from '../types';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface ServicesPageProps {
  services: ServiceItem[];
  onRefresh: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const CATEGORIES = ['Hair', 'Skin', 'Body & Care', 'Face', 'Nails', 'Makeup', 'Other'];

export function ServicesPage({ services, onRefresh, notify }: ServicesPageProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');

  // Add new service state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Hair');
  const [newPrice, setNewPrice] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('Other');
  const [editPrice, setEditPrice] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<ServiceItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = services.filter((s) => {
    const matchesCat = catFilter === 'All' || s.category === catFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || newPrice === '') return;
    setSavingNew(true);
    try {
      await apiFetch('/api/services', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          category: newCategory,
          price: Number(newPrice),
        }),
      });
      notify('success', `Service "${newName.trim()}" added to catalog.`);
      setNewName('');
      setNewPrice('');
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add service.');
    } finally {
      setSavingNew(false);
    }
  };

  const startEdit = (svc: ServiceItem) => {
    setEditingId(svc.id);
    setEditName(svc.name);
    setEditCategory(svc.category);
    setEditPrice(String(svc.price));
  };

  const handleSaveEdit = async (id: number) => {
    setSavingEdit(true);
    try {
      await apiFetch(`/api/services/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editName.trim(),
          category: editCategory,
          price: Number(editPrice),
        }),
      });
      notify('success', 'Service updated.');
      setEditingId(null);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update service.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (svc: ServiceItem) => {
    try {
      await apiFetch(`/api/services/${svc.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: svc.is_active ? 0 : 1 }),
      });
      notify(
        'info',
        `"${svc.name}" ${svc.is_active ? 'hidden from' : 'restored to'} billing form.`
      );
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/services/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', `Service "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete service.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Add Custom Service Form */}
      <form
        onSubmit={handleAdd}
        className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm"
      >
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-xl bg-[#F8E8EE] text-[#B95D7C] flex items-center justify-center">
            <Scissors className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display text-2xl font-bold text-[#2C2225]">
              Add New Salon Service
            </h3>
            <p className="text-xs text-[#6E5D62]">
              Create custom services and set default prices (historical bills remain unaffected if prices change later)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Service name (e.g., Keratin Smooth Spa)"
            className="sm:col-span-5 px-4 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="sm:col-span-3 px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E5B2C3]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            required
            min="0"
            step="1"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            placeholder="Price (₹)"
            className="sm:col-span-2 px-4 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
          />
          <button
            type="submit"
            disabled={savingNew}
            className="sm:col-span-2 flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{savingNew ? 'Adding...' : 'Add Service'}</span>
          </button>
        </div>
      </form>

      {/* Services Table */}
      <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-[#EDE0BD]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#2C2225]">
              Services &amp; Price List ({filtered.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#9E888E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search service..."
                className="pl-9 pr-3 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-xs focus:outline-none focus:ring-2 focus:ring-[#E5B2C3]"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-xs font-medium"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FAF5EE] text-[#5E4D52] text-[11px] uppercase tracking-wider">
              <tr>
                <th className="text-left px-5 py-3 font-semibold">Service Name</th>
                <th className="text-left px-4 py-3 font-semibold">Category</th>
                <th className="text-right px-4 py-3 font-semibold">Price (₹)</th>
                <th className="text-center px-4 py-3 font-semibold">Status</th>
                <th className="text-center px-5 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE0BD]/60">
              {filtered.map((svc) => {
                const isEditing = editingId === svc.id;
                return (
                  <tr key={svc.id} className="hover:bg-[#FDFBF7] transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-[#2C2225]">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-[#DFC78B] bg-white text-sm"
                        />
                      ) : (
                        svc.name
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-[#5E4D52]">
                      {isEditing ? (
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#DFC78B] bg-white text-xs"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FAF5EE] border border-[#EDE0BD] text-xs">
                          {svc.category}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-[#B0883D] tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          className="w-28 px-2.5 py-1.5 rounded-lg border border-[#DFC78B] bg-white text-sm text-right"
                        />
                      ) : (
                        formatINR(svc.price)
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(svc)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                          svc.is_active
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                        }`}
                      >
                        {svc.is_active ? 'Active' : 'Hidden'}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => handleSaveEdit(svc.id)}
                              className="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                              title="Save"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-2 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(svc)}
                              className="p-2 rounded-xl text-[#9C4362] hover:bg-[#F8E8EE] cursor-pointer"
                              title="Edit service"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(svc)}
                              className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete service"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Service?"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.name}" (${formatINR(deleteTarget.price)}) from your service catalog? Past customer bills will still keep their recorded service history.`
            : ''
        }
        confirmLabel="Delete Service"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
