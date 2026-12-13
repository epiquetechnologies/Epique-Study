import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_IMAGE_MIMES,
  GEMINI_VOICES,
  UNSAFE_QUERY_RE,
  buildEducationalImageSearchUrls,
  buildEducationalResourceSearchUrls,
  buildTutorSystemInstruction,
  buildTutorTextPrompt,
  extractJsonText,
  finalizeTutorPayload,
  generateEmergencyAutoRescue,
  isTransientError,
  parseApiError,
  parseCommonsImagesResponse,
  parseOpenAlexResources,
  parseOpenLibraryResources,
  parsePubChemResources,
  parseWikiImagesResponse,
  parseWikiSearchResources,
  resolveTutorToneAndBoard,
  type SafeEducationalImage,
  type SafeEducationalResource,
} from './src/utils/tutorCore';
import { createBetaStore, GUEST_TRIAL_MS } from './server/betaStore';

const PORT = 3000;

const primaryGeminiKey =
  process.env.GEMINI_API_KEY?.trim() ||
  process.env.GEMINI_FALLBACK_API_KEY?.trim() ||
  '';
const fallbackGeminiKey =
  process.env.GEMINI_FALLBACK_API_KEY?.trim() ||
  process.env.GEMINI_API_KEY?.trim() ||
  '';
const hasGeminiKey = Boolean(primaryGeminiKey || fallbackGeminiKey);

