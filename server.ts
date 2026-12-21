import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  ar: 'Arabic',
  ur: 'Urdu',
  zh: 'Simplified Chinese',
  ja: 'Japanese',
};

function sanitizeLanguage(code: unknown): string {
  if (typeof code === 'string' && code in LANGUAGE_NAMES) {
    return code;
  }
  return 'en';
}

function clampString(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function parseApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Please check that GEMINI_API_KEY is configured properly in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached. Please wait a moment and try again.',
    };
  }
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'GEMINI_API_KEY is missing from the server environment. Please add it in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message: raw.length > 200 ? 'The AI service returned an error. Please try again.' : raw,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'Sara AI Assistant' });
});

app.post('/api/sara/chat', async (req, res) => {
  try {
    const message = clampString(req.body?.message, 2500);
    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const language = sanitizeLanguage(req.body?.language);
    const langName = LANGUAGE_NAMES[language];
    const mode = clampString(req.body?.mode, 32) || 'general';
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
    const contextSummary = clampString(req.body?.workspaceContext, 1200);

    const historyText = history
      .map((item: { sender?: string; text?: string }) => {
        const who = item.sender === 'sara' ? 'Sara' : 'User';
        return `${who}: ${clampString(item.text, 600)}`;
      })
      .join('\n');

    const systemInstruction = `You are Sara, a poised, empathetic, and highly capable AI Assistant covering customer support, task management, personalized recommendations, and operations analytics.
Respond in ${langName} (language code: "${language}"). If the user writes in another language, still answer clearly in ${langName} while noting the detectedLanguage code accurately.
Mode context: ${mode}.
Keep replies concise, practical, structured, and genuinely helpful (2-5 clear sentences or brief bullets when useful). Never invent fake system IDs or pretend you executed an external payment/database action — instead, propose concrete suggestedActions that the user can click to create a task or ticket right inside Sara.
${contextSummary ? `Current workspace context:\n${contextSummary}` : ''}`;

    const prompt = historyText
      ? `Recent conversation:\n${historyText}\n\nLatest user message:\n${message}`
      : message;

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description: `Sara's helpful response written strictly in ${langName}.`,
            },
            detectedLanguage: {
              type: 'string',
              enum: ['en', 'es', 'fr', 'de', 'ar', 'ur', 'zh', 'ja'],
            },
            sentiment: {
              type: 'string',
              enum: ['positive', 'neutral', 'concerned', 'urgent'],
            },
            category: {
              type: 'string',
              enum: ['billing', 'technical', 'account', 'onboarding', 'general'],
            },
            suggestedActions: {
              type: 'array',
              description: '0 to 2 concise follow-up actions the user can execute in one click.',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['create_task', 'create_ticket'] },
                  label: { type: 'string' },
                  title: { type: 'string' },
                  detail: { type: 'string' },
                  priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
                },
                required: ['type', 'label', 'title', 'detail', 'priority'],
              },
            },
          },
          required: ['reply', 'detectedLanguage', 'sentiment', 'category', 'suggestedActions'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response from Sara AI model.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({
      reply: clampString(parsed.reply, 4000),
      detectedLanguage: sanitizeLanguage(parsed.detectedLanguage || language),
      sentiment: ['positive', 'neutral', 'concerned', 'urgent'].includes(parsed.sentiment)
        ? parsed.sentiment
        : 'neutral',
      category: ['billing', 'technical', 'account', 'onboarding', 'general'].includes(parsed.category)
        ? parsed.category
        : 'general',
      suggestedActions: Array.isArray(parsed.suggestedActions)
        ? parsed.suggestedActions.slice(0, 2).map((act: Record<string, unknown>) => ({
            type: act.type === 'create_ticket' ? 'create_ticket' : 'create_task',
            label: clampString(act.label, 48) || 'Add Action',
            title: clampString(act.title, 120) || 'Follow-up action',
            detail: clampString(act.detail, 500),
            priority: ['low', 'medium', 'high', 'urgent'].includes(String(act.priority))
              ? String(act.priority)
              : 'medium',
          }))
        : [],
    });
  } catch (err) {
    const parsed = parseApiError(err);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

app.post('/api/sara/draft-ticket-reply', async (req, res) => {
  try {
    const subject = clampString(req.body?.subject, 160);
    const message = clampString(req.body?.message, 2000);
    const customerName = clampString(req.body?.customerName, 80) || 'Customer';
    const tone = ['empathetic', 'concise', 'formal'].includes(req.body?.tone) ? req.body.tone : 'empathetic';
    const language = sanitizeLanguage(req.body?.language);
    const langName = LANGUAGE_NAMES[language];

    if (!subject && !message) {
      res.status(400).json({ error: 'Ticket details are required.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: `Customer: ${customerName}\nSubject: ${subject}\nMessage: ${message}\nPreferred tone: ${tone}\nWrite the reply in: ${langName}.`,
      system_instruction:
        `You are Sara, a senior customer support specialist. Draft a clear, accurate, empathetic customer reply in ${langName} with a ${tone} tone. Address the customer by name, acknowledge their issue directly, propose concrete next steps, and sign off cleanly as "Sara, Support Team".`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            draft: { type: 'string' },
            suggestedTaskTitle: { type: 'string' },
            priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
            sentiment: { type: 'string', enum: ['positive', 'neutral', 'concerned', 'urgent'] },
          },
          required: ['draft', 'suggestedTaskTitle', 'priority', 'sentiment'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      draft: clampString(parsed.draft, 2000),
      suggestedTaskTitle: clampString(parsed.suggestedTaskTitle, 140),
      priority: ['low', 'medium', 'high', 'urgent'].includes(parsed.priority) ? parsed.priority : 'medium',
      sentiment: ['positive', 'neutral', 'concerned', 'urgent'].includes(parsed.sentiment)
        ? parsed.sentiment
        : 'neutral',
    });
  } catch (err) {
    const parsed = parseApiError(err);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

app.post('/api/sara/translate', async (req, res) => {
  try {
    const text = clampString(req.body?.text, 2000);
    const targetLanguage = sanitizeLanguage(req.body?.targetLanguage);
    const langName = LANGUAGE_NAMES[targetLanguage];

    if (!text) {
      res.status(400).json({ error: 'Text to translate is required.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: `Translate the following customer support message accurately into ${langName}. Preserve meaning, tone, and formatting:\n\n${text}`,
      system_instruction: `You are a professional multilingual translator. Return only the clean translated text and detected source language code.`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            translatedText: { type: 'string' },
            sourceLanguage: {
              type: 'string',
              enum: ['en', 'es', 'fr', 'de', 'ar', 'ur', 'zh', 'ja'],
            },
          },
          required: ['translatedText', 'sourceLanguage'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json({
      translatedText: clampString(parsed.translatedText, 2000),
      sourceLanguage: sanitizeLanguage(parsed.sourceLanguage),
      targetLanguage,
    });
  } catch (err) {
    const parsed = parseApiError(err);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

app.post('/api/sara/recommendations', async (req, res) => {
  try {
    const language = sanitizeLanguage(req.body?.language);
    const langName = LANGUAGE_NAMES[language];
    const focusArea = clampString(req.body?.focusArea, 40) || 'support';
    const tickets = Array.isArray(req.body?.tickets) ? req.body.tickets.slice(0, 12) : [];
    const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, 12) : [];
    const topLanguages = Array.isArray(req.body?.topLanguages) ? req.body.topLanguages.slice(0, 6) : [];

    const contextPrompt = `Workspace snapshot:
Focus area: ${focusArea}
Active languages seen: ${topLanguages.join(', ') || langName}
Open/recent tickets (${tickets.length}): ${JSON.stringify(tickets)}
Active tasks (${tasks.length}): ${JSON.stringify(tasks)}

Generate exactly 4 distinct, specific, personalized recommendations in ${langName} grounded strictly in this workspace snapshot (or smart starter workflows if the workspace is new). Avoid generic buzzwords.`;

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: contextPrompt,
      system_instruction: `You are Sara, an operations intelligence advisor. Provide sharp, actionable, personalized recommendations strictly in ${langName}.`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  rationale: { type: 'string' },
                  category: {
                    type: 'string',
                    enum: ['support', 'efficiency', 'retention', 'language', 'tasks'],
                  },
                  impact: { type: 'string', enum: ['high', 'medium', 'low'] },
                  actionLabel: { type: 'string' },
                  suggestedTaskTitle: { type: 'string' },
                },
                required: ['title', 'rationale', 'category', 'impact', 'actionLabel', 'suggestedTaskTitle'],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const items = Array.isArray(parsed.recommendations) ? parsed.recommendations.slice(0, 4) : [];
    res.json({
      recommendations: items.map((rec: Record<string, unknown>) => ({
        title: clampString(rec.title, 140),
        rationale: clampString(rec.rationale, 600),
        category: ['support', 'efficiency', 'retention', 'language', 'tasks'].includes(String(rec.category))
          ? String(rec.category)
          : 'efficiency',
        impact: ['high', 'medium', 'low'].includes(String(rec.impact)) ? String(rec.impact) : 'medium',
        actionLabel: clampString(rec.actionLabel, 50) || 'Create Task',
        suggestedTaskTitle: clampString(rec.suggestedTaskTitle, 140) || clampString(rec.title, 140),
      })),
    });
  } catch (err) {
    const parsed = parseApiError(err);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

app.post('/api/sara/suggest-tasks', async (req, res) => {
  try {
    const goal = clampString(req.body?.goal, 1200);
    const language = sanitizeLanguage(req.body?.language);
    const langName = LANGUAGE_NAMES[language];

    if (!goal) {
      res.status(400).json({ error: 'Goal description is required.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: `Break down this operational or customer support goal into 3 to 5 concrete tasks in ${langName}:\n${goal}`,
      system_instruction: `You are Sara, a disciplined operations planner. Output clear, immediately actionable tasks strictly in ${langName}.`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            tasks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
                  category: {
                    type: 'string',
                    enum: ['support', 'operations', 'product', 'customer', 'analytics'],
                  },
                  dueDays: { type: 'integer' },
                },
                required: ['title', 'description', 'priority', 'category', 'dueDays'],
              },
            },
          },
          required: ['tasks'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks.slice(0, 5) : [];
    res.json({
      tasks: tasks.map((t: Record<string, unknown>) => ({
        title: clampString(t.title, 140),
        description: clampString(t.description, 900),
        priority: ['low', 'medium', 'high', 'urgent'].includes(String(t.priority))
          ? String(t.priority)
          : 'medium',
        category: ['support', 'operations', 'product', 'customer', 'analytics'].includes(String(t.category))
          ? String(t.category)
          : 'operations',
        dueDays: typeof t.dueDays === 'number' ? Math.max(1, Math.min(30, Math.round(t.dueDays))) : 3,
      })),
    });
  } catch (err) {
    const parsed = parseApiError(err);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sara AI Assistant server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
