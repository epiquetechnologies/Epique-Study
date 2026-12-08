import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  isRichDiagram,
  normalizeDiagramSpec,
  pickFallbackPresetForPrompt,
} from './src/utils/diagramEngine';

const PORT = 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Geography',
  'History',
  'English',
  'Economics',
] as const;

const GEMINI_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

const UNSAFE_QUERY_RE =
  /\b(nsfw|porn|xxx|nude|naked|erotic|gore|beheading|suicide|self-harm|bomb|weapon\s*making|methamphetamine|cocaine)\b/i;

const TUTOR_SYSTEM_INSTRUCTION = `You are Epique Study, an interactive, patient, strictly educational and child-safe AI teacher aligned to examination syllabi (ZIMSEC O/A-Level, Cambridge IGCSE, IB Diploma, and General).
Safety & Curriculum Guardrail:
- Only teach legitimate educational, scientific, mathematical, historical, literary, economic, computing, and study-skills material.
- Refuse unsafe, explicit, violent, self-harm, illicit, or harmful requests politely and redirect to safe academic study.

Respond ONLY with valid JSON (no markdown fences outside strings). Keep prose crisp and focused (220–420 words) for fast responses.

Required JSON keys:
- "sessionTitle": Specific 3–6 word title (e.g. "Human Heart Double Circulation", "Solving Quadratic Equations"). Never "New Chat".
- "detectedSubject": One of ["Mathematics", "Physics", "Chemistry", "Biology", "Computer Science", "Geography", "History", "English", "Economics"].
- "imageSearchQuery": Optional 2–5 word educational Wikimedia search phrase when a reference photo/diagram helps; else "".
- "replyMarkdown": Textbook-grade Markdown with LaTeX ($...$ inline, $$...$$ block) and one short closing Socratic question.
- "keywords": 2–5 key terms verbatim from replyMarkdown: [{"term": "...", "definition": "..."}].
- "widgets": 1–2 interactive study tools from:
  - "multiple_choice": {"id","kind":"multiple_choice","title","question","options":[...],"correctIndex":0,"explanation"}
  - "select_blank": {"id","kind":"select_blank","title","promptParts":[...],"blanks":[{"options":[...],"correctOption":"..."}],"explanation"}
  - "sort_order": {"id","kind":"sort_order","title","instruction","correctItems":[...],"explanation"}
  - "structured_breakdown": {"id","kind":"structured_breakdown","title","markTotal":4,"steps":[{"label":"(a)","prompt":"...","answer":"..."}]}
  - "code_runner": {"id","kind":"code_runner","title","language":"python"|"javascript"|"pseudocode"|"sql","code":"...","expectedOutput":"...","explanation":"...","hint":"..."} (PREFER for Computer Science & algorithms!)
- "shouldDrawDiagram": boolean. ALWAYS true when the student asks to draw/illustrate/graph/diagram OR for Biology anatomy, Math parabolas/geometry, Physics forces/waves/circuits, Chemistry molecules/titration, Geography plates/rivers, or CS binary trees/search.
- "diagram": When shouldDrawDiagram=true, provide {"title","subject","caption","steps":[...]} in 800x520 SVG coordinates (x in [36,764], y in [36,484], +Y is downward so plot higher math Y values at smaller SVG Y!). Include 12–28 well-spaced primitives: axes ("arrow"), smooth "curve" or Bézier "path" ("M ... C ... Z"), "circle", "ellipse", "rect", "polygon", and non-overlapping "text" labels. Never emit just 1 axis arrow for a graph!`;

function extractJsonText(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : firstBrace !== -1
        ? cleaned.slice(firstBrace)
        : cleaned;

  try {
    return JSON.parse(jsonSlice) as Record<string, unknown>;
  } catch {
    // Attempt best-effort closure of truncated free-tier JSON responses
    let repaired = jsonSlice.replace(/,\s*$/, '');
    let inString = false;
    let escaped = false;
    const stack: string[] = [];

    for (let i = 0; i < repaired.length; i++) {
      const ch = repaired[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === '{') stack.push('}');
        else if (ch === '[') stack.push(']');
        else if ((ch === '}' || ch === ']') && stack.length > 0) stack.pop();
      }
    }
    if (inString) repaired += '"';
    repaired = repaired.replace(/,\s*$/, '');
    while (stack.length > 0) {
      repaired += stack.pop();
    }
    try {
      return JSON.parse(repaired) as Record<string, unknown>;
    } catch {
      // Fallback: extract replyMarkdown if present in partial text
      const replyMatch = raw.match(/"replyMarkdown"\s*:\s*"((?:[^"\\]|\\.)*)/);
      if (replyMatch?.[1]) {
        const unescaped = replyMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
        return {
          sessionTitle: 'Study Session',
          detectedSubject: 'Mathematics',
          replyMarkdown: unescaped,
          shouldDrawDiagram: false,
        };
      }
      throw new Error('Failed to parse structured JSON from AI response (503)');
    }
  }
}

function parseApiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error?.message) {
      return {
        status: parsed.error.code && parsed.error.code >= 400 ? parsed.error.code : 500,
        message: parsed.error.message,
      };
    }
  } catch {
    // Not JSON
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return { status: 503, message: 'The AI tutor is temporarily busy. Please try again in a moment.' };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'Rate limit reached. Please wait a few seconds and retry.' };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('PERMISSION_DENIED')) {
    return { status: 403, message: 'Please verify GEMINI_API_KEY in Settings > Secrets.' };
  }
  return { status: 500, message: raw || 'Failed to reach Gemini tutor.' };
}

function isTransientError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET')
  );
}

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

export interface SafeEducationalImage {
  url: string;
  title: string;
  source: string;
  caption?: string;
}

export interface SafeEducationalResource {
  id: string;
  title: string;
  snippet: string;
  url: string;
  source: 'Wikipedia' | 'Open Library' | 'OpenAlex' | 'PubChem';
  meta?: string;
}

const IMAGE_SEARCH_CACHE = new Map<string, { ts: number; data: SafeEducationalImage[] }>();
const RESOURCE_SEARCH_CACHE = new Map<string, { ts: number; data: SafeEducationalResource[] }>();
const CACHE_TTL_MS = 1000 * 60 * 15;