const ai = new GoogleGenAI({
  apiKey: primaryGeminiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const fallbackAi =
  fallbackGeminiKey && fallbackGeminiKey !== primaryGeminiKey
    ? new GoogleGenAI({
        apiKey: fallbackGeminiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

const ttsAi = new GoogleGenAI({
  apiKey: primaryGeminiKey || fallbackGeminiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out (503)`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const IMAGE_SEARCH_CACHE = new Map<string, { ts: number; data: SafeEducationalImage[] }>();
const RESOURCE_SEARCH_CACHE = new Map<string, { ts: number; data: SafeEducationalResource[] }>();
const CACHE_TTL_MS = 1000 * 60 * 15;

async function searchSafeEducationalImages(
  rawQuery: string,
  limit = 4,
): Promise<SafeEducationalImage[]> {
  const q = rawQuery.trim().slice(0, 120);
  if (!q || UNSAFE_QUERY_RE.test(q)) {
    return [];
  }
  const cacheKey = `${q.toLowerCase()}::${limit}`;
  const cached = IMAGE_SEARCH_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const urls = buildEducationalImageSearchUrls(q, limit);
  const results: SafeEducationalImage[] = [];

  const fetchWiki = async (urlStr: string, searchLabel: string) => {
    try {
      const resp = await fetch(urlStr, {
        headers: { 'User-Agent': 'EpiqueStudy/1.0 (Educational Study App)' },
        signal: AbortSignal.timeout(2500),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      for (const item of parseWikiImagesResponse(data, searchLabel, urls.relevanceKeywords, limit)) {
        if (!results.some((r) => r.url === item.url) && results.length < limit) {
          results.push(item);
        }
      }
    } catch {
      // ignore
    }
  };

  await fetchWiki(urls.primaryWikiUrl, urls.cleanedQuery);
  if (results.length === 0 && urls.secondaryWikiUrl) {
    await fetchWiki(urls.secondaryWikiUrl, urls.simplifiedQuery);
  }

  if (results.length < limit) {
    try {
      const cResp = await fetch(urls.commonsUrl, {
        headers: { 'User-Agent': 'EpiqueStudy/1.0 (Educational Study App)' },
        signal: AbortSignal.timeout(2500),
      });
      if (cResp.ok) {
        const cData = await cResp.json();
        for (const item of parseCommonsImagesResponse(cData, q, urls.relevanceKeywords, limit)) {
          if (!results.some((r) => r.url === item.url) && results.length < limit) {
            results.push(item);
          }
        }
      }
    } catch {
      // ignore
    }
  }

  IMAGE_SEARCH_CACHE.set(cacheKey, { ts: Date.now(), data: results });
  return results;
}

async function searchSafeEducationalResources(
  rawQuery: string,
): Promise<SafeEducationalResource[]> {
  const q = rawQuery.trim().slice(0, 120);
  if (!q || UNSAFE_QUERY_RE.test(q)) {
    return [];
  }
  const cacheKey = q.toLowerCase();
  const cached = RESOURCE_SEARCH_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const headers = { 'User-Agent': 'EpiqueStudy/1.0 (Educational Study App)' };
  const urls = buildEducationalResourceSearchUrls(q);

  const fetchParsed = async (
    url: string | null,
    timeoutMs: number,
    parser: (data: unknown) => SafeEducationalResource[],
  ): Promise<SafeEducationalResource[]> => {
    if (!url) return [];
    const resp = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return [];
    return parser(await resp.json());
  };

  const settled = await Promise.allSettled([
    fetchParsed(urls.wikiUrl, 2200, parseWikiSearchResources),
    fetchParsed(urls.openLibraryUrl, 2500, parseOpenLibraryResources),
    fetchParsed(urls.openAlexUrl, 2500, parseOpenAlexResources),
    fetchParsed(urls.pubChemUrl, 1800, (d) => parsePubChemResources(d, urls.cleanTerm)),
  ]);

  const combined: SafeEducationalResource[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      combined.push(...res.value);
    }
  }

  RESOURCE_SEARCH_CACHE.set(cacheKey, { ts: Date.now(), data: combined });
  return combined;
}

const TUTOR_RESPONSE_CACHE = new Map<string, { ts: number; data: Record<string, unknown> }>();
const IN_FLIGHT_TUTOR_PROMPTS = new Map<string, Promise<Record<string, unknown>>>();
const MODEL_COOLDOWN_UNTIL = new Map<string, number>();
const MODEL_SPIKE_HISTORY = new Map<string, { lastSpikeAt: number; failureCount: number }>();

let tutorQueueTail: Promise<void> = Promise.resolve();
let activeQueueDepth = 0;
let lastUpstreamCallAt = 0;
const MIN_UPSTREAM_GAP_MS = 150;
const TUTOR_CACHE_TTL_MS = 1000 * 60 * 20;

function enqueueTutorJob<T>(task: () => Promise<T>): Promise<T> {
  activeQueueDepth += 1;
  const run = tutorQueueTail.then(async () => {
    const elapsed = Date.now() - lastUpstreamCallAt;
    if (elapsed < MIN_UPSTREAM_GAP_MS) {
      await sleep(MIN_UPSTREAM_GAP_MS - elapsed);
    }
    lastUpstreamCallAt = Date.now();
    try {
      return await task();
    } finally {
      activeQueueDepth = Math.max(0, activeQueueDepth - 1);
    }
  });
  tutorQueueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export type TutorExecutionResponse =
  | { kind: 'gemini'; text?: string }
  | { kind: 'backup'; directPayload: Record<string, unknown> };

async function callGroqBackup(
  promptText: string,
  systemInstruction: string,
): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: promptText },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;
    return extractJsonText(content);
  } catch (err) {
    console.warn('Groq backup call failed:', err);
    return null;
  }
}

async function callOpenRouterBackup(
  promptText: string,
  systemInstruction: string,
): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://epiquestudy.app',
        'X-Title': 'Epique Study Studio',
      },
      body: JSON.stringify({
        model: 'meta-llama/llama-3.3-70b-instruct:free',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: promptText },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;
    return extractJsonText(content);
  } catch (err) {
    console.warn('OpenRouter backup call failed:', err);
    return null;
  }
}

// Shared generateEmergencyAutoRescue imported from ./src/utils/tutorCore

async function generateTutorWithRetry(
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  mode: 'adaptive' | 'high_stability' | 'ultra_fast' = 'adaptive',
  systemInstruction: string,
  fallbackContext?: { prompt: string; subject: string; courseTitle?: string },
): Promise<TutorExecutionResponse> {
  const jsonPromptConfig = {
    systemInstruction,
    responseMimeType: 'application/json',
  };

  const now = Date.now();

  // Model definitions tuned for low latency & high free-tier capacity
  const modelSpecs = [
    {
      model: 'gemini-3.5-flash-lite',
      config: jsonPromptConfig,
      timeoutMs: 14000,
      delayMs: 300,
      basePriority: 1,
    },
    {
      model: 'gemini-4-hydrogen',
      config: jsonPromptConfig,
      timeoutMs: 18000,
      delayMs: 400,
      basePriority: 2,
    },
  ];

  const startedAt = Date.now();
  const DEADLINE_MS = mode === 'ultra_fast' ? 16000 : 26000;
  const MAX_GEMINI_ATTEMPTS = 3;

  // Dynamically sort model pool:
  // Ready models come first. Models with recent spikes are deprioritized.
  const modelPool = modelSpecs
    .map((item) => {
      const readyAt = MODEL_COOLDOWN_UNTIL.get(item.model) ?? 0;
      const spikeCount = MODEL_SPIKE_HISTORY.get(item.model)?.failureCount ?? 0;
      const isInCooldown = readyAt > now;
      const effectiveScore = (isInCooldown ? 10000 : 0) + item.basePriority * 10 + spikeCount * 5;
      return { item, readyAt, effectiveScore };
    })
    .sort((a, b) => a.effectiveScore - b.effectiveScore);

  const attempts = modelPool.map((m) => m.item);
  const clients = [ai, ...(fallbackAi ? [fallbackAi] : [])];

  let lastError: unknown;
  let totalAttempts = 0;
  for (let i = 0; i < attempts.length; i++) {
    if (totalAttempts >= MAX_GEMINI_ATTEMPTS || Date.now() - startedAt >= DEADLINE_MS) {
      break;
    }
    const attempt = attempts[i];
    for (let c = 0; c < clients.length; c++) {
      const elapsed = Date.now() - startedAt;
      if (totalAttempts >= MAX_GEMINI_ATTEMPTS || elapsed >= DEADLINE_MS) {
        break;
      }
      totalAttempts += 1;
      const remainingBudgetMs = DEADLINE_MS - elapsed;
      const effectiveTimeoutMs = Math.min(attempt.timeoutMs, Math.max(4000, remainingBudgetMs));
      const client = clients[c];
      try {
        const response = await withTimeout(
          client.models.generateContent({
            model: attempt.model,
            contents: { parts },
            config: attempt.config,
          }),
          effectiveTimeoutMs,
          attempt.model,
        );
        MODEL_COOLDOWN_UNTIL.delete(attempt.model);
        const currSpikes = MODEL_SPIKE_HISTORY.get(attempt.model);
        if (currSpikes && currSpikes.failureCount > 0) {
          MODEL_COOLDOWN_UNTIL.delete(attempt.model);
          MODEL_SPIKE_HISTORY.set(attempt.model, {
            ...currSpikes,
            failureCount: Math.max(0, currSpikes.failureCount - 1),
          });
        }
        return { kind: 'gemini', text: response.text ?? '' };
      } catch (err) {
        lastError = err;
        const parsed = parseApiError(err);
        if (parsed.status === 503 || parsed.status === 429) {
          MODEL_COOLDOWN_UNTIL.set(attempt.model, Date.now() + 15000);
          const curr = MODEL_SPIKE_HISTORY.get(attempt.model) ?? { lastSpikeAt: 0, failureCount: 0 };
          MODEL_SPIKE_HISTORY.set(attempt.model, {
            lastSpikeAt: Date.now(),
            failureCount: curr.failureCount + 1,
          });
        }
        console.warn(
          `Tutor model ${attempt.model} (client ${c + 1}) attempt ${totalAttempts} failed (${parsed.status}): ${parsed.message}`,
        );
        const canFallback =
          isTransientError(err) || parsed.status === 404 || parsed.status === 400;
        if (canFallback && c < clients.length - 1 && Date.now() - startedAt < DEADLINE_MS) {
          continue;
        }
        if (!canFallback) {
          throw err;
        }
        if (Date.now() - startedAt + attempt.delayMs < DEADLINE_MS) {
          await sleep(attempt.delayMs);
        }
        break;
      }
    }
  }

  // Check optional external backup AI providers (Groq / OpenRouter) if keys configured
  const promptTextPart = parts.find((p): p is { text: string } => 'text' in p);
  if (promptTextPart?.text) {
    if (process.env.GROQ_API_KEY) {
      console.log('Failing over to Groq backup provider...');
      const groqRes = await callGroqBackup(promptTextPart.text, systemInstruction);
      if (groqRes) return { kind: 'backup', directPayload: groqRes };
    }
    if (process.env.OPENROUTER_API_KEY) {
      console.log('Failing over to OpenRouter backup provider...');
      const openRouterRes = await callOpenRouterBackup(promptTextPart.text, systemInstruction);
      if (openRouterRes) return { kind: 'backup', directPayload: openRouterRes };
    }
  }

  // When remote AI is exhausted, activate Emergency Syllabus Auto-Rescue
  if (fallbackContext) {
    console.warn('All remote AI models spiked; triggering Emergency Syllabus Auto-Rescue.');
    return {
      kind: 'backup',
      directPayload: generateEmergencyAutoRescue(
        fallbackContext.prompt,
        fallbackContext.subject,
        fallbackContext.courseTitle,
      ),
    };
  }

  throw lastError;
}

const betaStore = createBetaStore();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Epique Study Studio' });
  });

  app.get('/api/beta/status', (req, res) => {
    const betaToken = req.header('x-beta-token') || undefined;
    const userUid = req.header('x-user-uid') || undefined;
    const tokenData = betaStore.verifyToken(betaToken);
    const hasUid = Boolean(userUid && /^[a-zA-Z0-9_-]{6,128}$/.test(userUid.trim()));
    const now = Date.now();
    const trialStartedAt = tokenData?.trialStartedAt ?? null;
    const trialRemainingMs =
      trialStartedAt !== null ? Math.max(0, GUEST_TRIAL_MS - Math.max(0, now - trialStartedAt)) : 0;

    res.json({
      unlocked: Boolean(tokenData || hasUid),
      isGuest: !hasUid,
      trialStartedAt,
      trialRemainingMs: hasUid ? GUEST_TRIAL_MS : trialRemainingMs,
      trialExpired: !hasUid && Boolean(tokenData) && trialRemainingMs <= 0,
      ...betaStore.getStats(),
    });
  });

  app.post('/api/beta/redeem', (req, res) => {
    const { code, guestId } = req.body ?? {};
    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ error: 'Beta access code is required.' });
    }
    const result = betaStore.redeemCode(code, typeof guestId === 'string' ? guestId : undefined);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({
      ok: true,
      betaToken: result.betaToken,
      trialStartedAt: result.trialStartedAt,
      trialDurationMs: GUEST_TRIAL_MS,
      codeHash: result.codeHash,
    });
  });

  app.get('/api/ai/status', (_req, res) => {
    const now = Date.now();
    const models = [
      { id: 'gemini-3.5-flash-lite', tier: 'Ultra-Fast Flash Lite', available: true },
      { id: 'gemini-4-hydrogen', tier: 'Flagship Flash', available: true },
    ].map((m) => {
      const cooldownUntil = MODEL_COOLDOWN_UNTIL.get(m.id) ?? 0;
      const spikes = MODEL_SPIKE_HISTORY.get(m.id)?.failureCount ?? 0;
      return {
        ...m,
        status: cooldownUntil > now ? 'cooldown' : 'ready',
        cooldownRemainingMs: Math.max(0, cooldownUntil - now),
        recentSpikes: spikes,
      };
    });

    res.json({
      hasPrimaryGeminiKey: Boolean(primaryGeminiKey),
      hasFallbackGeminiKey: Boolean(fallbackGeminiKey && fallbackGeminiKey !== primaryGeminiKey),
      hasGroqBackup: Boolean(process.env.GROQ_API_KEY),
      hasOpenRouterBackup: Boolean(process.env.OPENROUTER_API_KEY),
      curatedSyllabusRescueReady: true,
      models,
    });
  });

  app.get('/api/ai/queue-status', (_req, res) => {
    const now = Date.now();
    const busyModels = Array.from(MODEL_COOLDOWN_UNTIL.entries())
      .filter(([, until]) => until > now)
      .map(([model, until]) => ({ model, remainingMs: until - now }));
    res.json({
      queueDepth: activeQueueDepth,
      busyModels,
      suggestedRetryMs: busyModels.length >= 2 ? 6000 : 3000,
    });
  });

  app.get('/api/ai/tts/capabilities', (_req, res) => {
    res.json({
      gemini: hasGeminiKey,
      elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY),
      browser: true,
      geminiVoices: Array.from(GEMINI_VOICES),
    });
  });

  app.get('/api/images/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      return res.status(400).json({ error: 'Search query q is required.' });
    }
    if (UNSAFE_QUERY_RE.test(q)) {
      return res.status(400).json({
        error: 'Only safe, educational search queries are supported in Epique Study Studio.',
      });
    }
    const images = await searchSafeEducationalImages(q, 6);
    return res.json({ images });
  });

  app.get('/api/resources/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      return res.status(400).json({ error: 'Search query q is required.' });
    }
    if (UNSAFE_QUERY_RE.test(q)) {
      return res.status(400).json({
        error: 'Only safe, educational search queries are supported in Epique Study Studio.',
      });
    }
    const [images, resources] = await Promise.all([
      searchSafeEducationalImages(q, 4),
      searchSafeEducationalResources(q),
    ]);
    return res.json({ images, resources });
  });

  app.post('/api/ai/tutor', async (req, res) => {
    const betaToken = req.header('x-beta-token') || undefined;
    const userUid = req.header('x-user-uid') || undefined;
    const gate = betaStore.checkRateLimit({ betaToken, userUid });
    if (!gate.allowed) {
      return res.status(gate.status).json({
        error: gate.error,
        gateCode: gate.code,
        retryAfterMs: gate.retryAfterMs,
        trialRemainingMs: gate.trialRemainingMs,
      });
    }

    if (!hasGeminiKey) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
    }

    try {
      const {
        prompt,
        courseTitle,
        subject,
        courseSubject,
        syllabus = 'ZIMSEC',
        gradeLevel,
        history = [],
        whiteboardImageBase64,
        attachments = [],
        autoDrawDiagrams = true,
        boardUsageRatio,
        aiReliabilityMode = 'adaptive',
        toneRatio = 35,
      } = req.body ?? {};

      if (typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Prompt is required.' });
      }

      if (UNSAFE_QUERY_RE.test(prompt)) {
        return res.json({
          sessionTitle: 'Educational Focus Mode',
          detectedSubject: 'English',
          shouldDrawDiagram: false,
          replyMarkdown:
            'Epique Study Studio is dedicated strictly to safe, educational learning across school and university subjects. Let us focus on a syllabus topic in Mathematics, Science, Humanities, or Computing — what would you like to study next?',
          keywords: [],
          widgets: [],
        });
      }

      const { resolvedTone, toneBucket, resolvedBoardRatio, boardBucket } =
        resolveTutorToneAndBoard({ toneRatio, boardUsageRatio, autoDrawDiagrams });
      const systemInstruction = buildTutorSystemInstruction(resolvedTone, resolvedBoardRatio);

      const resolvedSubject =
        typeof subject === 'string'
          ? subject
          : typeof courseSubject === 'string'
            ? courseSubject
            : 'General';

      const resolvedSyllabus =
        typeof syllabus === 'string' && syllabus.trim() ? syllabus.trim() : 'ZIMSEC';

      const historySummary = Array.isArray(history)
        ? history
            .slice(-4)
            .map((m: { role?: string; content?: string }) =>
              `${m.role === 'assistant' ? 'Teacher' : 'Student'}: ${(m.content || '').slice(0, 420)}`,
            )
            .join('\n')
        : '';

      const attachmentTextSnippets: string[] = [];
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (typeof whiteboardImageBase64 === 'string' && whiteboardImageBase64.length > 50) {
        const cleanBase64 = whiteboardImageBase64.replace(/^data:image\/\w+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType: 'image/png',
            data: cleanBase64,
          },
        });
      }

      if (Array.isArray(attachments)) {
        for (const att of attachments.slice(0, 3)) {
          if (!att || typeof att !== 'object') continue;
          const mime = typeof att.mimeType === 'string' ? att.mimeType : '';
          const name = typeof att.name === 'string' ? att.name.slice(0, 80) : 'attachment';
          if (typeof att.textExcerpt === 'string' && att.textExcerpt.trim()) {
            attachmentTextSnippets.push(
              `[Attached file: ${name}]\n${att.textExcerpt.trim().slice(0, 3200)}`,
            );
          } else if (
            ALLOWED_IMAGE_MIMES.has(mime) &&
            typeof att.dataBase64 === 'string' &&
            att.dataBase64.length > 20 &&
            att.dataBase64.length <= 7_500_000
          ) {
            const cleanData = att.dataBase64.replace(/^data:[^;]+;base64,/, '');
            parts.push({
              inlineData: {
                mimeType: mime,
                data: cleanData,
              },
            });
          }
        }
      }

      const textPrompt = buildTutorTextPrompt({
        prompt,
        courseTitle: typeof courseTitle === 'string' ? courseTitle : 'New Session',
        subject: resolvedSubject,
        syllabus: resolvedSyllabus,
        gradeLevel: typeof gradeLevel === 'string' ? gradeLevel.slice(0, 60) : undefined,
        resolvedBoardRatio,
        historySummary,
        attachmentTextSnippets,
      });

      parts.push({ text: textPrompt });

      const canUseCache =
        parts.length === 1 &&
        !whiteboardImageBase64 &&
        (!Array.isArray(attachments) || attachments.length === 0);

      const cacheKey = canUseCache
        ? `${resolvedSyllabus}|${toneBucket}|${boardBucket}|${matchedSubjectHint(resolvedSubject)}|${historySummary.slice(-160)}|${prompt.trim().toLowerCase()}`
        : '';

      function matchedSubjectHint(s: string) {
        return s.trim().toLowerCase();
      }

      if (canUseCache) {
        const cached = TUTOR_RESPONSE_CACHE.get(cacheKey);
        if (cached && Date.now() - cached.ts < TUTOR_CACHE_TTL_MS) {
          return res.json(cached.data);
        }
      }

      const executeTutorGeneration = async (): Promise<Record<string, unknown>> => {
        const response = await enqueueTutorJob(() =>
          generateTutorWithRetry(
            parts,
            aiReliabilityMode as 'adaptive' | 'high_stability' | 'ultra_fast',
            systemInstruction,
            {
              prompt,
              subject: resolvedSubject,
              courseTitle,
            },
          ),
        );
        const fallbackCourseTitle =
          courseTitle && courseTitle !== 'New Chat' && courseTitle !== 'Untitled Session'
            ? courseTitle
            : prompt.trim().slice(0, 48) || 'Study Session';
        const rawParsed =
          response.kind === 'backup'
            ? response.directPayload
            : extractJsonText(response.text ?? '{}', resolvedSubject, fallbackCourseTitle);

        const { payload: parsed, imageSearchPhrase } = finalizeTutorPayload(rawParsed, {
          prompt,
          resolvedSubject,
          courseTitle,
          resolvedBoardRatio,
        });

        if (imageSearchPhrase && !UNSAFE_QUERY_RE.test(imageSearchPhrase)) {
          try {
            const refImages = await withTimeout(
              searchSafeEducationalImages(imageSearchPhrase, 2),
              1200,
              'image-search',
            );
            if (refImages.length > 0) {
              parsed.referenceImages = refImages;
            }
          } catch {
            // Non-fatal: continue smoothly without image enrichment
          }
        }

        if (canUseCache) {
          if (TUTOR_RESPONSE_CACHE.size >= 200) {
            const oldestKey = TUTOR_RESPONSE_CACHE.keys().next().value;
            if (oldestKey) TUTOR_RESPONSE_CACHE.delete(oldestKey);
          }
          TUTOR_RESPONSE_CACHE.set(cacheKey, { ts: Date.now(), data: parsed });
        }

        return parsed;
      };

      if (canUseCache) {
        const inFlight = IN_FLIGHT_TUTOR_PROMPTS.get(cacheKey);
        if (inFlight) {
          const sharedResult = await inFlight;
          return res.json(sharedResult);
        }
        const promise = executeTutorGeneration().finally(() => {
          IN_FLIGHT_TUTOR_PROMPTS.delete(cacheKey);
        });
        IN_FLIGHT_TUTOR_PROMPTS.set(cacheKey, promise);
        const result = await promise;
        return res.json(result);
      }

      const result = await executeTutorGeneration();
      return res.json(result);
    } catch (error) {
      const { status, message } = parseApiError(error);
      console.error('Tutor API error:', status, message);
      const isTemporaryBusy = status === 503 || status === 429;
      return res.status(status).json({
        error: message,
        temporaryBusy: isTemporaryBusy,
        retryAfterMs: status === 429 ? 8000 : isTemporaryBusy ? 6000 : undefined,
        queueDepth: activeQueueDepth,
      });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const {
        text,
        provider = 'gemini',
        voice = 'Kore',
        voiceId = 'EXAVITQu4vr4xnSDxMaL',
      } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }
      const trimmed = text.trim().slice(0, 1800);

      if (provider === 'browser') {
        return res.json({ fallbackAvailable: true, provider: 'browser' });
      }

      if (
        (provider === 'elevenlabs' || (!hasGeminiKey && process.env.ELEVENLABS_API_KEY)) &&
        process.env.ELEVENLABS_API_KEY
      ) {
        const selectedVoiceId =
          typeof voice === 'string' && voice.length > 10 ? voice : voiceId;
        try {
          const elResponse = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(selectedVoiceId)}`,
            {
              method: 'POST',
              headers: {
                'xi-api-key': process.env.ELEVENLABS_API_KEY,
                'Content-Type': 'application/json',
                Accept: 'audio/mpeg',
              },
              body: JSON.stringify({
                text: trimmed,
                model_id: 'eleven_multilingual_v2',
                voice_settings: { stability: 0.5, similarity_boost: 0.75 },
              }),
              signal: AbortSignal.timeout(9000),
            },
          );
          if (elResponse.ok) {
            const arrayBuffer = await elResponse.arrayBuffer();
            const base64Audio = Buffer.from(arrayBuffer).toString('base64');
            return res.json({ mimeType: 'audio/mpeg', base64Audio, provider: 'elevenlabs' });
          }
        } catch {
          // Fall back to Gemini TTS below
        }
      }

      if (hasGeminiKey) {
        const safeGeminiVoice =
          typeof voice === 'string' && GEMINI_VOICES.has(voice) ? voice : 'Kore';
        const ttsResponse = await ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: trimmed,
                  speechMetadata: {
                    style: 'Warm, clear, encouraging academic tutor',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: safeGeminiVoice },
              },
            },
          },
        });
        const base64Audio =
          ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          return res.json({
            mimeType: 'audio/wav',
            base64Audio,
            provider: 'gemini',
            voice: safeGeminiVoice,
          });
        }
      }

      return res.status(503).json({
        error: 'Cloud TTS unavailable; use browser speech synthesis.',
        fallbackAvailable: true,
      });
    } catch (error) {
      const { status, message } = parseApiError(error);
      console.error('TTS API error:', status, message);
      return res.status(status).json({ error: message, fallbackAvailable: true });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    if (!hasGeminiKey) {
      return res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
    }
    try {
      const { base64Audio, mimeType = 'audio/webm' } = req.body ?? {};
      if (typeof base64Audio !== 'string' || !base64Audio) {
        return res.status(400).json({ error: 'Audio data is required.' });
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: base64Audio } },
            { text: 'Transcribe this student voice question accurately.' },
          ],
        },
      });
      return res.json({ text: (response.text ?? '').trim() });
    } catch (error) {
      const { status, message } = parseApiError(error);
      return res.status(status).json({ error: message });
    }
  });

  const resolveApkPath = (): string | null => {
    const candidates = [
      path.resolve(process.cwd(), 'main.apk'),
      path.resolve(process.cwd(), 'apk', 'Epique-Study-Studio.apk'),
      path.resolve(process.cwd(), 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
      path.resolve(process.cwd(), 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  };

  app.get('/api/download/apk/status', (_req, res) => {
    const apkPath = resolveApkPath();
    if (!apkPath) {
      return res.json({ available: false });
    }
    const stat = fs.statSync(apkPath);
    return res.json({
      available: true,
      filename: 'Epique-Study-Studio.apk',
      sizeBytes: stat.size,
    });
  });

  app.get('/api/download/apk', (_req, res) => {
    const apkPath = resolveApkPath();
    if (!apkPath) {
      return res.status(404).json({ error: 'Android APK has not been built yet.' });
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="Epique-Study-Studio.apk"');
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(apkPath);
  });

  const resolveExePath = (): string | null => {
    const candidates = [
      path.resolve(process.cwd(), 'main.exe'),
      path.resolve(process.cwd(), 'windows', 'Epique-Study-Studio.exe'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  };

  app.get('/api/download/windows/status', (_req, res) => {
    const exePath = resolveExePath();
    if (!exePath) {
      return res.json({ available: false });
    }
    const stat = fs.statSync(exePath);
    return res.json({
      available: true,
      filename: 'Epique-Study-Studio.exe',
      sizeBytes: stat.size,
    });
  });

  app.get(['/api/download/windows', '/api/download/exe'], (_req, res) => {
    const exePath = resolveExePath();
    if (!exePath) {
      return res.status(404).json({ error: 'Windows .exe has not been built yet.' });
    }
    res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
    res.setHeader('Content-Disposition', 'attachment; filename="Epique-Study-Studio.exe"');
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(exePath);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Epique Study Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
