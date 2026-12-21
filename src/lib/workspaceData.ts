import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  FIELD_LIMITS,
  type AnalyticsEventType,
  type FocusArea,
  type LanguageCode,
  type PaymentPlanId,
  type PaymentStatus,
  type PriorityLevel,
  type RecommendationCategory,
  type SentimentLevel,
  type TaskCategory,
  type TaskStatus,
  type ThemeMode,
  type TicketCategory,
  type TicketStatus,
} from '../types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, FIELD_LIMITS.id);
}

function clamp(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  preferredLang: LanguageCode,
  preferredTheme: ThemeMode
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), {
      ownerId: uid,
      displayName: clamp(displayName || 'Workspace User', FIELD_LIMITS.displayName) || 'Workspace User',
      language: preferredLang,
      theme: preferredTheme,
      focusArea: 'support' as FocusArea,
      seeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateUserPreference(
  uid: string,
  patch: {
    language?: LanguageCode;
    theme?: ThemeMode;
    focusArea?: FocusArea;
    displayName?: string;
    jazzcashAccountTitle?: string;
    jazzcashNumber?: string;
    jazzcashIban?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.language) cleanPatch.language = patch.language;
  if (patch.theme) cleanPatch.theme = patch.theme;
  if (patch.focusArea) cleanPatch.focusArea = patch.focusArea;
  if (patch.displayName) cleanPatch.displayName = clamp(patch.displayName, FIELD_LIMITS.displayName);
  if (typeof patch.jazzcashAccountTitle === 'string') {
    cleanPatch.jazzcashAccountTitle = clamp(patch.jazzcashAccountTitle, FIELD_LIMITS.jazzcashTitle);
  }
  if (typeof patch.jazzcashNumber === 'string') {
    cleanPatch.jazzcashNumber = clamp(patch.jazzcashNumber, FIELD_LIMITS.jazzcashNumber);
  }
  if (typeof patch.jazzcashIban === 'string') {
    cleanPatch.jazzcashIban = clamp(patch.jazzcashIban, FIELD_LIMITS.jazzcashIban);
  }

  try {
    await updateDoc(doc(db, 'users', uid), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function logAnalyticsEvent(
  uid: string,
  payload: {
    eventType: AnalyticsEventType;
    language: LanguageCode;
    category: string;
    sentiment?: SentimentLevel;
    responseTimeSec?: number;
  }
): Promise<void> {
  const eventId = makeId('ev');
  const path = `analyticsEvents/${eventId}`;
  const data: Record<string, unknown> = {
    ownerId: uid,
    eventType: payload.eventType,
    language: payload.language,
    category: clamp(payload.category || 'general', FIELD_LIMITS.category) || 'general',
    createdAt: serverTimestamp(),
  };
  if (payload.sentiment) data.sentiment = payload.sentiment;
  if (typeof payload.responseTimeSec === 'number') {
    data.responseTimeSec = Math.max(0, Math.min(86400, payload.responseTimeSec));
  }
  try {
    await setDoc(doc(db, 'analyticsEvents', eventId), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createTicket(
  uid: string,
  input: {
    customerName: string;
    subject: string;
    message: string;
    language: LanguageCode;
    category: TicketCategory;
    priority: PriorityLevel;
    sentiment?: SentimentLevel;
  }
): Promise<string> {
  const ticketId = makeId('tkt');
  const path = `tickets/${ticketId}`;
  try {
    await setDoc(doc(db, 'tickets', ticketId), {
      ownerId: uid,
      customerName: clamp(input.customerName || 'Customer', FIELD_LIMITS.customerName) || 'Customer',
      subject: clamp(input.subject, FIELD_LIMITS.subject),
      message: clamp(input.message, FIELD_LIMITS.message),
      language: input.language,
      category: input.category,
      priority: input.priority,
      status: 'open' as TicketStatus,
      sentiment: input.sentiment || 'neutral',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAnalyticsEvent(uid, {
      eventType: 'ticket_created',
      language: input.language,
      category: input.category,
      sentiment: input.sentiment || 'neutral',
    });
    return ticketId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTicketStatus(
  uid: string,
  ticketId: string,
  status: TicketStatus,
  language: LanguageCode,
  category: TicketCategory
): Promise<void> {
  const path = `tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'tickets', ticketId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'resolved') {
      await logAnalyticsEvent(uid, {
        eventType: 'ticket_resolved',
        language,
        category,
        responseTimeSec: 420,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveTicketDraft(
  ticketId: string,
  aiDraft: string,
  sentiment: SentimentLevel,
  priority: PriorityLevel
): Promise<void> {
  const path = `tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'tickets', ticketId), {
      aiDraft: clamp(aiDraft, FIELD_LIMITS.message),
      sentiment,
      priority,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveTicketTranslation(
  uid: string,
  ticketId: string,
  translatedMessage: string,
  targetLanguage: LanguageCode,
  category: TicketCategory
): Promise<void> {
  const path = `tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'tickets', ticketId), {
      translatedMessage: clamp(translatedMessage, FIELD_LIMITS.message),
      updatedAt: serverTimestamp(),
    });
    await logAnalyticsEvent(uid, {
      eventType: 'translation_used',
      language: targetLanguage,
      category,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeTicket(ticketId: string): Promise<void> {
  const path = `tickets/${ticketId}`;
  try {
    await deleteDoc(doc(db, 'tickets', ticketId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createTask(
  uid: string,
  input: {
    title: string;
    description: string;
    priority: PriorityLevel;
    category: TaskCategory;
    language: LanguageCode;
    dueDate?: string;
    assignee?: string;
    sourceTicketId?: string;
  }
): Promise<string> {
  const taskId = makeId('tsk');
  const path = `tasks/${taskId}`;
  const docData: Record<string, unknown> = {
    ownerId: uid,
    title: clamp(input.title, FIELD_LIMITS.title),
    description: clamp(input.description, FIELD_LIMITS.taskDescription),
    status: 'todo' as TaskStatus,
    priority: input.priority,
    category: input.category,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.dueDate) docData.dueDate = clamp(input.dueDate, FIELD_LIMITS.dueDate);
  if (input.assignee) docData.assignee = clamp(input.assignee, FIELD_LIMITS.assignee);
  if (input.sourceTicketId) docData.sourceTicketId = clamp(input.sourceTicketId, FIELD_LIMITS.id);

  try {
    await setDoc(doc(db, 'tasks', taskId), docData);
    await logAnalyticsEvent(uid, {
      eventType: 'task_created',
      language: input.language,
      category: input.category,
    });
    return taskId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTaskStatus(
  uid: string,
  taskId: string,
  status: TaskStatus,
  language: LanguageCode,
  category: TaskCategory
): Promise<void> {
  const path = `tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'done') {
      await logAnalyticsEvent(uid, {
        eventType: 'task_completed',
        language,
        category,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeTask(taskId: string): Promise<void> {
  const path = `tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createConversation(
  uid: string,
  title: string,
  language: LanguageCode
): Promise<string> {
  const convId = makeId('conv');
  const path = `conversations/${convId}`;
  try {
    await setDoc(doc(db, 'conversations', convId), {
      ownerId: uid,
      title: clamp(title || 'New conversation', FIELD_LIMITS.convTitle) || 'New conversation',
      language,
      lastMessagePreview: '',
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function appendConversationMessage(
  uid: string,
  conversationId: string,
  input: {
    sender: 'user' | 'sara';
    text: string;
    language: LanguageCode;
    sentiment?: SentimentLevel;
    category?: TicketCategory;
  }
): Promise<void> {
  const msgId = makeId('msg');
  const msgPath = `conversations/${conversationId}/messages/${msgId}`;
  const msgData: Record<string, unknown> = {
    ownerId: uid,
    conversationId,
    sender: input.sender,
    text: clamp(input.text, FIELD_LIMITS.chatText),
    language: input.language,
    createdAt: serverTimestamp(),
  };
  if (input.sentiment) msgData.sentiment = input.sentiment;
  if (input.category) msgData.category = input.category;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', conversationId, 'messages', msgId), msgData);
    batch.update(doc(db, 'conversations', conversationId), {
      lastMessagePreview: clamp(input.text, FIELD_LIMITS.convPreview),
      messageCount: increment(1),
      language: input.language,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    if (input.sender === 'sara') {
      await logAnalyticsEvent(uid, {
        eventType: 'chat_turn',
        language: input.language,
        category: input.category || 'general',
        sentiment: input.sentiment || 'neutral',
        responseTimeSec: 1.8,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, msgPath);
  }
}

export async function removeConversation(conversationId: string): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveRecommendations(
  uid: string,
  language: LanguageCode,
  recs: Array<{
    title: string;
    rationale: string;
    category: RecommendationCategory;
    impact: 'high' | 'medium' | 'low';
    actionLabel: string;
    suggestedTaskTitle: string;
  }>
): Promise<void> {
  const path = 'recommendations';
  try {
    const batch = writeBatch(db);
    for (const rec of recs.slice(0, 4)) {
      const recId = makeId('rec');
      batch.set(doc(db, 'recommendations', recId), {
        ownerId: uid,
        title: clamp(rec.title, FIELD_LIMITS.title),
        rationale: clamp(rec.rationale, FIELD_LIMITS.rationale),
        category: rec.category,
        impact: rec.impact,
        actionLabel: clamp(rec.actionLabel, FIELD_LIMITS.actionLabel) || 'Add task',
        suggestedTaskTitle: clamp(rec.suggestedTaskTitle, FIELD_LIMITS.title),
        status: 'active',
        language,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateRecommendationStatus(
  uid: string,
  recId: string,
  status: 'accepted' | 'dismissed',
  language: LanguageCode,
  category: RecommendationCategory
): Promise<void> {
  const path = `recommendations/${recId}`;
  try {
    await updateDoc(doc(db, 'recommendations', recId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'accepted') {
      await logAnalyticsEvent(uid, {
        eventType: 'recommendation_accepted',
        language,
        category,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function seedSampleWorkspace(uid: string, language: LanguageCode): Promise<void> {
  const path = 'users/' + uid;
  const batch = writeBatch(db);

  // 3 multilingual customer support tickets
  const tickets = [
    {
      customerName: 'Elena Morales',
      subject: 'Invoice mismatch on annual renewal',
      message: 'Hola equipo, nuestra factura de renovación muestra dos cargos duplicados para el plan empresarial. ¿Pueden revisarlo y emitir un reembolso?',
      language: 'es' as LanguageCode,
      category: 'billing' as TicketCategory,
      priority: 'high' as PriorityLevel,
      status: 'open' as TicketStatus,
      sentiment: 'concerned' as SentimentLevel,
    },
    {
      customerName: 'Tariq Al-Mansoor',
      subject: 'Single sign-on setup for regional team',
      message: 'نحتاج إلى مساعدة في ربط تسجيل الدخول الموحد (SSO) لفريقنا المكون من 25 موظفاً قبل إطلاق الأسبوع القادم.',
      language: 'ar' as LanguageCode,
      category: 'onboarding' as TicketCategory,
      priority: 'medium' as PriorityLevel,
      status: 'in_progress' as TicketStatus,
      sentiment: 'neutral' as SentimentLevel,
    },
    {
      customerName: 'Claire Bennett',
      subject: 'Webhook retries after 504 timeout',
      message: 'We noticed three webhook deliveries failed yesterday evening during our maintenance window. Can Sara confirm if automatic retries completed?',
      language: 'en' as LanguageCode,
      category: 'technical' as TicketCategory,
      priority: 'urgent' as PriorityLevel,
      status: 'resolved' as TicketStatus,
      sentiment: 'positive' as SentimentLevel,
    },
  ];

  for (const t of tickets) {
    const id = makeId('tkt');
    batch.set(doc(db, 'tickets', id), {
      ownerId: uid,
      ...t,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3 operational tasks
  const tasks = [
    {
      title: 'Audit duplicate billing alerts for EU & LATAM plans',
      description: 'Verify invoice webhooks and reconcile annual renewal retries before Friday close.',
      status: 'in_progress' as TaskStatus,
      priority: 'high' as PriorityLevel,
      category: 'support' as TaskCategory,
      dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      assignee: 'Operations Lead',
    },
    {
      title: 'Publish Arabic & Urdu SSO onboarding checklist',
      description: 'Translate step-by-step identity provider guide to reduce repeat onboarding tickets.',
      status: 'todo' as TaskStatus,
      priority: 'medium' as PriorityLevel,
      category: 'customer' as TaskCategory,
      dueDate: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
      assignee: 'Enablement',
    },
    {
      title: 'Review weekly SLA resolution benchmark',
      description: 'Compare first-response times across English, Spanish, and Arabic queues.',
      status: 'done' as TaskStatus,
      priority: 'low' as PriorityLevel,
      category: 'analytics' as TaskCategory,
      dueDate: new Date().toISOString().slice(0, 10),
      assignee: 'Sara Analytics',
    },
  ];

  for (const task of tasks) {
    const id = makeId('tsk');
    batch.set(doc(db, 'tasks', id), {
      ownerId: uid,
      ...task,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 2 tailored recommendations
  const recs = [
    {
      title: 'Enable Spanish billing response template',
      rationale: 'Billing tickets represent a high share of urgent Spanish inquiries. Adding a pre-verified renewal template cuts drafting time.',
      category: 'language' as RecommendationCategory,
      impact: 'high' as const,
      actionLabel: 'Add template task',
      suggestedTaskTitle: 'Draft Spanish billing renewal response template',
      status: 'active' as const,
      language,
    },
    {
      title: 'Follow up with SSO onboarding accounts proactively',
      rationale: 'Regional teams requesting SSO often hit DNS verification delays. A mid-week check-in lifts activation completion.',
      category: 'retention' as RecommendationCategory,
      impact: 'medium' as const,
      actionLabel: 'Schedule check-in',
      suggestedTaskTitle: 'Send mid-week SSO verification check-in',
      status: 'active' as const,
      language,
    },
  ];

  for (const r of recs) {
    const id = makeId('rec');
    batch.set(doc(db, 'recommendations', id), {
      ownerId: uid,
      ...r,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 1 analytics summary seed event + mark user seeded (<= 10 docs total)
  const evId = makeId('ev');
  batch.set(doc(db, 'analyticsEvents', evId), {
    ownerId: uid,
    eventType: 'ticket_resolved',
    language: 'en',
    category: 'technical',
    sentiment: 'positive',
    responseTimeSec: 310,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', uid), {
    seeded: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createPaymentRecord(
  uid: string,
  input: {
    planId: PaymentPlanId;
    planName: string;
    amountPkr: number;
    senderName: string;
    senderPhone: string;
    transactionId: string;
    note?: string;
    language: LanguageCode;
  }
): Promise<string> {
  const paymentId = makeId('pay');
  const path = `payments/${paymentId}`;
  const cleanTid = input.transactionId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, FIELD_LIMITS.transactionId);
  const data: Record<string, unknown> = {
    ownerId: uid,
    planId: input.planId,
    planName: clamp(input.planName, FIELD_LIMITS.planName),
    amountPkr: Math.max(1, Math.min(10000000, Math.round(input.amountPkr))),
    senderName: clamp(input.senderName, FIELD_LIMITS.senderName),
    senderPhone: clamp(input.senderPhone, FIELD_LIMITS.senderPhone),
    transactionId: cleanTid,
    status: 'pending' as PaymentStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.note && input.note.trim()) {
    data.note = clamp(input.note, FIELD_LIMITS.paymentNote);
  }
  try {
    await setDoc(doc(db, 'payments', paymentId), data);
    await logAnalyticsEvent(uid, {
      eventType: 'payment_submitted',
      language: input.language,
      category: 'billing',
    });
    return paymentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePaymentStatus(
  uid: string,
  paymentId: string,
  status: PaymentStatus,
  language: LanguageCode
): Promise<void> {
  const path = `payments/${paymentId}`;
  try {
    await updateDoc(doc(db, 'payments', paymentId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'verified') {
      await logAnalyticsEvent(uid, {
        eventType: 'payment_verified',
        language,
        category: 'billing',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removePaymentRecord(paymentId: string): Promise<void> {
  const path = `payments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'payments', paymentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveGlobalBillingConfig(input: {
  accountTitle: string;
  jazzcashNumber: string;
  jazzcashIban?: string;
  starterName?: string;
  starterPricePkr?: number;
  starterSummary?: string;
  growthName?: string;
  growthPricePkr?: number;
  growthSummary?: string;
  enterpriseName?: string;
  enterprisePricePkr?: number;
  enterpriseSummary?: string;
}): Promise<void> {
  const path = 'appConfig/billing';
  const accountTitle = clamp(input.accountTitle, FIELD_LIMITS.jazzcashTitle);
  const jazzcashNumber = clamp(input.jazzcashNumber, FIELD_LIMITS.jazzcashNumber);
  const jazzcashIban = input.jazzcashIban ? clamp(input.jazzcashIban, FIELD_LIMITS.jazzcashIban) : '';

  if (accountTitle.length < 1) {
    throw new Error('Please enter an account title.');
  }
  if (jazzcashNumber.length < 7) {
    throw new Error('Please enter a valid JazzCash mobile number.');
  }

  const sanitizePrice = (val: number | undefined, fallback: number): number => {
    const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
    return Math.max(1, Math.min(10000000, n));
  };

  const data: Record<string, unknown> = {
    accountTitle,
    jazzcashNumber,
    starterName: clamp(input.starterName || 'Starter', FIELD_LIMITS.configPlanName) || 'Starter',
    starterPricePkr: sanitizePrice(input.starterPricePkr, 2500),
    starterSummary: clamp(input.starterSummary || '', FIELD_LIMITS.configPlanSummary),
    growthName: clamp(input.growthName || 'Growth', FIELD_LIMITS.configPlanName) || 'Growth',
    growthPricePkr: sanitizePrice(input.growthPricePkr, 7500),
    growthSummary: clamp(input.growthSummary || '', FIELD_LIMITS.configPlanSummary),
    enterpriseName: clamp(input.enterpriseName || 'Enterprise', FIELD_LIMITS.configPlanName) || 'Enterprise',
    enterprisePricePkr: sanitizePrice(input.enterprisePricePkr, 18000),
    enterpriseSummary: clamp(input.enterpriseSummary || '', FIELD_LIMITS.configPlanSummary),
    updatedAt: serverTimestamp(),
  };
  if (jazzcashIban) {
    data.jazzcashIban = jazzcashIban;
  }

  try {
    await setDoc(doc(db, 'appConfig', 'billing'), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveGlobalSiteConfig(input: {
  brandName: string;
  announcementEnabled: boolean;
  announcementText?: string;
  supportContact?: string;
  billingPaused: boolean;
}): Promise<void> {
  const path = 'appConfig/site';
  const brandName = clamp(input.brandName, FIELD_LIMITS.brandName);
  if (brandName.length < 1) {
    throw new Error('Please enter an app brand name.');
  }

  const data: Record<string, unknown> = {
    brandName,
    announcementEnabled: Boolean(input.announcementEnabled),
    announcementText: clamp(input.announcementText || '', FIELD_LIMITS.announcementText),
    supportContact: clamp(input.supportContact || '', FIELD_LIMITS.supportContact),
    billingPaused: Boolean(input.billingPaused),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'appConfig', 'site'), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