/**
 * Strictly allowlisted educational image search via English Wikipedia / Wikimedia Commons.
 * Filters out unsafe queries, verifies HTTPS upload.wikimedia.org URLs, and caches in memory.
 */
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

  const results: SafeEducationalImage[] = [];

  const cleanedQuery = q.replace(/[,&/()+]+/g, ' ').replace(/\s+/g, ' ').trim();
  const simplifiedQuery = cleanedQuery
    .split(' ')
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .join(' ');

  const fetchWikiImages = async (searchStr: string) => {
    try {
      const wikiUrl = new URL('https://en.wikipedia.org/w/api.php');
      wikiUrl.searchParams.set('action', 'query');
      wikiUrl.searchParams.set('generator', 'search');
      wikiUrl.searchParams.set('gsrsearch', searchStr);
      wikiUrl.searchParams.set('gsrlimit', String(Math.min(6, limit + 2)));
      wikiUrl.searchParams.set('prop', 'pageimages|description');
      wikiUrl.searchParams.set('piprop', 'thumbnail');
      wikiUrl.searchParams.set('pithumbsize', '720');
      wikiUrl.searchParams.set('format', 'json');
      wikiUrl.searchParams.set('origin', '*');

      const resp = await fetch(wikiUrl.toString(), {
        headers: { 'User-Agent': 'EpiqueStudy/1.0 (Educational Study App)' },
        signal: AbortSignal.timeout(3000),
      });

      if (resp.ok) {
        const data = (await resp.json()) as {
          query?: {
            pages?: Record<
              string,
              {
                title?: string;
                description?: string;
                thumbnail?: { source?: string };
              }
            >;
          };
        };
        const pages = Object.values(data.query?.pages ?? {});
        for (const page of pages) {
          const src = page.thumbnail?.source;
          if (!src || !src.startsWith('https://upload.wikimedia.org/')) continue;
          if (src.endsWith('.ogv') || src.endsWith('.webm')) continue;
          if (UNSAFE_QUERY_RE.test(`${page.title || ''} ${page.description || ''}`)) continue;
          if (results.some((r) => r.url === src)) continue;
          results.push({
            url: src,
            title: (page.title || searchStr).slice(0, 100),
            source: 'Wikipedia / Wikimedia Commons',
            caption: page.description ? page.description.slice(0, 160) : undefined,
          });
          if (results.length >= limit) break;
        }
      }
    } catch {
      // Graceful fallback when Wikipedia search is slow or offline
    }
  };

  await fetchWikiImages(cleanedQuery || q);

  if (results.length === 0 && simplifiedQuery && simplifiedQuery !== cleanedQuery) {
    await fetchWikiImages(simplifiedQuery);
  }

  if (results.length < limit) {
    try {
      const commonsQuery = simplifiedQuery || cleanedQuery || q;
      const commonsUrl = new URL('https://commons.wikimedia.org/w/api.php');
      commonsUrl.searchParams.set('action', 'query');
      commonsUrl.searchParams.set('generator', 'search');
      commonsUrl.searchParams.set('gsrnamespace', '6');
      commonsUrl.searchParams.set('gsrsearch', `${commonsQuery} filetype:bitmap`);
      commonsUrl.searchParams.set('gsrlimit', String(limit + 2));
      commonsUrl.searchParams.set('prop', 'imageinfo');
      commonsUrl.searchParams.set('iiprop', 'url|mime');
      commonsUrl.searchParams.set('iiurlwidth', '720');
      commonsUrl.searchParams.set('format', 'json');
      commonsUrl.searchParams.set('origin', '*');

      const cResp = await fetch(commonsUrl.toString(), {
        headers: { 'User-Agent': 'EpiqueStudy/1.0 (Educational Study App)' },
        signal: AbortSignal.timeout(3000),
      });

      if (cResp.ok) {
        const cData = (await cResp.json()) as {
          query?: {
            pages?: Record<
              string,
              {
                title?: string;
                imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
              }
            >;
          };
        };
        const pages = Object.values(cData.query?.pages ?? {});
        for (const page of pages) {
          const info = page.imageinfo?.[0];
          const src = info?.thumburl || info?.url;
          if (!src || !src.startsWith('https://upload.wikimedia.org/')) continue;
          if (info?.mime && !info.mime.startsWith('image/')) continue;
          if (results.some((r) => r.url === src)) continue;
          const cleanTitle = (page.title || q)
            .replace(/^File:/i, '')
            .replace(/\.[a-zA-Z0-9]+$/, '')
            .replace(/_/g, ' ')
            .slice(0, 100);
          if (UNSAFE_QUERY_RE.test(cleanTitle)) continue;
          results.push({
            url: src,
            title: cleanTitle,
            source: 'Wikimedia Commons',
          });
          if (results.length >= limit) break;
        }
      }
    } catch {
      // ignore
    }
  }

  IMAGE_SEARCH_CACHE.set(cacheKey, { ts: Date.now(), data: results });
  return results;
}

