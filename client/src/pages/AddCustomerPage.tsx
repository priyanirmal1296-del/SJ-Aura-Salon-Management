import type { ServiceItem, VisitRecord } from '../types';
import { CustomerEntryForm } from '../components/CustomerEntryForm';

interface AddCustomerPageProps {
  services: ServiceItem[];
  onSaved: (visit: VisitRecord, isEdit: boolean) => void;
  onServicesUpdated: () => void;
}

export function AddCustomerPage({
  services,
  onSaved,
  onServicesUpdated,
}: AddCustomerPageProps) {
  return (
    <div className="space-y-4 animate-fade-up">
      <div className="bg-gradient-to-r from-[#FDF5F7] to-[#F8F1DE] rounded-3xl border border-[#DFC78B]/70 px-6 py-4">
        <h3 className="font-display text-2xl font-bold text-[#2C2225]">
          New Customer Billing &amp; Visit Entry
        </h3>
        <p className="text-xs text-[#5E4D52] mt-0.5">
          Select services, apply any discount, record payment status, and save directly to the SJ Aura register.
        </p>
      </div>

      <CustomerEntryForm
        services={services}
        onSaved={onSaved}
        onServicesUpdated={onServicesUpdated}
      />
    </div>
  );
}
