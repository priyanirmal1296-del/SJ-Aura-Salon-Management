import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Sparkles,
  User,
  Phone,
  Calendar,
  Clock,
  IndianRupee,
  CreditCard,
  Smartphone,
  Banknote,
  FileText,
  X,
} from 'lucide-react';
import type { CustomerSummary, ServiceItem, VisitRecord } from '../types';
import { apiFetch } from '../lib/api';
import {
  formatIndianDate,
  formatINR,
  getLocalCurrentTime,
  getLocalTodayISO,
} from '../lib/format';

export interface SelectedLineItem {
  key: string;
  serviceId: number | null;
  serviceName: string;
  price: number;
  quantity: number;
  saveToCatalog?: boolean;
  category?: string;
}

interface CustomerEntryFormProps {
  services: ServiceItem[];
  initialVisit?: VisitRecord | null;
  defaultDate?: string;
  onSaved: (visit: VisitRecord, isEdit: boolean) => void;
  onCancel?: () => void;
  onServicesUpdated?: () => void;
}

export function CustomerEntryForm({
  services,
  initialVisit = null,
  defaultDate,
  onSaved,
  onCancel,
  onServicesUpdated,
}: CustomerEntryFormProps) {
  const isEdit = Boolean(initialVisit);

  const [customerName, setCustomerName] = useState(initialVisit?.customer_name || '');
  const [customerMobile, setCustomerMobile] = useState(initialVisit?.customer_mobile || '');
  const [visitDate, setVisitDate] = useState(
    initialVisit?.visit_date || defaultDate || getLocalTodayISO()
  );
  const [visitTime, setVisitTime] = useState(
    initialVisit?.visit_time || getLocalCurrentTime()
  );
  const [selectedLines, setSelectedLines] = useState<SelectedLineItem[]>(() => {
    if (!initialVisit?.services) return [];
    return initialVisit.services.map((s, idx) => ({
      key: `${s.service_id ?? 'custom'}-${idx}-${Date.now()}`,
      serviceId: s.service_id,
      serviceName: s.service_name,
      price: Number(s.price),
      quantity: Number(s.quantity || 1),
    }));
  });

  const [discount, setDiscount] = useState<string>(
    initialVisit ? String(initialVisit.discount || 0) : '0'
  );
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'UPI' | 'Card'>(
    initialVisit?.payment_method || 'Cash'
  );
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Partially Paid' | 'Unpaid'>(
    initialVisit?.payment_status || 'Paid'
  );
  const [amountReceivedInput, setAmountReceivedInput] = useState<string>(
    initialVisit ? String(initialVisit.amount_received) : ''
  );
  const [notes, setNotes] = useState(initialVisit?.notes || '');

  // Custom inline service builder
  const [showCustomBox, setShowCustomBox] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [saveCustomToCatalog, setSaveCustomToCatalog] = useState(true);
  const [serviceFilter, setServiceFilter] = useState('');

  // Returning customer suggestions
  const [suggestions, setSuggestions] = useState<CustomerSummary[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const activeServices = useMemo(
    () => services.filter((s) => s.is_active === 1),
    [services]
  );

  const filteredCatalog = useMemo(() => {
    const q = serviceFilter.trim().toLowerCase();
    if (!q) return activeServices;
    return activeServices.filter(
      (s) => s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
    );
  }, [activeServices, serviceFilter]);

  // Customer lookup on mobile or name typing (only in new entry mode)
  useEffect(() => {
    if (isEdit) return;
    const query = (customerMobile.trim() || customerName.trim());
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ customers: CustomerSummary[] }>(
          `/api/customers?search=${encodeURIComponent(query)}`
        );
        setSuggestions(res.customers.slice(0, 5));
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [customerMobile, customerName, isEdit]);

  const subtotal = useMemo(() => {
    return selectedLines.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
      0
    );
  }, [selectedLines]);

  const discountNum = useMemo(() => {
    const parsed = Number(discount || 0);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(parsed, subtotal);
  }, [discount, subtotal]);

  const finalBill = useMemo(() => Math.max(0, subtotal - discountNum), [subtotal, discountNum]);

  const computedReceived = useMemo(() => {
    if (paymentStatus === 'Paid') return finalBill;
    if (paymentStatus === 'Unpaid') return 0;
    const parsed = Number(amountReceivedInput || 0);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(parsed, finalBill);
  }, [paymentStatus, amountReceivedInput, finalBill]);

  const remainingBalance = useMemo(
    () => Math.max(0, finalBill - computedReceived),
    [finalBill, computedReceived]
  );

  const toggleCatalogService = (svc: ServiceItem) => {
    const existingIdx = selectedLines.findIndex((l) => l.serviceId === svc.id);
    if (existingIdx >= 0) {
      setSelectedLines((prev) => prev.filter((_, idx) => idx !== existingIdx));
    } else {
      setSelectedLines((prev) => [
        ...prev,
        {
          key: `${svc.id}-${Date.now()}-${Math.random()}`,
          serviceId: svc.id,
          serviceName: svc.name,
          price: Number(svc.price),
          quantity: 1,
        },
      ]);
    }
  };

  const handleAddCustomService = () => {
    const name = customName.trim();
    const price = Number(customPrice);
    if (!name) {
      setError('Please enter a name for the custom service.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setError('Please enter a valid price (₹) for the custom service.');
      return;
    }

    setError('');
    setSelectedLines((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random()}`,
        serviceId: null,
        serviceName: name,
        price,
        quantity: 1,
        saveToCatalog: saveCustomToCatalog,
        category: 'Other',
      },
    ]);
    setCustomName('');
    setCustomPrice('');
    setShowCustomBox(false);
  };

  const updateLine = (key: string, patch: Partial<SelectedLineItem>) => {
    setSelectedLines((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item))
    );
  };

  const removeLine = (key: string) => {
    setSelectedLines((prev) => prev.filter((item) => item.key !== key));
  };

  const handleStatusChange = (status: 'Paid' | 'Partially Paid' | 'Unpaid') => {
    setPaymentStatus(status);
    if (status === 'Paid') {
      setAmountReceivedInput(String(finalBill));
    } else if (status === 'Unpaid') {
      setAmountReceivedInput('0');
    } else if (!amountReceivedInput || Number(amountReceivedInput) >= finalBill) {
      setAmountReceivedInput('');
    }
  };

  const handlePickSuggestion = (cust: CustomerSummary) => {
    setCustomerName(cust.name);
    setCustomerMobile(cust.mobile);
    setShowSuggestions(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!customerName.trim()) {
      setError('Please enter the customer name.');
      return;
    }
    if (selectedLines.length === 0) {
      setError('Please select at least one service.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerName: customerName.trim(),
        customerMobile: customerMobile.trim(),
        visitDate,
        visitTime,
        services: selectedLines.map((l) => ({
          serviceId: l.serviceId,
          serviceName: l.serviceName,
          price: Number(l.price),
          quantity: Number(l.quantity || 1),
          saveToCatalog: Boolean(l.saveToCatalog),
          category: l.category || 'Other',
        })),
        discount: discountNum,
        paymentMethod,
        paymentStatus,
        amountReceived: computedReceived,
        notes: notes.trim(),
      };

      const res = isEdit && initialVisit
        ? await apiFetch<{ visit: VisitRecord }>(`/api/visits/${initialVisit.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ visit: VisitRecord }>('/api/visits', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (selectedLines.some((l) => l.saveToCatalog) && onServicesUpdated) {
        onServicesUpdated();
      }
      onSaved(res.visit, isEdit);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer entry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800 font-medium">
          {error}
        </div>
      )}

      {/* Customer Details & Visit Date/Time */}
      <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-xl bg-[#F8E8EE] text-[#B95D7C] flex items-center justify-center">
            <User className="w-4 h-4" />
          </div>
          <h3 className="font-display text-xl font-semibold text-[#2C2225]">
            Customer & Visit Details
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 relative">
          <div className="relative lg:col-span-1">
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Customer Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={customerName}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="e.g., Priya Sharma"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white transition-all"
              />
            </div>
          </div>

          <div className="relative lg:col-span-1">
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Mobile Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={customerMobile}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setCustomerMobile(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="10-digit mobile"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Visit Date <span className="text-[#B0883D]">({formatIndianDate(visitDate)})</span>
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                required
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Visit Time
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="time"
                required
                value={visitTime}
                onChange={(e) => setVisitTime(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white transition-all"
              />
            </div>
          </div>

          {/* Returning Customer Autocomplete Dropdown */}
          {showSuggestions && suggestions.length > 0 && !isEdit && (
            <div className="md:col-span-2 bg-white border border-[#DFC78B] rounded-2xl shadow-lg p-2 space-y-1">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B0883D]">
                  Returning Customers Found
                </span>
                <button
                  type="button"
                  onClick={() => setShowSuggestions(false)}
                  className="text-xs text-[#6E5D62] hover:text-[#2C2225]"
                >
                  Close
                </button>
              </div>
              {suggestions.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handlePickSuggestion(c)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#FDF5F7] text-left transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#2C2225]">{c.name}</p>
                    <p className="text-xs text-[#6E5D62]">{c.mobile || 'No mobile'}</p>
                  </div>
                  <span className="text-xs font-medium text-[#B95D7C]">
                    {c.visitCount} visit{c.visitCount === 1 ? '' : 's'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Select Services */}
      <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F8F1DE] text-[#B0883D] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-[#2C2225]">
                Select Services
              </h3>
              <p className="text-xs text-[#6E5D62]">
                Tap one or multiple services, or add a custom service below
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              placeholder="Filter services..."
              className="px-3.5 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-xs focus:outline-none focus:ring-2 focus:ring-[#E5B2C3]"
            />
            <button
              type="button"
              onClick={() => setShowCustomBox((v) => !v)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8E8EE] hover:bg-[#F2D4DE] text-[#9C4362] text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Custom Service</span>
            </button>
          </div>
        </div>

        {/* Inline Custom Service Creator */}
        {showCustomBox && (
          <div className="mb-5 p-4 rounded-2xl bg-[#FDF5F7] border border-[#E5B2C3] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#9C4362]">
                Add Custom Service
              </span>
              <button
                type="button"
                onClick={() => setShowCustomBox(false)}
                className="text-[#6E5D62] hover:text-[#2C2225]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Service name (e.g., Bridal Glow Facial)"
                className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-[#EDE0BD] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3]"
              />
              <input
                type="number"
                min="0"
                step="1"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="Price (₹)"
                className="px-3.5 py-2 rounded-xl border border-[#EDE0BD] bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5B2C3]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#5E4D52] cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveCustomToCatalog}
                  onChange={(e) => setSaveCustomToCatalog(e.target.checked)}
                  className="rounded border-[#DFC78B] text-[#B95D7C] focus:ring-[#E5B2C3]"
                />
                <span>Save this service permanently to Services & Prices</span>
              </label>
              <button
                type="button"
                onClick={handleAddCustomService}
                className="px-4 py-2 rounded-xl bg-[#B95D7C] hover:bg-[#9C4362] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Add to Bill
              </button>
            </div>
          </div>
        )}

        {/* Service Chips Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
          {filteredCatalog.map((svc) => {
            const isSelected = selectedLines.some((l) => l.serviceId === svc.id);
            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => toggleCatalogService(svc)}
                className={`group flex flex-col justify-between p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-br from-[#F8E8EE] to-[#F8F1DE] border-[#C9A45C] shadow-sm'
                    : 'bg-[#FDFBF7] border-[#EDE0BD]/80 hover:border-[#DFC78B] hover:bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-xs font-semibold text-[#2C2225] leading-snug">
                    {svc.name}
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#B95D7C] text-white'
                        : 'border border-[#DFC78B] bg-white'
                    }`}
                  >
                    {isSelected && <Check className="w-2.5 h-2.5" />}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-[#8C767D]">
                    {svc.category}
                  </span>
                  <span className="text-xs font-bold text-[#B0883D] tabular-nums">
                    {formatINR(svc.price)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Services Breakdown */}
        {selectedLines.length > 0 && (
          <div className="mt-5 pt-5 border-t border-[#EDE0BD]/70">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6E5D62] mb-3">
              Selected Services ({selectedLines.length}) — Editable Prices
            </h4>
            <div className="space-y-2">
              {selectedLines.map((line) => (
                <div
                  key={line.key}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#FDFBF7] border border-[#EDE0BD]/70"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#2C2225] truncate">
                      {line.serviceName}
                    </p>
                    {line.saveToCatalog && (
                      <span className="text-[10px] text-[#B95D7C] font-medium">
                        Custom • will also be saved to catalog
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-[#6E5D62]">Qty</span>
                      <input
                        type="number"
                        min="1"
                        value={line.quantity}
                        onChange={(e) =>
                          updateLine(line.key, {
                            quantity: Math.max(1, Number(e.target.value || 1)),
                          })
                        }
                        className="w-14 px-2 py-1 rounded-lg border border-[#EDE0BD] bg-white text-xs text-center tabular-nums"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-[#6E5D62]">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={line.price}
                        onChange={(e) =>
                          updateLine(line.key, {
                            price: Math.max(0, Number(e.target.value || 0)),
                          })
                        }
                        className="w-24 px-2.5 py-1 rounded-lg border border-[#EDE0BD] bg-white text-sm font-semibold text-right tabular-nums"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(line.key)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Remove service"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Billing & Payment Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F8E8EE] text-[#B95D7C] flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
            <h3 className="font-display text-xl font-semibold text-[#2C2225]">
              Payment & Notes
            </h3>
          </div>

          {/* Payment Method */}
          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-2">
              Payment Method
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { value: 'Cash', icon: Banknote },
                  { value: 'UPI', icon: Smartphone },
                  { value: 'Card', icon: CreditCard },
                ] as const
              ).map(({ value, icon: Icon }) => {
                const active = paymentMethod === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPaymentMethod(value)}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#F8E8EE] to-[#F8F1DE] border-[#C9A45C] text-[#2C2225] shadow-sm'
                        : 'bg-[#FDFBF7] border-[#EDE0BD] text-[#5E4D52] hover:bg-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#B0883D]" />
                    <span>{value}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Status */}
          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-2">
              Payment Status
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(['Paid', 'Partially Paid', 'Unpaid'] as const).map((status) => {
                const active = paymentStatus === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => handleStatusChange(status)}
                    className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      active
                        ? status === 'Paid'
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                          : status === 'Partially Paid'
                            ? 'bg-amber-50 border-amber-400 text-amber-800'
                            : 'bg-rose-50 border-rose-400 text-rose-800'
                        : 'bg-[#FDFBF7] border-[#EDE0BD] text-[#5E4D52] hover:bg-white'
                    }`}
                  >
                    {status}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Discount & Amount Received */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
                Discount (₹)
              </label>
              <input
                type="number"
                min="0"
                max={subtotal}
                step="1"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
                Amount Received (₹)
              </label>
              <input
                type="number"
                min="0"
                max={finalBill}
                step="1"
                disabled={paymentStatus !== 'Partially Paid'}
                value={
                  paymentStatus === 'Paid'
                    ? finalBill
                    : paymentStatus === 'Unpaid'
                      ? 0
                      : amountReceivedInput
                }
                onChange={(e) => setAmountReceivedInput(e.target.value)}
                placeholder="Enter received ₹"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white disabled:opacity-75 disabled:bg-[#FAF5EE]"
              />
            </div>
          </div>

          {/* Additional Notes */}
          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Additional Notes
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-3" />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Stylist preference, product notes, or follow-up reminder..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* Live Bill Calculation Summary Card */}
        <div className="lg:col-span-5 bg-gradient-to-br from-white via-[#FDF5F7] to-[#F8F1DE] rounded-3xl border border-[#DFC78B] p-5 sm:p-6 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#B0883D] font-semibold">
              Live Bill Summary
            </p>
            <h3 className="font-display text-2xl font-bold text-[#2C2225] mt-0.5">
              {customerName.trim() || 'Guest Customer'}
            </h3>

            <div className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between text-[#5E4D52]">
                <span>Services Subtotal ({selectedLines.length})</span>
                <span className="font-semibold text-[#2C2225] tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5E4D52]">
                <span>Discount</span>
                <span className="font-semibold text-rose-700 tabular-nums">
                  -{formatINR(discountNum)}
                </span>
              </div>
              <div className="pt-3 border-t border-[#DFC78B]/70 flex items-center justify-between">
                <span className="font-semibold text-[#2C2225] text-base">Final Bill Amount</span>
                <span className="font-display text-3xl font-bold text-[#2C2225] tabular-nums">
                  {formatINR(finalBill)}
                </span>
              </div>
              <div className="pt-2 flex items-center justify-between text-[#5E4D52]">
                <span>Amount Received ({paymentMethod})</span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {formatINR(computedReceived)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5E4D52]">
                <span>Remaining Balance</span>
                <span
                  className={`font-bold tabular-nums ${
                    remainingBalance > 0 ? 'text-rose-700' : 'text-[#5E4D52]'
                  }`}
                >
                  {formatINR(remainingBalance)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#DFC78B]/50 flex flex-col sm:flex-row gap-3">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="sm:w-1/3 py-3 px-4 rounded-xl bg-white border border-[#EDE0BD] text-sm font-semibold text-[#5E4D52] hover:bg-[#FAF5EE] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-sm font-semibold shadow-md shadow-[#E5B2C3]/50 hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
            >
              {submitting
                ? 'Saving Entry...'
                : isEdit
                  ? 'Update Customer Entry'
                  : 'Save Customer Entry'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