/**
 * Allowlisted multi-source educational resources API (Wikipedia REST, Open Library, OpenAlex, PubChem).
 */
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

  const wikiTask = async (): Promise<SafeEducationalResource[]> => {
    const out: SafeEducationalResource[] = [];
    const searchUrl = new URL('https://en.wikipedia.org/w/api.php');
    searchUrl.searchParams.set('action', 'query');
    searchUrl.searchParams.set('list', 'search');
    searchUrl.searchParams.set('srsearch', q);
    searchUrl.searchParams.set('srlimit', '3');
    searchUrl.searchParams.set('format', 'json');
    searchUrl.searchParams.set('origin', '*');
    const resp = await fetch(searchUrl.toString(), {
      headers,
      signal: AbortSignal.timeout(2200),
    });
    if (!resp.ok) return out;
    const data = (await resp.json()) as {
      query?: { search?: Array<{ pageid: number; title: string; snippet: string }> };
    };
    for (const item of data.query?.search ?? []) {
      const cleanSnippet = item.snippet.replace(/<[^>]+>/g, '').trim();
      if (UNSAFE_QUERY_RE.test(`${item.title} ${cleanSnippet}`)) continue;
      out.push({
        id: `wiki_${item.pageid}`,
        title: item.title,
        snippet: cleanSnippet.slice(0, 220),
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
        source: 'Wikipedia',
        meta: 'Encyclopedia Article',
      });
    }
    return out;
  };

  const openLibraryTask = async (): Promise<SafeEducationalResource[]> => {
    const out: SafeEducationalResource[] = [];
    const olUrl = new URL('https://openlibrary.org/search.json');
    olUrl.searchParams.set('q', q);
    olUrl.searchParams.set('limit', '3');
    olUrl.searchParams.set('fields', 'key,title,author_name,first_publish_year,subject');
    const resp = await fetch(olUrl.toString(), {
      headers,
      signal: AbortSignal.timeout(2500),
    });
    if (!resp.ok) return out;
    const data = (await resp.json()) as {
      docs?: Array<{
        key?: string;
        title?: string;
        author_name?: string[];
        first_publish_year?: number;
        subject?: string[];
      }>;
    };
    for (const doc of data.docs ?? []) {
      if (!doc.key || !doc.title) continue;
      if (UNSAFE_QUERY_RE.test(doc.title)) continue;
      const authors = doc.author_name?.slice(0, 2).join(', ') || 'Academic Textbook';
      const subj = doc.subject?.slice(0, 2).join(' · ') || 'Open Educational Book';
      out.push({
        id: `ol_${doc.key}`,
        title: doc.title.slice(0, 120),
        snippet: `${authors}${doc.first_publish_year ? ` (${doc.first_publish_year})` : ''} — ${subj}`,
        url: `https://openlibrary.org${doc.key}`,
        source: 'Open Library',
        meta: doc.first_publish_year ? String(doc.first_publish_year) : 'Reference Book',
      });
    }
    return out;
  };

  const openAlexTask = async (): Promise<SafeEducationalResource[]> => {
    const out: SafeEducationalResource[] = [];
    const oaUrl = new URL('https://api.openalex.org/works');
    oaUrl.searchParams.set('search', q);
    oaUrl.searchParams.set('per-page', '3');
    oaUrl.searchParams.set('filter', 'is_oa:true');
    const resp = await fetch(oaUrl.toString(), {
      headers,
      signal: AbortSignal.timeout(2500),
    });
    if (!resp.ok) return out;
    const data = (await resp.json()) as {
      results?: Array<{
        id?: string;
        title?: string;
        publication_year?: number;
        cited_by_count?: number;
        primary_location?: { landing_page_url?: string; source?: { display_name?: string } };
      }>;
    };
    for (const work of data.results ?? []) {
      if (!work.title || UNSAFE_QUERY_RE.test(work.title)) continue;
      const landingUrl = work.primary_location?.landing_page_url || work.id;
      if (!landingUrl || !landingUrl.startsWith('https://')) continue;
      const journal = work.primary_location?.source?.display_name || 'Open Access Paper';
      out.push({
        id: `oa_${work.id?.split('/').pop() || Math.random()}`,
        title: work.title.slice(0, 130),
        snippet: `${journal}${work.publication_year ? ` · ${work.publication_year}` : ''}${typeof work.cited_by_count === 'number' ? ` · ${work.cited_by_count} citations` : ''}`,
        url: landingUrl,
        source: 'OpenAlex',
        meta: 'Open Research',
      });
    }
    return out;
  };

  const pubChemTask = async (): Promise<SafeEducationalResource[]> => {
    const cleanTerm = q.split(/\s+/).slice(0, 2).join(' ').trim();
    if (!cleanTerm || cleanTerm.length < 3) return [];
    const pcUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(cleanTerm)}/property/MolecularFormula,MolecularWeight,IUPACName/JSON`;
    const resp = await fetch(pcUrl, {
      headers,
      signal: AbortSignal.timeout(1800),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      PropertyTable?: {
        Properties?: Array<{
          CID?: number;
          MolecularFormula?: string;
          MolecularWeight?: string | number;
          IUPACName?: string;
        }>;
      };
    };
    const p = data.PropertyTable?.Properties?.[0];
    if (!p?.CID) return [];
    return [
      {
        id: `pc_${p.CID}`,
        title: `${cleanTerm} (${p.MolecularFormula || 'Compound'})`,
        snippet: `IUPAC: ${p.IUPACName || cleanTerm} · Molar Mass: ${p.MolecularWeight || '?'} g/mol`,
        url: `https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`,
        source: 'PubChem',
        meta: 'Chemistry Data',
      },
    ];
  };

  const settled = await Promise.allSettled([
    wikiTask(),
    openLibraryTask(),
    openAlexTask(),
    pubChemTask(),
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

async function generateTutorWithRetry(
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
) {
  const jsonPromptConfig = {
    systemInstruction: TUTOR_SYSTEM_INSTRUCTION,
    responseMimeType: 'application/json',
  };

  const attempts = [
    {
      model: 'gemini-3.1-flash-lite',
      config: jsonPromptConfig,
      timeoutMs: 10500,
      delayMs: 650,
    },
    {
      model: 'gemini-4-hydrogen',
      config: { ...jsonPromptConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      timeoutMs: 12500,
      delayMs: 1150,
    },
    {
      model: 'gemini-3.1-flash-lite',
      config: jsonPromptConfig,
      timeoutMs: 10500,
      delayMs: 0,
    },
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: attempts[i].model,
          contents: { parts },
          config: attempts[i].config,
        }),
        attempts[i].timeoutMs,
        attempts[i].model,
      );
      return response;
    } catch (err) {
      lastError = err;
      const parsed = parseApiError(err);
      console.warn(
        `Tutor model ${attempts[i].model} attempt ${i + 1} failed (${parsed.status}): ${parsed.message}`,
      );
      const canFallback =
        isTransientError(err) || parsed.status === 404 || parsed.status === 400;
      if (!canFallback || i === attempts.length - 1) {
        throw err;
      }
      if (attempts[i].delayMs > 0) {
        await sleep(attempts[i].delayMs);
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/ai/tts/capabilities', (_req, res) => {
    res.json({
      gemini: Boolean(process.env.GEMINI_API_KEY),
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
        error: 'Only safe, educational search queries are supported in Epique Study.',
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
        error: 'Only safe, educational search queries are supported in Epique Study.',
      });
    }
    const [images, resources] = await Promise.all([
      searchSafeEducationalImages(q, 4),
      searchSafeEducationalResources(q),
    ]);
    return res.json({ images, resources });
  });

  app.post('/api/ai/tutor', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    try {
      const {
        prompt,
        courseTitle,
        subject,
        courseSubject,
        syllabus = 'ZIMSEC',
        history = [],
        whiteboardImageBase64,
        attachments = [],
        autoDrawDiagrams = true,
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
            'Epique Study is dedicated strictly to safe, educational learning across school and university subjects. Let us focus on a syllabus topic in Mathematics, Science, Humanities, or Computing — what would you like to study next?',
          keywords: [],
          widgets: [],
        });
      }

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

      const textPrompt = [
        `Session: ${typeof courseTitle === 'string' ? courseTitle : 'New Session'} (Subject hint: ${resolvedSubject}) · Syllabus: ${resolvedSyllabus}`,
        autoDrawDiagrams
          ? 'Whiteboard: ENABLED (when visually helpful or requested, include rich 12–28 step 800x520 SVG diagram with curve/path + labels).'
          : 'Whiteboard: ON DEMAND (draw if asked to illustrate/graph/diagram).',
        historySummary ? `Recent context:\n${historySummary}` : '',
        attachmentTextSnippets.length > 0 ? attachmentTextSnippets.join('\n\n') : '',
        `Student: ${prompt.trim()}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      parts.push({ text: textPrompt });

      const response = await generateTutorWithRetry(parts);
      const rawText = response.text ?? '{}';
      const parsed = extractJsonText(rawText);

      // Ensure valid detectedSubject & sessionTitle
      const subjectStr = typeof parsed.detectedSubject === 'string' ? parsed.detectedSubject : resolvedSubject;
      const matchedSubject =
        ALLOWED_SUBJECTS.find((s) => s.toLowerCase() === subjectStr.toLowerCase()) ||
        (ALLOWED_SUBJECTS.includes(resolvedSubject as (typeof ALLOWED_SUBJECTS)[number])
          ? resolvedSubject
          : 'Mathematics');
      parsed.detectedSubject = matchedSubject;

      if (typeof parsed.sessionTitle !== 'string' || !parsed.sessionTitle.trim()) {
        parsed.sessionTitle = prompt.trim().slice(0, 44);
      } else {
        parsed.sessionTitle = parsed.sessionTitle.trim().slice(0, 80);
      }

      // Normalize AI diagram or supply a curated fallback when thin/broken or visually requested
      const explicitlyRequestedVisual = /\b(draw|illustrate|diagram|sketch|show me|graph|plot|parabola|cross[- ]section|anatom)\b/i.test(
        prompt,
      );
      const asksParabola = /\b(parabola|quadratic)\b/i.test(prompt);
      let normalized = parsed.diagram ? normalizeDiagramSpec(parsed.diagram) : null;
      const missingParabolaCurve =
        asksParabola &&
        normalized &&
        !normalized.steps.some((s) => s.kind === 'curve' || s.kind === 'path');

      if (
        (!normalized || !isRichDiagram(normalized) || missingParabolaCurve) &&
        (parsed.shouldDrawDiagram || explicitlyRequestedVisual)
      ) {
        const presetFallback = pickFallbackPresetForPrompt(prompt, matchedSubject);
        if (presetFallback) {
          normalized = presetFallback;
          parsed.shouldDrawDiagram = true;
        }
      }
      if (normalized && normalized.steps.length >= 2) {
        parsed.diagram = normalized;
        parsed.shouldDrawDiagram = true;
      } else {
        delete parsed.diagram;
        parsed.shouldDrawDiagram = false;
      }

      // Optional Wikimedia educational reference images (strictly time-capped so tutor never stalls)
      const searchPhrase =
        typeof parsed.imageSearchQuery === 'string' && parsed.imageSearchQuery.trim()
          ? parsed.imageSearchQuery.trim()
          : explicitlyRequestedVisual
            ? `${prompt.trim().slice(0, 60)} ${matchedSubject}`
            : '';

      if (searchPhrase && !UNSAFE_QUERY_RE.test(searchPhrase)) {
        try {
          const refImages = await withTimeout(
            searchSafeEducationalImages(searchPhrase, 2),
            1700,
            'image-search',
          );
          if (refImages.length > 0) {
            parsed.referenceImages = refImages;
          }
        } catch {
          // Non-fatal: continue smoothly without image enrichment
        }
      }

      // Sanitize keywords and interactive widgets defensively
      if (Array.isArray(parsed.keywords)) {
        parsed.keywords = parsed.keywords.filter(
          (k: unknown): k is { term: string; definition: string } =>
            Boolean(
              k &&
                typeof k === 'object' &&
                typeof (k as { term?: unknown }).term === 'string' &&
                typeof (k as { definition?: unknown }).definition === 'string',
            ),
        );
      }

      if (Array.isArray(parsed.widgets)) {
        const nowId = Date.now();
        parsed.widgets = parsed.widgets.filter((w: unknown, idx: number) => {
          if (!w || typeof w !== 'object') return false;
          const obj = w as Record<string, unknown>;
          if (!obj.id || typeof obj.id !== 'string') {
            obj.id = `w_${nowId}_${idx}`;
          }
          if (obj.kind === 'multiple_choice') {
            return (
              typeof obj.question === 'string' &&
              Array.isArray(obj.options) &&
              obj.options.length >= 2 &&
              typeof obj.correctIndex === 'number'
            );
          }
          if (obj.kind === 'select_blank') {
            return (
              Array.isArray(obj.promptParts) &&
              Array.isArray(obj.blanks) &&
              obj.blanks.length >= 1
            );
          }
          if (obj.kind === 'sort_order') {
            return (
              typeof obj.instruction === 'string' &&
              Array.isArray(obj.correctItems) &&
              obj.correctItems.length >= 2
            );
          }
          if (obj.kind === 'structured_breakdown') {
            return (
              typeof obj.title === 'string' &&
              Array.isArray(obj.steps) &&
              obj.steps.length >= 1
            );
          }
          if (obj.kind === 'code_runner') {
            return (
              typeof obj.code === 'string' &&
              obj.code.trim().length > 0 &&
              typeof obj.language === 'string'
            );
          }
          return false;
        });
      }

      return res.json(parsed);
    } catch (error) {
      const { status, message } = parseApiError(error);
      console.error('Tutor API error:', status, message);
      return res.status(status).json({ error: message });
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
        (provider === 'elevenlabs' || (!process.env.GEMINI_API_KEY && process.env.ELEVENLABS_API_KEY)) &&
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

      if (process.env.GEMINI_API_KEY) {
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
    if (!process.env.GEMINI_API_KEY) {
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
    console.log(`Epique Study server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
