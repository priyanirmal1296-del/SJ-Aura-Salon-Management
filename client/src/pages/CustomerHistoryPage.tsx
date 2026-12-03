import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  User,
  Phone,
  Calendar,
  IndianRupee,
  Sparkles,
  Eye,
  Clock,
} from 'lucide-react';
import type {
  CustomerHistoryResponse,
  CustomerSummary,
  VisitRecord,
} from '../types';
import { apiFetch } from '../lib/api';
import { formatIndianDate, formatINR, formatTime12h } from '../lib/format';

interface CustomerHistoryPageProps {
  refreshKey: number;
  onViewVisit: (visit: VisitRecord) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function CustomerHistoryPage({
  refreshKey,
  onViewVisit,
  notify,
}: CustomerHistoryPageProps) {
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [history, setHistory] = useState<CustomerHistoryResponse | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoadingList(true);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiFetch<{ customers: CustomerSummary[] }>(`/api/customers${q}`);
      setCustomers(res.customers);
      if (res.customers.length > 0) {
        setSelectedId((prev) =>
          prev && res.customers.some((c) => c.id === prev) ? prev : res.customers[0].id
        );
      } else {
        setSelectedId(null);
        setHistory(null);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load customers.');
    } finally {
      setLoadingList(false);
    }
  }, [search, notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCustomers();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadCustomers, refreshKey]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoadingHistory(true);
    apiFetch<CustomerHistoryResponse>(`/api/customers/${selectedId}/history`)
      .then((res) => {
        if (!cancelled) setHistory(res);
      })
      .catch((err) => {
        if (!cancelled) notify('error', err instanceof Error ? err.message : 'Failed to load history.');
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, refreshKey, notify]);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Search Header */}
      <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#2C2225]">
              Customer Visit History
            </h3>
            <p className="text-xs text-[#6E5D62]">
              Search by customer name or mobile number to view past visits, services, bills &amp; total spent
            </p>
          </div>
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name or mobile number..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Customer Directory List */}
        <div className="lg:col-span-4 bg-white rounded-3xl border border-[#EDE0BD]/80 shadow-sm overflow-hidden flex flex-col max-h-[700px]">
          <div className="px-5 py-4 border-b border-[#EDE0BD]/60 bg-[#FAF5EE]/60">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6E5D62]">
              Customers ({customers.length})
            </p>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-[#EDE0BD]/50">
            {loadingList ? (
              <div className="p-6 text-center text-xs text-[#6E5D62]">Searching customers...</div>
            ) : customers.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6E5D62]">
                No matching customers found.
              </div>
            ) : (
              customers.map((c) => {
                const active = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#F8E8EE] to-[#F8F1DE]/70'
                        : 'hover:bg-[#FDFBF7]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#2C2225] truncate">{c.name}</p>
                        <p className="text-xs text-[#6E5D62] tabular-nums mt-0.5">
                          {c.mobile || 'No mobile'}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#EDE0BD] text-[11px] font-semibold text-[#B0883D] shrink-0">
                        {c.visitCount} visit{c.visitCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#6E5D62]">
                      <span>Last: {formatIndianDate(c.lastVisitDate)}</span>
                      <span className="font-bold text-[#2C2225] tabular-nums">
                        Spent {formatINR(c.totalSpent)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Customer Details & Visits */}
        <div className="lg:col-span-8 space-y-5">
          {loadingHistory ? (
            <div className="bg-white rounded-3xl border border-[#EDE0BD] p-12 text-center text-sm text-[#6E5D62]">
              Loading customer history...
            </div>
          ) : !history ? (
            <div className="bg-white rounded-3xl border border-[#EDE0BD] p-12 text-center text-sm text-[#6E5D62]">
              Select a customer from the list to view their visit history.
            </div>
          ) : (
            <>
              {/* Profile & Lifetime Summary */}
              <div className="bg-gradient-to-br from-white via-[#FDF5F7] to-[#F8F1DE] rounded-3xl border border-[#DFC78B] p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-white border border-[#DFC78B] flex items-center justify-center text-[#B95D7C]">
                      <User className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-display text-3xl font-bold text-[#2C2225]">
                        {history.customer.name}
                      </h3>
                      <p className="flex items-center gap-1.5 text-xs text-[#5E4D52] tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[#B0883D]" />
                        <span>{history.customer.mobile || 'No mobile recorded'}</span>
                      </p>
                    </div>
                  </div>

                  {history.stats.totalPending > 0 && (
                    <div className="px-4 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-right">
                      <p className="text-[10px] uppercase tracking-wider font-bold text-rose-700">
                        Total Pending Balance
                      </p>
                      <p className="text-lg font-bold text-rose-800 tabular-nums">
                        {formatINR(history.stats.totalPending)}
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white/90 rounded-2xl border border-[#EDE0BD] p-3.5">
                    <p className="text-[11px] font-semibold text-[#6E5D62]">Total Visits</p>
                    <p className="font-display text-2xl font-bold text-[#2C2225] mt-0.5 tabular-nums">
                      {history.stats.totalVisits}
                    </p>
                  </div>
                  <div className="bg-white/90 rounded-2xl border border-[#EDE0BD] p-3.5">
                    <p className="text-[11px] font-semibold text-[#6E5D62]">Total Amount Spent</p>
                    <p className="font-display text-2xl font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {formatINR(history.stats.totalSpent)}
                    </p>
                  </div>
                  <div className="bg-white/90 rounded-2xl border border-[#EDE0BD] p-3.5">
                    <p className="text-[11px] font-semibold text-[#6E5D62]">Total Billed</p>
                    <p className="font-display text-2xl font-bold text-[#2C2225] mt-0.5 tabular-nums">
                      {formatINR(history.stats.totalBilled)}
                    </p>
                  </div>
                  <div className="bg-white/90 rounded-2xl border border-[#EDE0BD] p-3.5">
                    <p className="text-[11px] font-semibold text-[#6E5D62]">Last Visit Date</p>
                    <p className="font-display text-2xl font-bold text-[#B0883D] mt-0.5">
                      {formatIndianDate(history.stats.lastVisitDate)}
                    </p>
                  </div>
                </div>

                {history.stats.favoriteServices.length > 0 && (
                  <div>
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-[#6E5D62] mb-2 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#B0883D]" />
                      <span>Frequently Taken Services</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {history.stats.favoriteServices.map((s) => (
                        <span
                          key={s.name}
                          className="px-3 py-1 rounded-full bg-white border border-[#DFC78B] text-xs font-medium text-[#2C2225]"
                        >
                          {s.name} <span className="text-[#B0883D] font-bold">×{s.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Previous Visits Timeline */}
              <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm space-y-4">
                <h4 className="font-display text-2xl font-bold text-[#2C2225]">
                  Previous Visits &amp; Bills ({history.visits.length})
                </h4>

                {history.visits.length === 0 ? (
                  <p className="text-sm text-[#6E5D62]">No visits recorded for this customer yet.</p>
                ) : (
                  <div className="space-y-3">
                    {history.visits.map((v) => (
                      <div
                        key={v.id}
                        className="rounded-2xl border border-[#EDE0BD]/80 bg-[#FDFBF7] p-4 hover:bg-white transition-colors"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-[#B0883D] tabular-nums">
                                Entry #{v.entry_number}
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2C2225]">
                                <Calendar className="w-3.5 h-3.5 text-[#B95D7C]" />
                                {formatIndianDate(v.visit_date)}
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs text-[#6E5D62]">
                                <Clock className="w-3.5 h-3.5" />
                                {formatTime12h(v.visit_time)}
                              </span>
                            </div>

                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {v.services.map((s, idx) => (
                                <span
                                  key={idx}
                                  className="px-2.5 py-0.5 rounded-full bg-white border border-[#F2D4DE] text-xs text-[#2C2225]"
                                >
                                  {s.service_name} ({formatINR(s.price)})
                                </span>
                              ))}
                            </div>
                            {v.notes && (
                              <p className="mt-2 text-xs text-[#6E5D62] italic">Note: {v.notes}</p>
                            )}
                          </div>

                          <div className="text-right space-y-1">
                            <p className="flex items-center justify-end gap-1 text-base font-bold text-[#2C2225] tabular-nums">
                              <IndianRupee className="w-3.5 h-3.5 text-[#B0883D]" />
                              <span>{formatINR(v.final_amount).replace('₹', '')}</span>
                            </p>
                            <p className="text-xs text-[#5E4D52]">
                              Paid {formatINR(v.amount_received)} ({v.payment_method})
                            </p>
                            {v.remaining_balance > 0 && (
                              <p className="text-xs font-bold text-rose-700 tabular-nums">
                                Pending {formatINR(v.remaining_balance)}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => onViewVisit(v)}
                              className="mt-1 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#F8E8EE] text-[#9C4362] text-xs font-semibold hover:bg-[#F2D4DE] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Bill</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
