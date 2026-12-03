import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  KeyRound,
  Database,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import type { SalonSettings, User } from '../types';
import { apiFetch } from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SettingsPageProps {
  user: User;
  onSettingsUpdated: (settings: SalonSettings) => void;
  onUserUpdated: (user: User) => void;
  onDataChanged: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

interface SettingsResponse {
  settings: SalonSettings;
  counts: {
    customers: number;
    visits: number;
    services: number;
    expenses: number;
    sampleVisits: number;
    sampleExpenses: number;
  };
  database: {
    engine: string;
    supabaseSchemaPath: string;
  };
}

export function SettingsPage({
  user,
  onSettingsUpdated,
  onUserUpdated,
  onDataChanged,
  notify,
}: SettingsPageProps) {
  const [info, setInfo] = useState<SettingsResponse | null>(null);
  const [salonName, setSalonName] = useState('SJ Aura');
  const [tagline, setTagline] = useState('Beauty, Elegance & Care');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Account credentials
  const [displayName, setDisplayName] = useState(user.displayName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  // Sample data confirmation
  const [confirmRemoveSample, setConfirmRemoveSample] = useState(false);
  const [processingSample, setProcessingSample] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiFetch<SettingsResponse>('/api/settings');
      setInfo(res);
      setSalonName(res.settings.salon_name);
      setTagline(res.settings.tagline);
      setPhone(res.settings.phone || '');
      setAddress(res.settings.address || '');
      setGstNumber(res.settings.gst_number || '');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load settings.');
    }
  }, [notify]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ settings: SalonSettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ salonName, tagline, phone, address, gstNumber }),
      });
      onSettingsUpdated(res.settings);
      notify('success', 'Salon profile updated.');
      loadSettings();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save salon profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const res = await apiFetch<{ user: User; message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          displayName,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      notify('success', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update credentials.');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleRemoveSample = async () => {
    setProcessingSample(true);
    try {
      const res = await apiFetch<{ message: string; deletedVisits: number; deletedExpenses: number }>(
        '/api/settings/remove-sample',
        { method: 'POST' }
      );
      notify(
        'success',
        `${res.message} (${res.deletedVisits} sample visits & ${res.deletedExpenses} sample expenses removed)`
      );
      setConfirmRemoveSample(false);
      onDataChanged();
      loadSettings();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to remove sample data.');
    } finally {
      setProcessingSample(false);
    }
  };

  const handleLoadSample = async () => {
    setProcessingSample(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/settings/load-sample', {
        method: 'POST',
      });
      notify('info', res.message);
      onDataChanged();
      loadSettings();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load sample data.');
    } finally {
      setProcessingSample(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const res = await fetch('/api/settings/export', { credentials: 'include' });
      if (!res.ok) throw new Error('Backup export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sj-aura-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('success', 'Full JSON backup downloaded.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to download backup.');
    }
  };

  const hasSampleData =
    (info?.counts.sampleVisits || 0) > 0 || (info?.counts.sampleExpenses || 0) > 0;

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Salon Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F8E8EE] text-[#B95D7C] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-[#2C2225]">Salon Profile</h3>
              <p className="text-xs text-[#6E5D62]">Shown on receipts and printed Daily Closing Reports</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#5E4D52] mb-1">Salon Name</label>
              <input
                type="text"
                required
                value={salonName}
                onChange={(e) => setSalonName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D52] mb-1">Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#5E4D52] mb-1">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5E4D52] mb-1">GST / Reg No (Optional)</label>
                <input
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D52] mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Salon Profile'}
          </button>
        </form>

        {/* Owner Security & Login Password */}
        <form
          onSubmit={handleUpdateAccount}
          className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F8F1DE] text-[#B0883D] flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-[#2C2225]">Owner Login Security</h3>
              <p className="text-xs text-[#6E5D62]">Protect your SJ Aura register with your own password</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#5E4D52] mb-1">Owner Display Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D52] mb-1">
                Current Password (required to change password)
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D52] mb-1">
                New Password (min 4 characters)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to only update display name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingAccount}
            className="px-5 py-2.5 rounded-xl bg-[#2C2225] text-white text-sm font-semibold hover:opacity-90 cursor-pointer"
          >
            {savingAccount ? 'Updating...' : 'Update Credentials'}
          </button>
        </form>
      </div>

      {/* Sample Data & Database Persistence Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-gradient-to-br from-white via-[#FDF5F7] to-[#F8F1DE] rounded-3xl border border-[#DFC78B] p-6 shadow-sm space-y-4">
          <h3 className="font-display text-2xl font-bold text-[#2C2225]">
            Sample Testing Data Control
          </h3>
          <p className="text-xs text-[#5E4D52] leading-relaxed">
            Initial sample customer visits and expenses are loaded so you can explore dashboards, reports, and printing immediately. When you are ready to start live salon billing, remove the sample data in one click—your real entries will remain untouched.
          </p>

          <div className="flex flex-wrap gap-3 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-white border border-[#EDE0BD] font-semibold">
              Total Visits: {info?.counts.visits ?? 0}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white border border-[#EDE0BD] font-semibold">
              Sample Visits: {info?.counts.sampleVisits ?? 0}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white border border-[#EDE0BD] font-semibold">
              Sample Expenses: {info?.counts.sampleExpenses ?? 0}
            </span>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            {hasSampleData ? (
              <button
                type="button"
                onClick={() => setConfirmRemoveSample(true)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Remove Sample Data</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={processingSample}
                onClick={handleLoadSample}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#DFC78B] text-[#2C2225] text-xs font-semibold hover:bg-[#FAF5EE] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#B0883D]" />
                <span>Reload Sample Data</span>
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-[#2C2225]">
                Database &amp; Backups
              </h3>
              <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{info?.database.engine || 'Persistent SQL Database Connected'}</span>
              </p>
            </div>
          </div>

          <p className="text-xs text-[#5E4D52] leading-relaxed">
            All customers, services, bills, payments, and expenses are permanently persisted on disk and survive browser restarts and page refreshes. A complete PostgreSQL schema is also included at{' '}
            <code className="px-1.5 py-0.5 rounded bg-[#FAF5EE] text-[#9C4362]">
              supabase/schema.sql
            </code>{' '}
            for cloud Supabase deployment.
          </p>

          <button
            type="button"
            onClick={handleDownloadBackup}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF5EE] border border-[#DFC78B] text-xs font-semibold text-[#2C2225] hover:bg-[#F8F1DE] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#B0883D]" />
            <span>Download Full Backup (.json)</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemoveSample}
        title="Remove Sample Data?"
        message="This will remove all initial sample visits, sample expenses, and sample-only customer records. Any real customers, services, visits, or expenses you added will be safely preserved."
        confirmLabel="Remove Sample Data"
        loading={processingSample}
        onConfirm={handleRemoveSample}
        onCancel={() => setConfirmRemoveSample(false)}
      />
    </div>
  );
}
