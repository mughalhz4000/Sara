import { useMemo, useState } from 'react';
import { Copy, Check, ShieldCheck } from 'lucide-react';
import {
  FIELD_LIMITS,
  type BillingPlan,
  type LanguageCode,
  type PaymentPlanId,
  type PaymentRecord,
  type PaymentStatus,
} from '../types';
import { createPaymentRecord } from '../lib/workspaceData';

interface BillingViewProps {
  uid: string;
  isAdmin: boolean;
  language: LanguageCode;
  jazzcashAccountTitle: string;
  jazzcashNumber: string;
  jazzcashIban: string;
  supportContact: string;
  billingPaused: boolean;
  plans: BillingPlan[];
  payments: PaymentRecord[];
  onOpenAdmin?: () => void;
}

const STATUS_STYLE: Record<PaymentStatus, string> = {
  pending: 'text-[#D97706] dark:text-[#FBBF24]',
  verified: 'text-[#16A34A] dark:text-[#4ADE80]',
  rejected: 'text-[#DC2626] dark:text-[#F87171]',
};

const STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pending',
  verified: 'Verified',
  rejected: 'Rejected',
};

function formatDate(ts: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

export function BillingView({
  uid,
  isAdmin,
  language,
  jazzcashAccountTitle,
  jazzcashNumber,
  jazzcashIban,
  supportContact,
  billingPaused,
  plans,
  payments,
  onOpenAdmin,
}: BillingViewProps) {
  const [copiedField, setCopiedField] = useState<'number' | 'iban' | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<PaymentPlanId>('growth');
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>('all');

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[1] || plans[0];

  const filteredPayments = useMemo(() => {
    if (statusFilter === 'all') return payments;
    return payments.filter((p) => p.status === statusFilter);
  }, [payments, statusFilter]);

  const totals = useMemo(() => {
    const verifiedPkr = payments
      .filter((p) => p.status === 'verified')
      .reduce((sum, p) => sum + p.amountPkr, 0);
    const pendingCount = payments.filter((p) => p.status === 'pending').length;
    return { verifiedPkr, pendingCount };
  }, [payments]);

  const handleCopy = async (value: string, field: 'number' | 'iban') => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (billingPaused) {
      setError('New payment submissions are temporarily paused by the admin.');
      return;
    }
    setError(null);
    setSubmitMsg(null);

    const cleanTid = transactionId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleanTid.length < 4) {
      setError('Please enter a valid JazzCash Transaction ID (at least 4 letters/digits).');
      return;
    }
    if (senderPhone.trim().length < 7) {
      setError('Please enter a valid sender mobile number (e.g. 03001234567).');
      return;
    }

    setSubmitting(true);
    try {
      await createPaymentRecord(uid, {
        planId: selectedPlan.id,
        planName: selectedPlan.name,
        amountPkr: selectedPlan.amountPkr,
        senderName: senderName.trim(),
        senderPhone: senderPhone.trim(),
        transactionId: cleanTid,
        note: note.trim() || undefined,
        language,
      });
      setSenderName('');
      setSenderPhone('');
      setTransactionId('');
      setNote('');
      setSubmitMsg('Payment TID submitted and marked pending for admin verification.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit payment record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6EC] dark:divide-[#1F2937] rtl:sm:divide-x-reverse">
        <div className="p-5">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {isAdmin ? 'Verified revenue (PKR)' : 'My verified payments (PKR)'}
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {totals.verifiedPkr.toLocaleString()}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {isAdmin ? 'Pending verifications' : 'My pending submissions'}
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {totals.pendingCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Receiving method
          </div>
          <div className="mt-1.5 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
            {jazzcashNumber ? `JazzCash · ${jazzcashNumber}` : 'Not configured yet'}
          </div>
        </div>
      </section>

      {/* Receiving Account Card (Read-only; managed in Admin page) */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              JazzCash receiving account
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Send your plan payment to this JazzCash account, then submit your Transaction ID (TID) below. Never share card numbers, CVV, expiry date, or PIN.
            </p>
          </div>
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E40AF] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 rounded-lg hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/40 transition-colors cursor-pointer shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Edit in Admin</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-3.5 rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120]">
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">Account title</div>
            <div className="mt-1 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {jazzcashAccountTitle || '—'}
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120]">
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">JazzCash mobile number</div>
            <div className="mt-1 font-mono text-sm font-medium tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
              {jazzcashNumber || '—'}
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120]">
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">JazzCash IBAN</div>
            <div className="mt-1 font-mono text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
              {jazzcashIban || 'Not provided'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {jazzcashNumber && (
              <button
                type="button"
                onClick={() => handleCopy(jazzcashNumber, 'number')}
                className="inline-flex items-center gap-1.5 text-[#1E40AF] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                {copiedField === 'number' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedField === 'number' ? 'Number copied' : 'Copy number'}</span>
              </button>
            )}
            {jazzcashIban && (
              <button
                type="button"
                onClick={() => handleCopy(jazzcashIban, 'iban')}
                className="inline-flex items-center gap-1.5 text-[#1E40AF] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                {copiedField === 'iban' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedField === 'iban' ? 'IBAN copied' : 'Copy IBAN'}</span>
              </button>
            )}
          </div>
          {supportContact && (
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              Need help? Contact: <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{supportContact}</span>
            </span>
          )}
        </div>
      </section>

      {/* Plans + Submit TID */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Select plan
          </h2>
          <div className="space-y-3">
            {plans.map((plan) => {
              const selected = plan.id === selectedPlan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`w-full text-start p-5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                    selected
                      ? 'bg-[#EFF6FF]/70 dark:bg-[#1E3A8A]/25 border-[#1E40AF] dark:border-[#60A5FA]'
                      : 'bg-white dark:bg-[#111827] border-[#E2E6EC] dark:border-[#1F2937] hover:border-[#94A3B8]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {plan.name}
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                      PKR {plan.amountPkr.toLocaleString()}
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {plan.audience} · {plan.cadence}
                  </div>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {plan.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
          <div className="space-y-1 pb-4 border-b border-[#E2E6EC] dark:border-[#1F2937]">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Submit JazzCash Transaction ID (TID)
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              Send PKR {selectedPlan.amountPkr.toLocaleString()} for the {selectedPlan.name} plan
              {jazzcashNumber ? ` to ${jazzcashNumber}${jazzcashAccountTitle ? ` (${jazzcashAccountTitle})` : ''}` : ''}, then log the TID below for verification.
            </p>
          </div>

          {billingPaused && (
            <div className="px-4 py-3 rounded-lg border border-[#FDE68A] dark:border-[#92400E] bg-[#FFFBEB] dark:bg-[#78350F]/25 text-xs font-medium text-[#92400E] dark:text-[#FCD34D]">
              New payment submissions are temporarily paused by the admin. Please check back soon.
            </div>
          )}

          <form onSubmit={handleSubmitPayment} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                  Sender name
                </label>
                <input
                  required
                  disabled={billingPaused}
                  maxLength={FIELD_LIMITS.senderName}
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Name on JazzCash account"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                  Sender mobile number
                </label>
                <input
                  required
                  disabled={billingPaused}
                  type="tel"
                  maxLength={FIELD_LIMITS.senderPhone}
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                JazzCash Transaction ID (TID)
              </label>
              <input
                required
                disabled={billingPaused}
                maxLength={FIELD_LIMITS.transactionId}
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="e.g. 012345678901"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                Note (optional)
              </label>
              <textarea
                rows={2}
                disabled={billingPaused}
                maxLength={FIELD_LIMITS.paymentNote}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Any reference detail for this payment..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] disabled:opacity-60"
              />
            </div>

            {submitMsg && <p className="text-xs text-[#16A34A] dark:text-[#4ADE80]">{submitMsg}</p>}
            {error && <p className="text-xs text-[#DC2626] dark:text-[#F87171]">{error}</p>}

            <button
              type="submit"
              disabled={submitting || billingPaused}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting...' : `Submit PKR ${selectedPlan.amountPkr.toLocaleString()} payment`}
            </button>
          </form>
        </div>
      </section>

      {/* Submissions Table */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6EC] dark:border-[#1F2937] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {isAdmin ? 'Recent payment submissions' : 'My payment submissions'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              {isAdmin
                ? 'Open the Admin page to verify, reject, or delete customer payments.'
                : 'Track the verification status of your submitted JazzCash Transaction IDs.'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#E2E6EC]/70 dark:bg-[#1E293B] rounded-lg">
            {(['all', 'pending', 'verified', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                    : 'text-[#475569] dark:text-[#94A3B8]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredPayments.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
            No payment submissions yet. Submitted JazzCash Transaction IDs will appear here for verification.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E6EC] dark:border-[#1F2937] text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  <th className="px-6 py-3 text-start font-medium">Sender</th>
                  <th className="px-4 py-3 text-start font-medium">TID</th>
                  <th className="px-4 py-3 text-start font-medium">Plan</th>
                  <th className="px-4 py-3 text-end font-medium">Amount</th>
                  <th className="px-4 py-3 text-start font-medium">Status</th>
                  <th className="px-6 py-3 text-start font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6EC] dark:divide-[#1F2937]">
                {filteredPayments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-[#F8F9FB] dark:hover:bg-[#1E293B]/30">
                    <td className="px-6 py-3 whitespace-nowrap">
                      <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{pay.senderName}</div>
                      <div className="font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                        {pay.senderPhone}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                      {pay.transactionId}
                    </td>
                    <td className="px-4 py-3 text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                      {pay.planName}
                    </td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                      PKR {pay.amountPkr.toLocaleString()}
                    </td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${STATUS_STYLE[pay.status]}`}>
                      {STATUS_LABEL[pay.status]}
                    </td>
                    <td className="px-6 py-3 font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                      {formatDate(pay.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

