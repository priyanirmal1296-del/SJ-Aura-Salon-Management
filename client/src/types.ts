export type NavSection =
  | 'dashboard'
  | 'add-customer'
  | 'daily-book'
  | 'customer-history'
  | 'services'
  | 'expenses'
  | 'reports'
  | 'admin-panel'
  | 'settings';

export interface AdminUserItem {
  id: number;
  username: string;
  displayName: string;
  role: 'owner' | 'staff';
  created_at: string;
}

export interface AdminPaymentAuditItem extends PaymentRecord {
  entry_number: number | null;
  customer_name: string;
  customer_mobile: string;
}

export interface AdminOverviewResponse {
  totals: {
    totalRevenueReceived: number;
    totalSales: number;
    totalExpenses: number;
    netProfit: number;
    totalPendingAmount: number;
    pendingVisitCount: number;
    totalVisits: number;
    totalCustomers: number;
    totalServices: number;
    activeServices: number;
    totalUsers: number;
  };
  collections: {
    users: number;
    services: number;
    customers: number;
    visits: number;
    visit_services: number;
    payments: number;
    expenses: number;
  };
  databaseEngine: string;
  users: AdminUserItem[];
  pendingVisits: VisitRecord[];
  recentPayments: AdminPaymentAuditItem[];
}

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: string;
}

export interface SalonSettings {
  id: number;
  salon_name: string;
  tagline: string;
  phone: string;
  address: string;
  gst_number: string;
  currency_symbol: string;
  sample_initialized: number;
}

export interface ServiceItem {
  id: number;
  name: string;
  category: string;
  price: number;
  is_active: number;
  is_sample: number;
}

export interface VisitServiceLine {
  id?: number;
  visit_id?: number;
  service_id: number | null;
  service_name: string;
  price: number;
  quantity: number;
}

export interface PaymentRecord {
  id: number;
  visit_id: number;
  amount: number;
  payment_method: 'Cash' | 'UPI' | 'Card';
  payment_date: string;
  note: string;
  created_at: string;
}

export interface VisitRecord {
  id: number;
  entry_number: number;
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  visit_date: string;
  visit_time: string;
  subtotal: number;
  discount: number;
  final_amount: number;
  payment_method: 'Cash' | 'UPI' | 'Card';
  payment_status: 'Paid' | 'Partially Paid' | 'Unpaid';
  amount_received: number;
  remaining_balance: number;
  notes: string;
  is_sample: number;
  created_at: string;
  services: VisitServiceLine[];
  payments: PaymentRecord[];
}

export interface DailySummaryMetrics {
  totalCustomers: number;
  totalGrossSales: number;
  totalDiscounts: number;
  totalSales: number;
  totalCashReceived: number;
  totalUpiReceived: number;
  totalCardReceived: number;
  totalAmountReceived: number;
  totalPending: number;
  totalExpenses: number;
  netProfit: number;
}

export interface ExpenseRecord {
  id: number;
  title: string;
  amount: number;
  expense_date: string;
  category: string;
  description: string;
  is_sample: number;
  created_at: string;
}

export interface CustomerSummary {
  id: number;
  name: string;
  mobile: string;
  notes: string;
  visitCount: number;
  totalBilled: number;
  totalSpent: number;
  totalPending: number;
  lastVisitDate: string | null;
}

export interface CustomerHistoryResponse {
  customer: {
    id: number;
    name: string;
    mobile: string;
    notes: string;
  };
  stats: {
    totalVisits: number;
    totalBilled: number;
    totalSpent: number;
    totalPending: number;
    lastVisitDate: string | null;
    favoriteServices: { name: string; count: number }[];
  };
  visits: VisitRecord[];
}
