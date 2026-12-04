import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  DailySummaryMetrics,
  ExpenseRecord,
  NavSection,
  SalonSettings,
  ServiceItem,
  User,
  VisitRecord,
} from './types';
import { apiFetch } from './lib/api';
import { getLocalTodayISO } from './lib/format';
import { Layout } from './components/Layout';
import { ToastContainer, type ToastItem } from './components/Toast';
import { CustomerEntryForm } from './components/CustomerEntryForm';
import { VisitDetailModal } from './components/VisitDetailModal';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AddCustomerPage } from './pages/AddCustomerPage';
import { DailyEntryBookPage } from './pages/DailyEntryBookPage';
import { CustomerHistoryPage } from './pages/CustomerHistoryPage';
import { ServicesPage } from './pages/ServicesPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ReportsPage } from './pages/ReportsPage';
import { AdminPanelPage } from './pages/AdminPanelPage';
import { SettingsPage } from './pages/SettingsPage';

const EMPTY_SUMMARY: DailySummaryMetrics = {
  totalCustomers: 0,
  totalGrossSales: 0,
  totalDiscounts: 0,
  totalSales: 0,
  totalCashReceived: 0,
  totalUpiReceived: 0,
  totalCardReceived: 0,
  totalAmountReceived: 0,
  totalPending: 0,
  totalExpenses: 0,
  netProfit: 0,
};

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');

  const [settings, setSettings] = useState<SalonSettings | null>(null);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [todayDate] = useState(getLocalTodayISO());
  const [bookDate, setBookDate] = useState(getLocalTodayISO());

  const [dashboardSummary, setDashboardSummary] = useState<DailySummaryMetrics>(EMPTY_SUMMARY);
  const [todayVisits, setTodayVisits] = useState<VisitRecord[]>([]);
  const [todayExpenses, setTodayExpenses] = useState<ExpenseRecord[]>([]);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  // Modals
  const [entryModalState, setEntryModalState] = useState<{
    open: boolean;
    visit: VisitRecord | null;
    defaultDate?: string;
  }>({ open: false, visit: null });
  const [viewingVisit, setViewingVisit] = useState<VisitRecord | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Check session on startup
  useEffect(() => {
    apiFetch<{ user: User }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecking(false));
  }, []);

  const loadServicesAndSettings = useCallback(async () => {
    try {
      const [svcRes, setRes] = await Promise.all([
        apiFetch<{ services: ServiceItem[] }>('/api/services'),
        apiFetch<{ settings: SalonSettings }>('/api/settings'),
      ]);
      setServices(svcRes.services);
      setSettings(setRes.settings);
    } catch {
      // ignore if unauth
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const res = await apiFetch<{
        summary: DailySummaryMetrics;
        visits: VisitRecord[];
        expenses: ExpenseRecord[];
      }>(`/api/dashboard?date=${todayDate}`);
      setDashboardSummary(res.summary);
      setTodayVisits(res.visits);
      setTodayExpenses(res.expenses);
    } catch {
      // handled on auth
    } finally {
      setDashboardLoading(false);
    }
  }, [todayDate]);

  useEffect(() => {
    if (!user) return;
    loadServicesAndSettings();
    loadDashboard();
  }, [user, refreshKey, loadServicesAndSettings, loadDashboard]);

  const triggerGlobalRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setActiveSection('dashboard');
  };

  const handleVisitSaved = (visit: VisitRecord, isEdit: boolean) => {
    notify(
      'success',
      isEdit
        ? `Entry #${visit.entry_number} (${visit.customer_name}) updated.`
        : `Entry #${visit.entry_number} saved for ${visit.customer_name}!`
    );
    setEntryModalState({ open: false, visit: null });
    setBookDate(visit.visit_date);
    triggerGlobalRefresh();
    if (!isEdit && activeSection === 'add-customer') {
      setActiveSection('daily-book');
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FDFBF7]">
        <div className="text-center space-y-2">
          <h1 className="font-display text-4xl font-bold text-[#2C2225]">SJ Aura</h1>
          <p className="text-xs uppercase tracking-[0.2em] text-[#B0883D] font-semibold">
            Loading Salon Register...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage
          onLoginSuccess={(loggedUser) => {
            setUser(loggedUser);
            notify('success', `Welcome back, ${loggedUser.displayName}!`);
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <Layout
        activeSection={activeSection}
        onNavigate={setActiveSection}
        onQuickAddCustomer={() =>
          setEntryModalState({
            open: true,
            visit: null,
            defaultDate: activeSection === 'daily-book' ? bookDate : todayDate,
          })
        }
        user={user}
        settings={settings}
        onLogout={handleLogout}
      >
        {activeSection === 'dashboard' && (
          <DashboardPage
            date={todayDate}
            summary={dashboardSummary}
            visits={todayVisits}
            expenses={todayExpenses}
            loading={dashboardLoading}
            onAddCustomer={() =>
              setEntryModalState({ open: true, visit: null, defaultDate: todayDate })
            }
            onNavigate={setActiveSection}
            onViewVisit={setViewingVisit}
          />
        )}

        {activeSection === 'add-customer' && (
          <AddCustomerPage
            services={services}
            onSaved={handleVisitSaved}
            onServicesUpdated={loadServicesAndSettings}
          />
        )}

        {activeSection === 'daily-book' && (
          <DailyEntryBookPage
            selectedDate={bookDate}
            onDateChange={setBookDate}
            refreshKey={refreshKey}
            settings={settings}
            onAddCustomerForDate={(date) =>
              setEntryModalState({ open: true, visit: null, defaultDate: date })
            }
            onViewVisit={setViewingVisit}
            onEditVisit={(visit) => setEntryModalState({ open: true, visit })}
            onVisitDeleted={triggerGlobalRefresh}
            notify={notify}
          />
        )}

        {activeSection === 'customer-history' && (
          <CustomerHistoryPage
            refreshKey={refreshKey}
            onViewVisit={setViewingVisit}
            notify={notify}
          />
        )}

        {activeSection === 'services' && (
          <ServicesPage
            services={services}
            onRefresh={loadServicesAndSettings}
            notify={notify}
          />
        )}

        {activeSection === 'expenses' && (
          <ExpensesPage
            refreshKey={refreshKey}
            onExpenseChanged={triggerGlobalRefresh}
            notify={notify}
          />
        )}

        {activeSection === 'reports' && (
          <ReportsPage refreshKey={refreshKey} notify={notify} />
        )}

        {activeSection === 'admin-panel' && user.role === 'owner' && (
          <AdminPanelPage
            currentUser={user}
            refreshKey={refreshKey}
            onViewVisit={setViewingVisit}
            notify={notify}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsPage
            user={user}
            onSettingsUpdated={setSettings}
            onUserUpdated={setUser}
            onDataChanged={triggerGlobalRefresh}
            notify={notify}
          />
        )}
      </Layout>

      {/* Quick Add / Edit Customer Entry Modal */}
      {entryModalState.open && (
        <div className="no-print fixed inset-0 z-50 flex items-start justify-center bg-black/45 backdrop-blur-[2px] p-4 overflow-y-auto">
          <div className="animate-fade-up bg-[#FDFBF7] rounded-3xl border border-[#DFC78B] shadow-2xl max-w-5xl w-full my-6 overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#FDF5F7] to-[#F8F1DE] border-b border-[#EDE0BD] flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#2C2225]">
                  {entryModalState.visit
                    ? `Edit Customer Entry #${entryModalState.visit.entry_number}`
                    : 'Add New Customer Entry'}
                </h3>
                <p className="text-xs text-[#6E5D62]">
                  {entryModalState.visit
                    ? 'Update services, discounts, or payment details without duplicating totals'
                    : 'Complete billing & register entry'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryModalState({ open: false, visit: null })}
                className="p-2 rounded-xl text-[#6E5D62] hover:bg-white/80 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 sm:p-6 max-h-[82vh] overflow-y-auto">
              <CustomerEntryForm
                services={services}
                initialVisit={entryModalState.visit}
                defaultDate={entryModalState.defaultDate}
                onSaved={handleVisitSaved}
                onCancel={() => setEntryModalState({ open: false, visit: null })}
                onServicesUpdated={loadServicesAndSettings}
              />
            </div>
          </div>
        </div>
      )}

      {/* View Entry / Receipt / Collect Balance Modal */}
      <VisitDetailModal
        visit={viewingVisit}
        settings={settings}
        onClose={() => setViewingVisit(null)}
        onEdit={(visit) => setEntryModalState({ open: true, visit })}
        onUpdated={(updated) => {
          setViewingVisit(updated);
          notify('success', `Payment recorded for Entry #${updated.entry_number}.`);
          triggerGlobalRefresh();
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;
