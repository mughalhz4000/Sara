import type {
  LanguageCode,
  PriorityLevel,
  RecommendationCategory,
  SentimentLevel,
  SuggestedAction,
  TaskCategory,
  TicketCategory,
} from '../types';

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data as T;
}

export interface ChatResponse {
  reply: string;
  detectedLanguage: LanguageCode;
  sentiment: SentimentLevel;
  category: TicketCategory;
  suggestedActions: SuggestedAction[];
}

export interface DraftReplyResponse {
  draft: string;
  suggestedTaskTitle: string;
  priority: PriorityLevel;
  sentiment: SentimentLevel;
}

export interface TranslateResponse {
  translatedText: string;
  sourceLanguage: LanguageCode;
  targetLanguage: LanguageCode;
}

export interface GeneratedRecommendation {
  title: string;
  rationale: string;
  category: RecommendationCategory;
  impact: 'high' | 'medium' | 'low';
  actionLabel: string;
  suggestedTaskTitle: string;
}

export interface SuggestedTaskPlanItem {
  title: string;
  description: string;
  priority: PriorityLevel;
  category: TaskCategory;
  dueDays: number;
}

export function sendSaraChat(payload: {
  message: string;
  language: LanguageCode;
  mode?: string;
  history: Array<{ sender: 'user' | 'sara'; text: string }>;
  workspaceContext?: string;
}): Promise<ChatResponse> {
  return postJson<ChatResponse>('/api/sara/chat', payload);
}

export function draftTicketReply(payload: {
  customerName: string;
  subject: string;
  message: string;
  language: LanguageCode;
  tone: 'empathetic' | 'concise' | 'formal';
}): Promise<DraftReplyResponse> {
  return postJson<DraftReplyResponse>('/api/sara/draft-ticket-reply', payload);
}

export function translateText(payload: {
  text: string;
  targetLanguage: LanguageCode;
}): Promise<TranslateResponse> {
  return postJson<TranslateResponse>('/api/sara/translate', payload);
}

export function generateRecommendations(payload: {
  language: LanguageCode;
  focusArea: string;
  tickets: Array<{ subject: string; status: string; priority: string; language: string; sentiment: string }>;
  tasks: Array<{ title: string; status: string; priority: string; category: string }>;
  topLanguages: string[];
}): Promise<{ recommendations: GeneratedRecommendation[] }> {
  return postJson('/api/sara/recommendations', payload);
}

export function suggestTasksFromGoal(payload: {
  goal: string;
  language: LanguageCode;
}): Promise<{ tasks: SuggestedTaskPlanItem[] }> {
  return postJson('/api/sara/suggest-tasks', payload);
}
