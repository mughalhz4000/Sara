import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Trash2, Copy, Check } from 'lucide-react';
import {
  FIELD_LIMITS,
  type BillingPlan,
  type LanguageCode,
  type PaymentRecord,
  type PaymentStatus,
} from '../types';
import {
  removePaymentRecord,
  saveGlobalBillingConfig,
  saveGlobalSiteConfig,
  updatePaymentStatus,
} from '../lib/workspaceData';

interface AdminViewProps {
  uid: string;
  language: LanguageCode;
  brandName: string;
  announcementEnabled: boolean;
  announcementText: string;
  supportContact: string;
  billingPaused: boolean;
  jazzcashAccountTitle: string;
  jazzcashNumber: string;
  jazzcashIban: string;
  plans: BillingPlan[];
  payments: PaymentRecord[];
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

export function AdminView({
  uid,
  language,
  brandName,
  announcementEnabled,
  announcementText,
  supportContact,
  billingPaused,
  jazzcashAccountTitle,
  jazzcashNumber,
  jazzcashIban,
  plans,
  payments,
}: AdminViewProps) {
  // Global app settings state
  const [draftBrand, setDraftBrand] = useState(brandName);
  const [draftAnnEnabled, setDraftAnnEnabled] = useState(announcementEnabled);
  const [draftAnnText, setDraftAnnText] = useState(announcementText);
  const [draftSupportContact, setDraftSupportContact] = useState(supportContact);
  const [draftBillingPaused, setDraftBillingPaused] = useState(billingPaused);
  const [savingSite, setSavingSite] = useState(false);
  const [siteMsg, setSiteMsg] = useState<string | null>(null);
  const [siteErr, setSiteErr] = useState<string | null>(null);

  // Receiving account + plans state
  const [accountTitle, setAccountTitle] = useState(jazzcashAccountTitle);
  const [accountNumber, setAccountNumber] = useState(jazzcashNumber);
  const [accountIban, setAccountIban] = useState(jazzcashIban);

  const starter = plans.find((p) => p.id === 'starter') || plans[0];
  const growth = plans.find((p) => p.id === 'growth') || plans[1];
  const enterprise = plans.find((p) => p.id === 'enterprise') || plans[2];

  const [starterName, setStarterName] = useState(starter?.name || 'Starter');
  const [starterPrice, setStarterPrice] = useState(String(starter?.amountPkr || 2500));
  const [starterSummary, setStarterSummary] = useState(starter?.summary || '');

  const [growthName, setGrowthName] = useState(growth?.name || 'Growth');
  const [growthPrice, setGrowthPrice] = useState(String(growth?.amountPkr || 7500));
  const [growthSummary, setGrowthSummary] = useState(growth?.summary || '');

  const [enterpriseName, setEnterpriseName] = useState(enterprise?.name || 'Enterprise');
  const [enterprisePrice, setEnterprisePrice] = useState(String(enterprise?.amountPkr || 18000));
  const [enterpriseSummary, setEnterpriseSummary] = useState(enterprise?.summary || '');

  const [savingBilling, setSavingBilling] = useState(false);
  const [billingMsg, setBillingMsg] = useState<string | null>(null);
  const [billingErr, setBillingErr] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'number' | 'iban' | null>(null);

  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>('all');

  useEffect(() => {
    setDraftBrand(brandName);
    setDraftAnnEnabled(announcementEnabled);
    setDraftAnnText(announcementText);
    setDraftSupportContact(supportContact);
    setDraftBillingPaused(billingPaused);
  }, [brandName, announcementEnabled, announcementText, supportContact, billingPaused]);

  useEffect(() => {
    setAccountTitle(jazzcashAccountTitle);
    setAccountNumber(jazzcashNumber);
    setAccountIban(jazzcashIban);
  }, [jazzcashAccountTitle, jazzcashNumber, jazzcashIban]);

  useEffect(() => {
    if (starter) {
      setStarterName(starter.name);
      setStarterPrice(String(starter.amountPkr));
      setStarterSummary(starter.summary);
    }
    if (growth) {
      setGrowthName(growth.name);
      setGrowthPrice(String(growth.amountPkr));
      setGrowthSummary(growth.summary);
    }
    if (enterprise) {
      setEnterpriseName(enterprise.name);
      setEnterprisePrice(String(enterprise.amountPkr));
      setEnterpriseSummary(enterprise.summary);
    }
  }, [starter, growth, enterprise]);

  const filteredPayments = useMemo(() => {
    if (statusFilter === 'all') return payments;
    return payments.filter((p) => p.status === statusFilter);
  }, [payments, statusFilter]);

  const stats = useMemo(() => {
    const verifiedPkr = payments
      .filter((p) => p.status === 'verified')
      .reduce((sum, p) => sum + p.amountPkr, 0);
    const pendingCount = payments.filter((p) => p.status === 'pending').length;
    return { verifiedPkr, pendingCount, totalCount: payments.length };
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

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSite(true);
    setSiteMsg(null);
    setSiteErr(null);
    try {
      await saveGlobalSiteConfig({
        brandName: draftBrand.trim(),
        announcementEnabled: draftAnnEnabled,
        announcementText: draftAnnText.trim(),
        supportContact: draftSupportContact.trim(),
        billingPaused: draftBillingPaused,
      });
      setSiteMsg('Saved live. Every user who opens or installs the app now sees these updates.');
    } catch (err) {
      setSiteErr(err instanceof Error ? err.message : 'Could not save app settings.');
    } finally {
      setSavingSite(false);
    }
  };

  const handleSaveBilling = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBilling(true);
    setBillingMsg(null);
    setBillingErr(null);
    try {
      await saveGlobalBillingConfig({
        accountTitle: accountTitle.trim(),
        jazzcashNumber: accountNumber.trim(),
        jazzcashIban: accountIban.trim(),
        starterName: starterName.trim(),
        starterPricePkr: Number(starterPrice),
        starterSummary: starterSummary.trim(),
        growthName: growthName.trim(),
        growthPricePkr: Number(growthPrice),
        growthSummary: growthSummary.trim(),
        enterpriseName: enterpriseName.trim(),
        enterprisePricePkr: Number(enterprisePrice),
        enterpriseSummary: enterpriseSummary.trim(),
      });
      setBillingMsg('Saved live. JazzCash account and plan prices updated for all users.');
    } catch (err) {
      setBillingErr(err instanceof Error ? err.message : 'Could not save billing settings.');
    } finally {
      setSavingBilling(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Live Admin KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6EC] dark:divide-[#1F2937] rtl:sm:divide-x-reverse">
        <div className="p-5">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Verified revenue (PKR)
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {stats.verifiedPkr.toLocaleString()}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Pending payments
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {stats.pendingCount}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Total submissions
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {stats.totalCount}
          </div>
        </div>
      </section>

      {/* Global App Settings */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Live app settings
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Any change you save here updates immediately for everyone who opens or installs your shared app link.
          </p>
        </div>

        <form onSubmit={handleSaveSite} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                App brand name
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.brandName}
                value={draftBrand}
                onChange={(e) => setDraftBrand(e.target.value)}
                placeholder="Sara AI"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                Support contact (WhatsApp or email)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.supportContact}
                value={draftSupportContact}
                onChange={(e) => setDraftSupportContact(e.target.value)}
                placeholder="e.g. 0300-1234567 or support@example.com"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
              Announcement banner message
            </label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.announcementText}
              value={draftAnnText}
              onChange={(e) => setDraftAnnText(e.target.value)}
              placeholder="Optional notice shown at the top of the app for all users..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#334155] dark:text-[#CBD5E1]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draftAnnEnabled}
                onChange={(e) => setDraftAnnEnabled(e.target.checked)}
                className="rounded border-[#CBD5E1] accent-[#1E40AF]"
              />
              <span>Show announcement banner to all users</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draftBillingPaused}
                onChange={(e) => setDraftBillingPaused(e.target.checked)}
                className="rounded border-[#CBD5E1] accent-[#1E40AF]"
              />
              <span>Pause new payment submissions</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs">
              {siteMsg && <span className="text-[#16A34A] dark:text-[#4ADE80]">{siteMsg}</span>}
              {siteErr && <span className="text-[#DC2626] dark:text-[#F87171]">{siteErr}</span>}
            </div>
            <button
              type="submit"
              disabled={savingSite}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {savingSite ? 'Saving...' : 'Save app settings'}
            </button>
          </div>
        </form>
      </section>

      {/* Receiving Account & Editable Plan Pricing */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl p-6 space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            JazzCash receiving account &amp; plan pricing
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Updates apply live on the Billing page for every user. Never enter card numbers, CVV, expiry date, or PIN.
          </p>
        </div>

        <form onSubmit={handleSaveBilling} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                Account title
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.jazzcashTitle}
                value={accountTitle}
                onChange={(e) => setAccountTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                JazzCash mobile number
              </label>
              <input
                type="tel"
                required
                maxLength={FIELD_LIMITS.jazzcashNumber}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                JazzCash IBAN (optional)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.jazzcashIban}
                value={accountIban}
                onChange={(e) => setAccountIban(e.target.value)}
                placeholder="PK00 JCMA ..."
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2 border-t border-[#E2E6EC] dark:border-[#1F2937]">
            {[
              {
                label: 'Starter plan',
                name: starterName,
                setName: setStarterName,
                price: starterPrice,
                setPrice: setStarterPrice,
                summary: starterSummary,
                setSummary: setStarterSummary,
              },
              {
                label: 'Growth plan',
                name: growthName,
                setName: setGrowthName,
                price: growthPrice,
                setPrice: setGrowthPrice,
                summary: growthSummary,
                setSummary: setGrowthSummary,
              },
              {
                label: 'Enterprise plan',
                name: enterpriseName,
                setName: setEnterpriseName,
                price: enterprisePrice,
                setPrice: setEnterprisePrice,
                summary: enterpriseSummary,
                setSummary: setEnterpriseSummary,
              },
            ].map((plan) => (
              <div
                key={plan.label}
                className="p-4 rounded-xl border border-[#E2E6EC] dark:border-[#334155] bg-[#F8F9FB]/70 dark:bg-[#0B1120]/60 space-y-3"
              >
                <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {plan.label}
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] dark:text-[#94A3B8] mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.configPlanName}
                    value={plan.name}
                    onChange={(e) => plan.setName(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] dark:text-[#94A3B8] mb-1">
                    Monthly price (PKR)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={10000000}
                    value={plan.price}
                    onChange={(e) => plan.setPrice(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#64748B] dark:text-[#94A3B8] mb-1">
                    Summary
                  </label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS.configPlanSummary}
                    value={plan.summary}
                    onChange={(e) => plan.setSummary(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#E2E6EC] dark:border-[#334155] bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs">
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
              {billingMsg && <span className="text-[#16A34A] dark:text-[#4ADE80]">{billingMsg}</span>}
              {billingErr && <span className="text-[#DC2626] dark:text-[#F87171]">{billingErr}</span>}
            </div>

            <button
              type="submit"
              disabled={savingBilling}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {savingBilling ? 'Saving...' : 'Save billing & plans'}
            </button>
          </div>
        </form>
      </section>

      {/* Centralized Admin Payment Inbox */}
      <section className="bg-white dark:bg-[#111827] border border-[#E2E6EC] dark:border-[#1F2937] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E6EC] dark:border-[#1F2937] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Admin Payment Inbox
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              {payments.length} total submissions across all customers · {stats.pendingCount} pending review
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
            No payment submissions yet. Customer JazzCash TIDs will appear here in real time.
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
                  <th className="px-4 py-3 text-start font-medium">Submitted</th>
                  <th className="px-6 py-3 text-end font-medium">Actions</th>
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
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                      {formatDate(pay.createdAt)}
                    </td>
                    <td className="px-6 py-3 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {pay.status !== 'verified' && (
                          <button
                            type="button"
                            title="Verify payment"
                            aria-label="Verify payment"
                            onClick={() => updatePaymentStatus(uid, pay.id, 'verified', language)}
                            className="p-1.5 text-[#16A34A] hover:bg-[#F0FDF4] dark:hover:bg-[#14532D]/30 rounded cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {pay.status !== 'rejected' && (
                          <button
                            type="button"
                            title="Reject payment"
                            aria-label="Reject payment"
                            onClick={() => updatePaymentStatus(uid, pay.id, 'rejected', language)}
                            className="p-1.5 text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/20 rounded cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Delete payment record"
                          aria-label="Delete payment record"
                          onClick={() => removePaymentRecord(pay.id)}
                          className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
