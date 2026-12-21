/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, getDoc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { DICTIONARY, getLanguageMeta } from './lib/i18n';
import {
  ensureUserProfile,
  seedSampleWorkspace,
  updateUserPreference,
} from './lib/workspaceData';
import {
  ASSET_PATHS,
  type AnalyticsEvent,
  type BillingConfig,
  type BillingPlan,
  type Conversation,
  type FocusArea,
  type LanguageCode,
  type NavSection,
  type PaymentRecord,
  type Recommendation,
  type SiteConfig,
  type SupportTicket,
  type ThemeMode,
  type UserProfile,
  type WorkspaceTask,
} from './types';
import {
  clearSavedSaraAvatar,
  getSavedSaraAvatar,
  saveSaraAvatarFile,
} from './lib/avatarStorage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInView } from './components/SignInView';
import { AppShell } from './components/AppShell';
import { OverviewDashboard } from './components/OverviewDashboard';
import { SaraChatView } from './components/SaraChatView';
import { SupportDeskView } from './components/SupportDeskView';
import { TaskManagerView } from './components/TaskManagerView';
import { InsightsView } from './components/InsightsView';
import { BillingView } from './components/BillingView';
import { AdminView } from './components/AdminView';

function getInitialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem('sara_lang') as LanguageCode | null;
    if (saved && saved in DICTIONARY) return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('sara_theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function toMillis(ts: { toMillis?: () => number } | null | undefined): number {
  if (!ts || typeof ts.toMillis !== 'function') return Date.now();
  return ts.toMillis();
}

const ADMIN_EMAIL = 'mughalhz4000@gmail.com';
const DEFAULT_JAZZCASH_TITLE = 'Damsaz Ali Jatoi';
const DEFAULT_JAZZCASH_NUMBER = '03097490699';

const DEFAULT_PLANS: BillingPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    audience: 'For early-stage teams',
    amountPkr: 2500,
    cadence: 'per month',
    summary: 'Multilingual chat, up to 250 tickets/month, and task board.',
  },
  {
    id: 'growth',
    name: 'Growth',
    audience: 'For scaling operations',
    amountPkr: 7500,
    cadence: 'per month',
    summary: 'Unlimited tickets, AI draft replies, translation, and live analytics.',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'For dedicated multilingual teams',
    amountPkr: 18000,
    cadence: 'per month',
    summary: 'Priority support queues, tailored AI recommendations, and CSV exports.',
  },
];

function SaraWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [language, setLanguage] = useState<LanguageCode>(getInitialLanguage);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [customSaraAvatar, setCustomSaraAvatar] = useState<string | null>(getSavedSaraAvatar);
  const [focusArea, setFocusArea] = useState<FocusArea>('support');
  const [seeded, setSeeded] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [jazzcashAccountTitle, setJazzcashAccountTitle] = useState(DEFAULT_JAZZCASH_TITLE);
  const [jazzcashNumber, setJazzcashNumber] = useState(DEFAULT_JAZZCASH_NUMBER);
  const [jazzcashIban, setJazzcashIban] = useState('');
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [showNewTicketModal, setShowNewTicketModal] = useState(false);
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  const t = DICTIONARY[language];

  // Sync HTML lang, dir (RTL support), and Tailwind dark class
  useEffect(() => {
    const meta = getLanguageMeta(language);
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    try {
      localStorage.setItem('sara_lang', language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('sara_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        try {
          const ref = doc(db, 'users', nextUser.uid);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            const profile = snap.data() as UserProfile;
            if (profile.language && profile.language in DICTIONARY) {
              setLanguage(profile.language);
            }
            if (profile.theme === 'dark' || profile.theme === 'light') {
              setTheme(profile.theme);
            }
            if (profile.focusArea) {
              setFocusArea(profile.focusArea);
            }
            setSeeded(Boolean(profile.seeded));
          } else {
            await ensureUserProfile(
              nextUser.uid,
              nextUser.displayName || nextUser.email?.split('@')[0] || 'Workspace User',
              getInitialLanguage(),
              getInitialTheme()
            );
            setSeeded(false);
          }
        } catch (err) {
          console.error('Profile init error:', err);
        }
      } else {
        setTickets([]);
        setTasks([]);
        setConversations([]);
        setRecommendations([]);
        setEvents([]);
        setPayments([]);
        setJazzcashAccountTitle(DEFAULT_JAZZCASH_TITLE);
        setJazzcashNumber(DEFAULT_JAZZCASH_NUMBER);
        setJazzcashIban('');
        setBillingConfig(null);
        setSiteConfig(null);
        setActiveConversationId(null);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;
  const isAdmin = Boolean(user?.emailVerified && user?.email?.toLowerCase() === ADMIN_EMAIL);

  // Live Firestore subscriptions (strictly scoped by ownerId, bounded by limit, sorted client-side)
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubTickets = onSnapshot(
      query(collection(db, 'tickets'), where('ownerId', '==', uid), limit(80)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setTickets(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tickets')
    );

    const unsubTasks = onSnapshot(
      query(collection(db, 'tasks'), where('ownerId', '==', uid), limit(80)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceTask, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setTasks(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
    );

    const unsubConvs = onSnapshot(
      query(collection(db, 'conversations'), where('ownerId', '==', uid), limit(40)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }))
          .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
        setConversations(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );

    const unsubRecs = onSnapshot(
      query(collection(db, 'recommendations'), where('ownerId', '==', uid), limit(40)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Recommendation, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setRecommendations(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'recommendations')
    );

    const unsubEvents = onSnapshot(
      query(collection(db, 'analyticsEvents'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsEvent, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setEvents(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'analyticsEvents')
    );

    const unsubBillingConfig = onSnapshot(
      doc(db, 'appConfig', 'billing'),
      (snap) => {
        if (snap.exists()) {
          const cfg = snap.data() as BillingConfig;
          setBillingConfig(cfg);
          setJazzcashAccountTitle(cfg.accountTitle || DEFAULT_JAZZCASH_TITLE);
          setJazzcashNumber(cfg.jazzcashNumber || DEFAULT_JAZZCASH_NUMBER);
          setJazzcashIban(cfg.jazzcashIban || '');
        } else {
          setBillingConfig(null);
          setJazzcashAccountTitle(DEFAULT_JAZZCASH_TITLE);
          setJazzcashNumber(DEFAULT_JAZZCASH_NUMBER);
          setJazzcashIban('');
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'appConfig/billing')
    );

    const unsubSiteConfig = onSnapshot(
      doc(db, 'appConfig', 'site'),
      (snap) => {
        if (snap.exists()) {
          setSiteConfig(snap.data() as SiteConfig);
        } else {
          setSiteConfig(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'appConfig/site')
    );

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setSeeded(Boolean(data.seeded));
          if (data.focusArea) setFocusArea(data.focusArea);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    return () => {
      unsubTickets();
      unsubTasks();
      unsubConvs();
      unsubRecs();
      unsubEvents();
      unsubBillingConfig();
      unsubSiteConfig();
      unsubProfile();
    };
  }, [authReady, uid]);

  // Separate payments subscription: admin receives central inbox of all customer submissions
  useEffect(() => {
    if (!authReady || !uid) return;

    const paymentsQuery = isAdmin
      ? query(collection(db, 'payments'), limit(100))
      : query(collection(db, 'payments'), where('ownerId', '==', uid), limit(50));

    const unsubPayments = onSnapshot(
      paymentsQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setPayments(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    );

    return () => {
      unsubPayments();
    };
  }, [authReady, uid, isAdmin]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleLanguageChange = async (lang: LanguageCode) => {
    setLanguage(lang);
    if (uid) {
      await updateUserPreference(uid, { language: lang });
    }
  };

  const handleThemeToggle = async () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (uid) {
      await updateUserPreference(uid, { theme: next });
    }
  };

  const handleLoadSample = async () => {
    if (!uid || seeding || seeded) return;
    setSeeding(true);
    try {
      await seedSampleWorkspace(uid, language);
      setSeeded(true);
    } finally {
      setSeeding(false);
    }
  };

  const handleUploadSaraAvatar = async (file: File) => {
    const saved = await saveSaraAvatarFile(file);
    setCustomSaraAvatar(saved);
  };

  const handleResetSaraAvatar = () => {
    clearSavedSaraAvatar();
    setCustomSaraAvatar(null);
  };

  // Prefer user-uploaded override, otherwise always use the attached portrait
  const saraAvatarUrl = customSaraAvatar || ASSET_PATHS.saraAvatar;

  const openTicketCount = useMemo(
    () => tickets.filter((tk) => tk.status !== 'resolved').length,
    [tickets]
  );
  const activeRecCount = useMemo(
    () => recommendations.filter((r) => r.status === 'active').length,
    [recommendations]
  );
  const pendingPaymentCount = useMemo(
    () => payments.filter((p) => p.status === 'pending').length,
    [payments]
  );

  const livePlans = useMemo<BillingPlan[]>(() => {
    if (!billingConfig) return DEFAULT_PLANS;
    return [
      {
        ...DEFAULT_PLANS[0],
        name: billingConfig.starterName || DEFAULT_PLANS[0].name,
        amountPkr:
          typeof billingConfig.starterPricePkr === 'number' && billingConfig.starterPricePkr > 0
            ? billingConfig.starterPricePkr
            : DEFAULT_PLANS[0].amountPkr,
        summary: billingConfig.starterSummary ?? DEFAULT_PLANS[0].summary,
      },
      {
        ...DEFAULT_PLANS[1],
        name: billingConfig.growthName || DEFAULT_PLANS[1].name,
        amountPkr:
          typeof billingConfig.growthPricePkr === 'number' && billingConfig.growthPricePkr > 0
            ? billingConfig.growthPricePkr
            : DEFAULT_PLANS[1].amountPkr,
        summary: billingConfig.growthSummary ?? DEFAULT_PLANS[1].summary,
      },
      {
        ...DEFAULT_PLANS[2],
        name: billingConfig.enterpriseName || DEFAULT_PLANS[2].name,
        amountPkr:
          typeof billingConfig.enterprisePricePkr === 'number' && billingConfig.enterprisePricePkr > 0
            ? billingConfig.enterprisePricePkr
            : DEFAULT_PLANS[2].amountPkr,
        summary: billingConfig.enterpriseSummary ?? DEFAULT_PLANS[2].summary,
      },
    ];
  }, [billingConfig]);

  const effectiveBrandName = siteConfig?.brandName?.trim() || t.brand;
  const announcementBanner =
    siteConfig?.announcementEnabled && siteConfig?.announcementText?.trim()
      ? siteConfig.announcementText.trim()
      : '';

  const primaryAction = useMemo(() => {
    if (activeSection === 'support') {
      return {
        label: t.supportNewTicket,
        onClick: () => setShowNewTicketModal(true),
      };
    }
    if (activeSection === 'tasks') {
      return {
        label: t.tasksNewTask,
        onClick: () => setShowNewTaskModal(true),
      };
    }
    return {
      label: t.askSara,
      onClick: () => setActiveSection('chat'),
    };
  }, [activeSection, t]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FB] dark:bg-[#0B1120] text-sm text-[#64748B] dark:text-[#94A3B8]">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <SignInView
        language={language}
        theme={theme}
        saraAvatarUrl={saraAvatarUrl}
        onLanguageChange={handleLanguageChange}
        onThemeToggle={handleThemeToggle}
        onSignIn={handleSignIn}
        error={authError}
      />
    );
  }

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      language={language}
      onLanguageChange={handleLanguageChange}
      theme={theme}
      onThemeToggle={handleThemeToggle}
      userName={user.displayName || user.email?.split('@')[0] || 'Workspace User'}
      userPhotoUrl={user.photoURL}
      saraAvatarUrl={saraAvatarUrl}
      onSignOut={handleSignOut}
      openTicketCount={openTicketCount}
      activeRecCount={activeRecCount}
      pendingPaymentCount={isAdmin ? pendingPaymentCount : 0}
      isAdmin={isAdmin}
      brandName={effectiveBrandName}
      announcementBanner={announcementBanner}
      primaryActionLabel={primaryAction.label}
      onPrimaryAction={primaryAction.onClick}
    >
      {activeSection === 'overview' && (
        <OverviewDashboard
          language={language}
          theme={theme}
          tickets={tickets}
          tasks={tasks}
          recommendations={recommendations}
          events={events}
          seeded={seeded}
          seeding={seeding}
          onLoadSample={handleLoadSample}
          onNavigate={setActiveSection}
        />
      )}

      {activeSection === 'chat' && (
        <SaraChatView
          uid={user.uid}
          language={language}
          conversations={conversations}
          tickets={tickets}
          tasks={tasks}
          activeConversationId={activeConversationId}
          onSelectConversation={setActiveConversationId}
          saraAvatarUrl={saraAvatarUrl}
          hasCustomAvatar={Boolean(customSaraAvatar)}
          onUploadAvatar={handleUploadSaraAvatar}
          onResetAvatar={handleResetSaraAvatar}
        />
      )}

      {activeSection === 'support' && (
        <SupportDeskView
          uid={user.uid}
          language={language}
          tickets={tickets}
          showNewModal={showNewTicketModal}
          onOpenNewModal={() => setShowNewTicketModal(true)}
          onCloseNewModal={() => setShowNewTicketModal(false)}
        />
      )}

      {activeSection === 'tasks' && (
        <TaskManagerView
          uid={user.uid}
          language={language}
          tasks={tasks}
          showNewModal={showNewTaskModal}
          onOpenNewModal={() => setShowNewTaskModal(true)}
          onCloseNewModal={() => setShowNewTaskModal(false)}
        />
      )}

      {activeSection === 'insights' && (
        <InsightsView
          uid={user.uid}
          language={language}
          focusArea={focusArea}
          tickets={tickets}
          tasks={tasks}
          recommendations={recommendations}
        />
      )}

      {activeSection === 'billing' && (
        <BillingView
          uid={user.uid}
          isAdmin={isAdmin}
          language={language}
          jazzcashAccountTitle={jazzcashAccountTitle}
          jazzcashNumber={jazzcashNumber}
          jazzcashIban={jazzcashIban}
          supportContact={siteConfig?.supportContact || ''}
          billingPaused={Boolean(siteConfig?.billingPaused)}
          plans={livePlans}
          payments={payments}
          onOpenAdmin={isAdmin ? () => setActiveSection('admin') : undefined}
        />
      )}

      {activeSection === 'admin' && isAdmin && (
        <AdminView
          uid={user.uid}
          language={language}
          brandName={effectiveBrandName}
          announcementEnabled={Boolean(siteConfig?.announcementEnabled)}
          announcementText={siteConfig?.announcementText || ''}
          supportContact={siteConfig?.supportContact || ''}
          billingPaused={Boolean(siteConfig?.billingPaused)}
          jazzcashAccountTitle={jazzcashAccountTitle}
          jazzcashNumber={jazzcashNumber}
          jazzcashIban={jazzcashIban}
          plans={livePlans}
          payments={payments}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SaraWorkspace />
    </ErrorBoundary>
  );
}
