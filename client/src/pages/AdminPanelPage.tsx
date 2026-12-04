import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  Users,
  IndianRupee,
  Clock,
  TrendingUp,
  UserPlus,
  Trash2,
  KeyRound,
  RefreshCw,
  Database,
  Download,
  Search,
  Eye,
  Receipt,
} from 'lucide-react';
import type {
  AdminOverviewResponse,
  AdminUserItem,
  User,
  VisitRecord,
} from '../types';
import { apiFetch } from '../lib/api';
import { formatIndianDate, formatINR, formatTime12h } from '../lib/format';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface AdminPanelPageProps {
  currentUser: User;
  refreshKey: number;
  onViewVisit: (visit: VisitRecord) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function AdminPanelPage({
  currentUser,
  refreshKey,
  onViewVisit,
  notify,
}: AdminPanelPageProps) {
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingSearch, setPendingSearch] = useState('');

  // New user form
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'staff' | 'owner'>('staff');
  const [creatingUser, setCreatingUser] = useState(false);

  // Reset password state
  const [resetTarget, setResetTarget] = useState<AdminUserItem | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [savingUserEdit, setSavingUserEdit] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<AdminOverviewResponse>('/api/admin/overview');
      setOverview(data);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, refreshKey]);

  const filteredPending = useMemo(() => {
    const list = overview?.pendingVisits || [];
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (v) =>
        v.customer_name.toLowerCase().includes(q) ||
        v.customer_mobile.toLowerCase().includes(q) ||
        String(v.entry_number).includes(q)
    );
  }, [overview?.pendingVisits, pendingSearch]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (creatingUser) return;
    setCreatingUser(true);
    try {
      const res = await apiFetch<{ user: AdminUserItem }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername.trim(),
          displayName: newDisplayName.trim() || newUsername.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      notify('success', `Account @${res.user.username} (${res.user.role}) created.`);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewRole('staff');
      await loadOverview();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create account.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleRole = async (target: AdminUserItem) => {
    const nextRole = target.role === 'owner' ? 'staff' : 'owner';
    setSavingUserEdit(true);
    try {
      await apiFetch(`/api/admin/users/${target.id}`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole }),
      });
      notify('success', `Updated @${target.username} role to ${nextRole}.`);
      await loadOverview();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSavingUserEdit(true);
    try {
      await apiFetch(`/api/admin/users/${resetTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({ newPassword: resetPasswordValue }),
      });
      notify('success', `Password updated for @${resetTarget.username}.`);
      setResetTarget(null);
      setResetPasswordValue('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeletingUser(true);
    try {
      await apiFetch(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', `Deleted account @${deleteTarget.username}.`);
      setDeleteTarget(null);
      await loadOverview();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete account.');
    } finally {
      setDeletingUser(false);
    }
  };

  const handleExportBackup = () => {
    window.open('/api/settings/export', '_blank');
  };

  const totals = overview?.totals;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#FDF5F7] via-white to-[#F8F1DE] border border-[#EDE0BD] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#B95D7C] to-[#C9A45C] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#E5B2C3]/40">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[#B0883D]">
              Owner Control Center
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2C2225]">
              SJ Aura Admin Panel
            </h2>
            <p className="text-xs sm:text-sm text-[#6E5D62] mt-0.5">
              Manage staff access, track all-time pending dues, inspect MongoDB collections &amp; payment ledger.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#EDE0BD] text-xs sm:text-sm font-medium text-[#2C2225] hover:bg-[#FAF5EE] transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 text-[#B0883D] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Backup</span>
          </button>
        </div>
      </div>

      {/* All-Time Business KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-[#F8F1DE] to-white border border-[#DFC78B] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6E5D62]">
              All-Time Collected
            </span>
            <IndianRupee className="w-4 h-4 text-[#B0883D]" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-[#2C2225]">
            {formatINR(totals?.totalRevenueReceived ?? 0)}
          </p>
          <p className="mt-1 text-xs text-[#6E5D62]">
            Total billed {formatINR(totals?.totalSales ?? 0)} across {totals?.totalVisits ?? 0} visits
          </p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-rose-50/80 to-white border border-rose-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6E5D62]">
              All-Time Pending Dues
            </span>
            <Clock className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-rose-700">
            {formatINR(totals?.totalPendingAmount ?? 0)}
          </p>
          <p className="mt-1 text-xs text-[#6E5D62]">
            {totals?.pendingVisitCount ?? 0} unpaid / partial bills
          </p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#F8E8EE] to-white border border-[#E5B2C3] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6E5D62]">
              All-Time Net Profit
            </span>
            <TrendingUp className="w-4 h-4 text-[#B95D7C]" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-[#2C2225]">
            {formatINR(totals?.netProfit ?? 0)}
          </p>
          <p className="mt-1 text-xs text-[#6E5D62]">
            Expenses deducted: {formatINR(totals?.totalExpenses ?? 0)}
          </p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-emerald-50/70 to-white border border-emerald-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6E5D62]">
              Directory &amp; Staff
            </span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-[#2C2225]">
            {totals?.totalCustomers ?? 0} Clients
          </p>
          <p className="mt-1 text-xs text-[#6E5D62]">
            {totals?.activeServices ?? 0}/{totals?.totalServices ?? 0} active services • {totals?.totalUsers ?? 0} users
          </p>
        </div>
      </div>

      {/* Pending Balance Collection Queue */}
      <section className="rounded-3xl bg-white border border-[#EDE0BD] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-[#2C2225]">
              All-Time Pending Payments ({filteredPending.length})
            </h3>
            <p className="text-xs text-[#6E5D62]">
              Inspect and collect remaining balances from any past date.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={pendingSearch}
              onChange={(e) => setPendingSearch(e.target.value)}
              placeholder="Search client, mobile, entry #"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-xs sm:text-sm text-[#2C2225] focus:outline-none focus:border-[#C9A45C]"
            />
          </div>
        </div>

        {filteredPending.length === 0 ? (
          <div className="rounded-2xl bg-[#FAF5EE]/60 border border-dashed border-[#EDE0BD] py-8 text-center text-sm text-[#6E5D62]">
            No pending customer balances found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#EDE0BD] text-[11px] uppercase tracking-wider text-[#6E5D62]">
                  <th className="py-2.5 pr-3">Entry</th>
                  <th className="py-2.5 pr-3">Customer</th>
                  <th className="py-2.5 pr-3">Visit Date</th>
                  <th className="py-2.5 pr-3">Total</th>
                  <th className="py-2.5 pr-3">Paid</th>
                  <th className="py-2.5 pr-3">Balance Due</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE0BD]/50">
                {filteredPending.map((visit) => (
                  <tr key={visit.id} className="hover:bg-[#FDFBF7]">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#B0883D]">
                      #{visit.entry_number}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-[#2C2225]">{visit.customer_name}</p>
                      {visit.customer_mobile && (
                        <p className="text-xs text-[#6E5D62]">{visit.customer_mobile}</p>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-xs text-[#5E4D52]">
                      {formatIndianDate(visit.visit_date)} • {formatTime12h(visit.visit_time)}
                    </td>
                    <td className="py-3 pr-3 text-[#2C2225]">{formatINR(visit.final_amount)}</td>
                    <td className="py-3 pr-3 text-emerald-700">{formatINR(visit.amount_received)}</td>
                    <td className="py-3 pr-3 font-semibold text-rose-600">
                      {formatINR(visit.remaining_balance)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onViewVisit(visit)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8E8EE] text-[#9C4362] text-xs font-semibold hover:bg-[#F2D4DE] transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Collect / View</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Staff & Owner Account Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-3xl bg-white border border-[#EDE0BD] p-5 sm:p-6 shadow-sm space-y-4">
          <div>
            <h3 className="font-display text-xl font-bold text-[#2C2225]">
              Staff &amp; Admin Accounts
            </h3>
            <p className="text-xs text-[#6E5D62]">
              Owners have full Admin Panel access; Staff can manage daily billing &amp; registers.
            </p>
          </div>

          <div className="space-y-2.5">
            {(overview?.users || []).map((acc) => {
              const isSelf = acc.id === currentUser.id;
              return (
                <div
                  key={acc.id}
                  className="rounded-2xl border border-[#EDE0BD]/80 bg-[#FDFBF7] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm text-[#2C2225]">{acc.displayName}</p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide ${
                          acc.role === 'owner'
                            ? 'bg-[#F8F1DE] text-[#8D6A29] border border-[#DFC78B]'
                            : 'bg-[#F8E8EE] text-[#9C4362] border border-[#E5B2C3]'
                        }`}
                      >
                        {acc.role}
                      </span>
                      {isSelf && (
                        <span className="text-[11px] font-medium text-emerald-700">(You)</span>
                      )}
                    </div>
                    <p className="text-xs text-[#6E5D62] mt-0.5">
                      @{acc.username} • Added {acc.created_at}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={savingUserEdit}
                      onClick={() => handleToggleRole(acc)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#EDE0BD] text-xs font-medium text-[#2C2225] hover:bg-[#FAF5EE] cursor-pointer disabled:opacity-60"
                    >
                      Make {acc.role === 'owner' ? 'Staff' : 'Owner'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(acc);
                        setResetPasswordValue('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#EDE0BD] text-xs font-medium text-[#5E4D52] hover:bg-[#FAF5EE] cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#B0883D]" />
                      <span>Reset Password</span>
                    </button>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(acc)}
                        className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        title={`Delete @${acc.username}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {resetTarget && (
            <form
              onSubmit={handleResetPassword}
              className="rounded-2xl border border-[#DFC78B] bg-[#F8F1DE]/60 p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <div className="flex-1">
                <p className="text-xs font-semibold text-[#2C2225] mb-1">
                  New password for @{resetTarget.username}
                </p>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={resetPasswordValue}
                  onChange={(e) => setResetPasswordValue(e.target.value)}
                  placeholder="Enter new password (min 4 chars)"
                  className="w-full px-3 py-2 rounded-xl border border-[#EDE0BD] bg-white text-sm"
                />
              </div>
              <div className="flex items-center gap-2 sm:self-end">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-3 py-2 rounded-xl bg-white border border-[#EDE0BD] text-xs font-medium text-[#5E4D52] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUserEdit}
                  className="px-4 py-2 rounded-xl bg-[#B0883D] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingUserEdit ? 'Saving...' : 'Save Password'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Add Staff / Admin Form + Database Summary */}
        <section className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleCreateUser}
            className="rounded-3xl bg-white border border-[#EDE0BD] p-5 sm:p-6 shadow-sm space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#B95D7C]" />
              <h3 className="font-display text-xl font-bold text-[#2C2225]">
                Create Staff / Admin Login
              </h3>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5E4D52] mb-1">Username</label>
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="e.g. priya.desk"
                className="w-full px-3.5 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5E4D52] mb-1">Display Name</label>
              <input
                type="text"
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="e.g. Priya Front Desk"
                className="w-full px-3.5 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5E4D52] mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 4 chars"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5E4D52] mb-1">Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'staff' | 'owner')}
                  className="w-full px-3 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
                >
                  <option value="staff">Staff</option>
                  <option value="owner">Owner (Admin)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingUser}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-60"
            >
              {creatingUser ? 'Creating...' : 'Create Account'}
            </button>
          </form>

          {/* MongoDB Collections Health */}
          <div className="rounded-3xl bg-white border border-[#EDE0BD] p-5 sm:p-6 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-[#B0883D]" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#2C2225]">
                  Database Collections
                </h3>
                <p className="text-xs text-[#6E5D62]">
                  {overview?.databaseEngine || 'MongoDB Atlas (sj_aura)'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              {Object.entries(overview?.collections || {}).map(([name, count]) => (
                <div
                  key={name}
                  className="rounded-xl bg-[#FDFBF7] border border-[#EDE0BD]/70 px-3 py-2"
                >
                  <p className="text-[#6E5D62] font-mono truncate">{name}</p>
                  <p className="text-base font-bold text-[#2C2225]">{count}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Recent Payments Audit Log */}
      <section className="rounded-3xl bg-white border border-[#EDE0BD] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Receipt className="w-5 h-5 text-[#B0883D]" />
          <div>
            <h3 className="font-display text-xl font-bold text-[#2C2225]">
              Recent Payment Ledger
            </h3>
            <p className="text-xs text-[#6E5D62]">
              Latest 30 recorded payments across Cash, UPI &amp; Card.
            </p>
          </div>
        </div>

        {(overview?.recentPayments || []).length === 0 ? (
          <p className="text-sm text-[#6E5D62]">No payment records yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#EDE0BD] text-[11px] uppercase tracking-wider text-[#6E5D62]">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Entry</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE0BD]/50">
                {overview?.recentPayments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-[#FDFBF7]">
                    <td className="py-2.5 pr-3 text-xs text-[#5E4D52]">
                      {formatIndianDate(pay.payment_date)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-[#B0883D]">
                      {pay.entry_number ? `#${pay.entry_number}` : '-'}
                    </td>
                    <td className="py-2.5 pr-3 text-[#2C2225] font-medium">
                      {pay.customer_name}
                    </td>
                    <td className="py-2.5 pr-3 text-xs">{pay.payment_method}</td>
                    <td className="py-2.5 pr-3 font-semibold text-emerald-700">
                      {formatINR(pay.amount)}
                    </td>
                    <td className="py-2.5 text-xs text-[#6E5D62]">{pay.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User Account"
        message={
          deleteTarget
            ? `Remove @${deleteTarget.username} (${deleteTarget.displayName})? They will no longer be able to sign in.`
            : ''
        }
        confirmLabel="Delete Account"
        loading={deletingUser}
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
