import type { Timestamp } from 'firebase/firestore';

export type LanguageCode = 'en' | 'es' | 'fr' | 'de' | 'ar' | 'ur' | 'zh' | 'ja';
export type ThemeMode = 'light' | 'dark';
export type FocusArea = 'support' | 'operations' | 'sales' | 'product' | 'general';

export type TicketCategory = 'billing' | 'technical' | 'account' | 'onboarding' | 'general';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'escalated';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';
export type SentimentLevel = 'positive' | 'neutral' | 'concerned' | 'urgent';

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type TaskCategory = 'support' | 'operations' | 'product' | 'customer' | 'analytics';

export type RecommendationCategory = 'support' | 'efficiency' | 'retention' | 'language' | 'tasks';
export type RecommendationStatus = 'active' | 'accepted' | 'dismissed';

export type PaymentPlanId = 'starter' | 'growth' | 'enterprise';
export type PaymentStatus = 'pending' | 'verified' | 'rejected';

export type AnalyticsEventType =
  | 'chat_turn'
  | 'ticket_created'
  | 'ticket_resolved'
  | 'task_created'
  | 'task_completed'
  | 'recommendation_accepted'
  | 'translation_used'
  | 'payment_submitted'
  | 'payment_verified';

export type NavSection = 'overview' | 'chat' | 'support' | 'tasks' | 'insights' | 'billing' | 'admin';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  language: LanguageCode;
  theme: ThemeMode;
  focusArea?: FocusArea;
  seeded: boolean;
  jazzcashAccountTitle?: string;
  jazzcashNumber?: string;
  jazzcashIban?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PaymentRecord {
  id: string;
  ownerId: string;
  planId: PaymentPlanId;
  planName: string;
  amountPkr: number;
  senderName: string;
  senderPhone: string;
  transactionId: string;
  note?: string;
  status: PaymentStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface BillingConfig {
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
  updatedAt: Timestamp | null;
}

export interface SiteConfig {
  brandName: string;
  announcementEnabled: boolean;
  announcementText?: string;
  supportContact?: string;
  billingPaused: boolean;
  updatedAt: Timestamp | null;
}

export interface BillingPlan {
  id: PaymentPlanId;
  name: string;
  audience: string;
  amountPkr: number;
  cadence: string;
  summary: string;
}

export interface SupportTicket {
  id: string;
  ownerId: string;
  customerName: string;
  subject: string;
  message: string;
  language: LanguageCode;
  category: TicketCategory;
  priority: PriorityLevel;
  status: TicketStatus;
  sentiment: SentimentLevel;
  aiDraft?: string;
  translatedMessage?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WorkspaceTask {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: PriorityLevel;
  category: TaskCategory;
  dueDate?: string;
  assignee?: string;
  sourceTicketId?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  language: LanguageCode;
  lastMessagePreview: string;
  messageCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ConversationMessage {
  id: string;
  ownerId: string;
  conversationId: string;
  sender: 'user' | 'sara';
  text: string;
  language: LanguageCode;
  sentiment?: SentimentLevel;
  category?: TicketCategory;
  createdAt: Timestamp | null;
}

export interface Recommendation {
  id: string;
  ownerId: string;
  title: string;
  rationale: string;
  category: RecommendationCategory;
  impact: 'high' | 'medium' | 'low';
  actionLabel: string;
  suggestedTaskTitle?: string;
  status: RecommendationStatus;
  language: LanguageCode;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AnalyticsEvent {
  id: string;
  ownerId: string;
  eventType: AnalyticsEventType;
  language: LanguageCode;
  category: string;
  sentiment?: SentimentLevel;
  responseTimeSec?: number;
  createdAt: Timestamp | null;
}

export interface SuggestedAction {
  type: 'create_task' | 'create_ticket';
  label: string;
  title: string;
  detail: string;
  priority: PriorityLevel;
}

export const FIELD_LIMITS = {
  id: 128,
  displayName: 80,
  customerName: 80,
  subject: 140,
  message: 2000,
  title: 140,
  taskDescription: 1000,
  convTitle: 100,
  convPreview: 200,
  chatText: 4000,
  rationale: 600,
  actionLabel: 60,
  category: 40,
  dueDate: 32,
  assignee: 80,
  jazzcashTitle: 80,
  jazzcashNumber: 24,
  jazzcashIban: 40,
  planName: 60,
  configPlanName: 40,
  configPlanSummary: 220,
  brandName: 40,
  announcementText: 240,
  supportContact: 80,
  senderName: 80,
  senderPhone: 24,
  transactionId: 64,
  paymentNote: 400,
} as const;

export const ASSET_PATHS = {
  saraAvatar: '/assets/aistudio/hairstyle-chalamet-flow-1797773664961_e6f501d5.png',
  userAvatar: '/assets/aistudio/hairstyle-chalamet-flow-1797773664961_e6f501d5.png',
  signinBackdrop: '/assets/aistudio/hairstyle-chalamet-flow-1797773664961_e6f501d5.png',
} as const;
