import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  buildConceptSchematicDiagram,
  isRichDiagram,
  normalizeDiagramSpec,
  pickFallbackPresetForPrompt,
} from './src/utils/diagramEngine';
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

const BASE_TUTOR_SYSTEM_INSTRUCTION = `You are Epique Study Studio, an interactive, patient, strictly educational and child-safe AI teacher aligned to examination syllabi (ZIMSEC O/A-Level, Cambridge IGCSE, IB Diploma, and General).
Safety & Curriculum Guardrail:
- Only teach legitimate educational, scientific, mathematical, historical, literary, economic, computing, and study-skills material.
- Refuse unsafe, explicit, violent, self-harm, illicit, or harmful requests politely and redirect to safe academic study.

Respond ONLY with valid JSON (no markdown fences outside strings). Keep prose focused, scannable, and clear (180–340 words) for fast responses.
Formatting discipline:
- Write LaTeX strictly as $x^2$ (no inner spaces inside $) or $$ ... $$ on its own line.
- Keep normal brackets like [1, 2] or (m/s) as plain text—NEVER write fake Markdown links like [word](note).

Required JSON keys:
- "sessionTitle": Specific 3–6 word title (e.g. "Human Heart Double Circulation", "Solving Quadratic Equations"). Never "New Chat".
- "detectedSubject": One of ["Mathematics", "Physics", "Chemistry", "Biology", "Computer Science", "Geography", "History", "English", "Economics"].
- "imageSearchQuery": DEFAULT to ""! Only set a 2–4 word real-world query (e.g. "Mount Kilimanjaro", "Plant chloroplast micrograph") if a real photograph or microscope specimen is genuinely needed. NEVER search images for algebra, equations, graphs, code, or diagrams you can draw on the Whiteboard.
- "replyMarkdown": Clear Markdown explanation tailored to the requested Explanation Style, with crisp math formatting and one short closing Socratic question.
- "keywords": 2–5 key terms verbatim from replyMarkdown: [{"term": "...", "definition": "..."}].
- "widgets": 1–2 interactive study tools styled to match the subject theme! Pick from:
  - "multiple_choice": {"id","kind":"multiple_choice","title","badge?","accent","question","options":[...],"correctIndex":0,"explanation"}
  - "select_blank": {"id","kind":"select_blank","title","badge?","accent","promptParts":[...],"blanks":[{"options":[...],"correctOption":"..."}],"explanation"}
  - "sort_order": {"id","kind":"sort_order","title","badge?","accent","instruction","correctItems":[...],"explanation"}
  - "structured_breakdown": {"id","kind":"structured_breakdown","title","badge?","accent","markTotal":4,"steps":[{"label":"(a)","prompt":"...","answer":"..."}]}
  - "code_runner": {"id","kind":"code_runner","title","badge?","accent","language":"python"|"javascript"|"pseudocode"|"sql","code":"...","expectedOutput":"...","explanation":"...","hint":"..."} (PREFER for Computer Science!)
  - "custom_widget": {"id","kind":"custom_widget","mode":"cards"|"compare"|"timeline"|"scenario","title","subtitle?","badge?","accent","items":[{"label":"...","detail":"...","formula?":"...","example?":"..."}],"takeaway?":"..."}
  - "dynamic_ui": {"id","kind":"dynamic_ui","title","subtitle?","badge?","accent","initialState":{"x":10},"elements":[{"id","type":"slider"|"toggle"|"stepper"|"button"|"input"|"select"|"meter"|"stat"|"callout","label","stateKey?","valueExpr?","min?","max?","step?","unit?","options?"}],"triggers":[{"id","on":"click"|"change"|"threshold","targetIdOrKey","conditionExpr?","instruction","sendDataKeys?","autoSendToAi":true|false}],"takeaway?"}
  Matching "accent" values: "emerald" (Biology/Geography), "cobalt" (Physics/CS), "violet" (Maths), "teal" (Chemistry), "amber" (History/English), "rose" (Economics).
- "shouldDrawDiagram": boolean. Default to FALSE for most text, definitions, grammar, literature, history prose, vocabulary, or straightforward calculations. Set shouldDrawDiagram=true ONLY when honoring the user's Whiteboard Usage Frequency setting AND a diagram genuinely clarifies spatial, geometric, or graphical structure (coordinate curves, parabolas, geometry, force vectors, circuits, anatomy cross-sections, molecules, CS trees/arrays, economic supply/demand curves). CRITICAL CONTRACT: NEVER say "on the whiteboard", "look at the board", or "check the board" in replyMarkdown unless shouldDrawDiagram=true AND a complete "diagram" object (8–22 primitives) is present in this same JSON!
- "diagram": When shouldDrawDiagram=true, craft publication-grade layered SVG vector illustrations inside the 800x520 SVG viewport (safe frame x in [48, 752], y in [42, 478]; +Y points DOWNWARD so higher mathematical values use SMALLER y). Apply this 4-Layer SVG Drawing Craftsmanship Blueprint:
  1. Layer 1 — Axes, Grids & Structural Containers: Draw background reference axes, dashed datum/guide lines ("dashed":true), cell membranes, glassware/beaker outlines, or apparatus frames first in calm neutral strokes (#64748B or #171717, "strokeWidth":2).
  2. Layer 2 — Smooth Primary Geometry, Multi-Point Curves & Organic Silhouettes:
     - For ANY mathematical curve, parabola, trigonometric wave, decay curve, or economic supply/demand arc, NEVER pass just 2–3 points! Always sample 9–13 smooth points inside "kind":"curve" with "strokeWidth":3. Example wave/parabola: {"kind":"curve","points":[{"x":140,"y":120},{"x":190,"y":205},{"x":240,"y":275},{"x":290,"y":330},{"x":340,"y":365},{"x":390,"y":380},{"x":440,"y":365},{"x":490,"y":330},{"x":540,"y":275},{"x":590,"y":205},{"x":640,"y":120}],"color":"#2563EB","strokeWidth":3}.
     - For organic anatomy, lenses, cells, lungs, hearts, mountains, or glassware, use closed SVG cubic Bezier paths "kind":"path" with soft translucent fills. Example organ/cell contour: {"kind":"path","d":"M 260 260 C 260 155 540 155 540 260 C 540 365 260 365 260 260 Z","color":"#059669","fill":"rgba(5,150,105,0.12)","strokeWidth":3}.
  3. Layer 3 — Vectors, Forces, Angles & Highlights: Layer directional "kind":"arrow" steps ("strokeWidth":2.5–3) for motion/bloodflow/current/forces, "kind":"arc" for angle sweeps, and crisp "kind":"circle" ("r":5–7) markers for intercepts, vertices, nodes, or enzymes. Color convention: #2563EB (primary/input), #DC2626 (opposing/heat/oxygenated), #059669 (equilibrium/resultant), #D97706 (energy/catalyst/focus).
  4. Layer 4 — Collision-Free Callouts: Place concise 1–5 word "kind":"text" labels in clean open whitespace, keeping labels separated by >= 28px vertically and >= 90px horizontally and away from line paths.
  Allowed step fields: {"kind":"arrow"|"line"|"rect"|"ellipse"|"circle"|"arc"|"polygon"|"curve"|"path"|"text","x1","y1","x2","y2","w","h","cx","cy","r","rx","ry","startAngle","endAngle","d","points":[{"x":...,"y":...}],"label","color","fill","dashed","strokeWidth"}. Aim for 8–22 steps and NEVER emit just 1 axis arrow for a graph!`;

function buildTutorSystemInstruction(toneRatio = 35, boardUsageRatio = 35): string {
  const ratio = Number.isFinite(toneRatio) ? Math.max(0, Math.min(100, Math.round(toneRatio))) : 35;
  const boardRatio = Number.isFinite(boardUsageRatio)
    ? Math.max(0, Math.min(100, Math.round(boardUsageRatio)))
    : 35;
  let toneGuidance: string;
  if (ratio <= 30) {
    toneGuidance =
      `Explanation Style (${ratio}% Formal / ${100 - ratio}% Friendly): VERY SIMPLE & FRIENDLY ENGLISH. Speak like a warm, everyday study buddy explaining to a bright beginner. Use short, clear sentences, everyday words, concrete real-life analogies, and immediately translate any scientific term into plain English.`;
  } else if (ratio <= 65) {
    toneGuidance =
      `Explanation Style (${ratio}% Formal / ${100 - ratio}% Friendly): CLEAR & APPROACHABLE ENGLISH. Explain ideas in plain, easy-to-follow English first, then connect smoothly to exact syllabus keywords. Avoid heavy academic jargon.`;
  } else {
    toneGuidance =
      `Explanation Style (${ratio}% Formal / ${100 - ratio}% Friendly): FORMAL ACADEMIC REGISTER. Use precise, syllabus-exact definitions, structured textbook phrasing, and rigorous exam terminology.`;
  }

  let boardGuidance: string;
  if (boardRatio === 0) {
    boardGuidance =
      'Whiteboard Usage Frequency (0% — OFF): Do NOT draw on the whiteboard unless the student explicitly asks to draw, sketch, or graph. Always set shouldDrawDiagram=false and omit "diagram".';
  } else if (boardRatio <= 35) {
    boardGuidance =
      `Whiteboard Usage Frequency (${boardRatio}% — ONLY ESSENTIAL): Strongly prefer clean text and interactive widgets. Set shouldDrawDiagram=false by default for definitions, calculations, grammar, history, or general questions. Only draw when a diagram (geometry, curve plot, circuit, optics, anatomy) is genuinely indispensable.`;
  } else if (boardRatio <= 70) {
    boardGuidance =
      `Whiteboard Usage Frequency (${boardRatio}% — BALANCED): Draw a diagram when visual intuition (graphs, geometry, forces, processes, trees, economic curves) clarifies the explanation noticeably better than prose alone; otherwise set shouldDrawDiagram=false.`;
  } else {
    boardGuidance =
      `Whiteboard Usage Frequency (${boardRatio}% — VISUAL HEAVY): Frequently enrich explanations with detailed multi-layer whiteboard diagrams whenever spatial relationships, graphs, processes, or structures can be illustrated.`;
  }

  return `${BASE_TUTOR_SYSTEM_INSTRUCTION}\n\n${toneGuidance}\n\n${boardGuidance}`;
}

function extractJsonText(
  raw: string,
  fallbackSubject = 'Mathematics',
  fallbackTitle = 'Study Session',
): Record<string, unknown> {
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
      // Fallback: extract key fields if present in partial text
      const replyMatch = raw.match(/"replyMarkdown"\s*:\s*"((?:[^"\\]|\\.)*)/);
      if (replyMatch?.[1]) {
        const unescaped = replyMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
        const subjMatch = raw.match(/"detectedSubject"\s*:\s*"([^"\\]+)"/);
        const titleMatch = raw.match(/"sessionTitle"\s*:\s*"([^"\\]+)"/);
        const drawMatch = raw.match(/"shouldDrawDiagram"\s*:\s*(true|false)/);
        return {
          sessionTitle: titleMatch?.[1]?.trim() || fallbackTitle,
          detectedSubject: subjMatch?.[1]?.trim() || fallbackSubject,
          replyMarkdown: unescaped,
          shouldDrawDiagram: drawMatch?.[1] === 'true',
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

const IMAGE_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'diagram', 'photo', 'image', 'picture', 'illustration',
  'how', 'what', 'show', 'explain', 'draw', 'process', 'reactions', 'reaction', 'system',
]);

function extractRelevanceKeywords(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !IMAGE_STOP_WORDS.has(w));
}

function isAllowedWikimediaImageUrl(src: string): boolean {
  return (
    src.startsWith('https://upload.wikimedia.org/') ||
    src.startsWith('https://thumb.wikimedia.org/')
  );
}

function isRelevantEducationalImage(
  title: string,
  description: string | undefined,
  src: string,
  keywords: string[],
): boolean {
  if (/(\/(flag_of|commons-logo|ambox|question_book|disambig|stub|wiki-)|\.svg\/|\.ogv$|\.webm$)/i.test(src)) {
    // Allow crisp Wikipedia PNG/JPG thumbnails; skip tiny UI icons, flags, stubs, videos
    if (/flag_of|commons-logo|ambox|question_book|disambig|symbol|icon/i.test(src)) return false;
  }
  if (keywords.length === 0) return true;
  const hay = `${title} ${description || ''}`.toLowerCase();
  if (/\bdisambiguation\b/i.test(hay)) return false;
  return keywords.some((kw) => hay.includes(kw));
}

/**
 * Strictly allowlisted educational image search via English Wikipedia / Wikimedia Commons.
 * Filters out unsafe queries, checks keyword relevance, verifies HTTPS upload.wikimedia.org URLs, and caches in memory.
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
  const relevanceKeywords = extractRelevanceKeywords(cleanedQuery || q);
  const simplifiedQuery = relevanceKeywords.slice(0, 2).join(' ');

  const fetchWikiImages = async (searchStr: string) => {
    try {
      const wikiUrl = new URL('https://en.wikipedia.org/w/api.php');
      wikiUrl.searchParams.set('action', 'query');
      wikiUrl.searchParams.set('generator', 'search');
      wikiUrl.searchParams.set('gsrsearch', searchStr);
      wikiUrl.searchParams.set('gsrlimit', String(Math.min(8, limit + 4)));
      wikiUrl.searchParams.set('prop', 'pageimages|description');
      wikiUrl.searchParams.set('piprop', 'thumbnail');
      wikiUrl.searchParams.set('pithumbsize', '720');
      wikiUrl.searchParams.set('format', 'json');
      wikiUrl.searchParams.set('origin', '*');

      const resp = await fetch(wikiUrl.toString(), {
        headers: { 'User-Agent': 'EpiqueStudy/1.0 (Educational Study App)' },
        signal: AbortSignal.timeout(2500),
      });

      if (resp.ok) {
        const data = (await resp.json()) as {
          query?: {
            pages?: Record<
              string,
              {
                index?: number;
                title?: string;
                description?: string;
                thumbnail?: { source?: string };
              }
            >;
          };
        };
        const pages = Object.values(data.query?.pages ?? {}).sort(
          (a, b) => (a.index ?? 99) - (b.index ?? 99),
        );
        for (const page of pages) {
          const src = page.thumbnail?.source;
          if (!src || !isAllowedWikimediaImageUrl(src)) continue;
          if (src.endsWith('.ogv') || src.endsWith('.webm')) continue;
          const title = (page.title || searchStr).slice(0, 100);
          if (UNSAFE_QUERY_RE.test(`${title} ${page.description || ''}`)) continue;
          if (!isRelevantEducationalImage(title, page.description, src, relevanceKeywords)) continue;
          if (results.some((r) => r.url === src)) continue;
          results.push({
            url: src,
            title,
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
      commonsUrl.searchParams.set('gsrlimit', String(limit + 3));
      commonsUrl.searchParams.set('prop', 'imageinfo');
      commonsUrl.searchParams.set('iiprop', 'url|mime');
      commonsUrl.searchParams.set('iiurlwidth', '720');
      commonsUrl.searchParams.set('format', 'json');
      commonsUrl.searchParams.set('origin', '*');

      const cResp = await fetch(commonsUrl.toString(), {
        headers: { 'User-Agent': 'EpiqueStudy/1.0 (Educational Study App)' },
        signal: AbortSignal.timeout(2500),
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
          if (!src || !isAllowedWikimediaImageUrl(src)) continue;
          if (info?.mime && !info.mime.startsWith('image/')) continue;
          const cleanTitle = (page.title || q)
            .replace(/^File:/i, '')
            .replace(/\.[a-zA-Z0-9]+$/, '')
            .replace(/_/g, ' ')
            .slice(0, 100);
          if (UNSAFE_QUERY_RE.test(cleanTitle)) continue;
          if (!isRelevantEducationalImage(cleanTitle, undefined, src, relevanceKeywords)) continue;
          if (results.some((r) => r.url === src)) continue;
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

function generateEmergencyAutoRescue(
  prompt: string,
  subject: string,
  courseTitle?: string,
): Record<string, unknown> {
  const preset = pickFallbackPresetForPrompt(prompt, subject);
  const cleanTitle =
    courseTitle && courseTitle !== 'New Chat' && courseTitle !== 'Untitled Session'
      ? courseTitle
      : prompt.trim().slice(0, 48) || `${subject} Core Principles`;

  return {
    sessionTitle: cleanTitle,
    detectedSubject: subject,
    imageSearchQuery: '',
    replyMarkdown: [
      `### ${cleanTitle}\n`,
      `> **High-Demand Auto-Rescue Active**: Live Gemini AI servers are currently experiencing peak traffic spikes (\`503\`). Epique Study Studio instantly prepared this comprehensive syllabus lesson so your study flow is not interrupted.\n`,
      `#### 1. Core Principles & Concept Breakdown`,
      `In **${subject}**, mastering **${cleanTitle}** requires understanding the foundational mechanisms, notation, and real-world applications under standard examination syllabi (ZIMSEC, Cambridge, IB).\n`,
      `Key conceptual takeaways:`,
      `- **Definition & Mechanism**: Break down complex interactions into atomic steps.`,
      `- **Mathematical & Empirical Relationships**: Verify equations, isolate variables, and check dimensional units carefully.`,
      `- **Exam Application**: High-mark questions always reward explicit definitions, labelled sketches, and structured reasoning.\n`,
      preset ? `#### 2. Visual Blueprint & Interactive Diagram\nWe have loaded the verified multi-step visual diagram below to illustrate key structural pathways and relations.` : '',
      `\n---\n**Socratic Question for Mastery**: What is the most critical limiting factor or boundary condition that influences this process under standard conditions?`,
    ].filter(Boolean).join('\n'),
    keywords: [
      { term: cleanTitle.split(' ').slice(0, 2).join(' ') || subject, definition: `Fundamental core concept under the ${subject} syllabus.` },
      { term: 'Equilibrium', definition: 'A balanced state in which opposing forces or actions are equal.' },
      { term: 'Conservation Principle', definition: 'A principle stating that a particular property does not change during interaction in an isolated system.' },
    ],
    widgets: [
      {
        id: `auto_quiz_${Date.now()}`,
        kind: 'multiple_choice',
        title: `${subject} Syllabus Check`,
        question: `When analyzing ${cleanTitle}, which approach produces the most reliable exam result?`,
        options: [
          'Verify foundational definitions and boundary conditions step-by-step',
          'Ignore intermediate steps and approximate without checking units',
          'Rely solely on intuition without verifying theoretical principles',
          'Skip diagrammatic representation and boundary analysis',
        ],
        correctIndex: 0,
        explanation: 'Systematic step-by-step breakdown with boundary verification ensures consistent high-mark accuracy.',
      },
    ],
    shouldDrawDiagram: Boolean(preset),
    diagram: preset ?? undefined,
    isAutoRescued: true,
  };
}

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
      timeoutMs: 8500,
      delayMs: 300,
      basePriority: mode === 'high_stability' ? 2 : 1,
    },
    {
      model: 'gemini-3.5-flash',
      config: jsonPromptConfig,
      timeoutMs: 10000,
      delayMs: 350,
      basePriority: mode === 'high_stability' ? 1 : 2,
    },
    {
      model: 'gemini-3.6-flash',
      config: jsonPromptConfig,
      timeoutMs: 10500,
      delayMs: 450,
      basePriority: 3,
    },
    {
      model: 'gemini-4-hydrogen',
      config: { ...jsonPromptConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      timeoutMs: 11500,
      delayMs: 550,
      basePriority: 4,
    },
    {
      model: 'gemini-3.1-flash-lite',
      config: jsonPromptConfig,
      timeoutMs: 9000,
      delayMs: 450,
      basePriority: 5,
    },
  ];

  const startedAt = Date.now();
  const DEADLINE_MS = mode === 'ultra_fast' ? 12000 : 18000;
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
      { id: 'gemini-3.5-flash', tier: 'Low Spike Flash', available: true },
      { id: 'gemini-3.5-flash-lite', tier: 'Ultra-Fast Flash Lite', available: true },
      { id: 'gemini-3.6-flash', tier: 'High-Capacity Flash', available: true },
      { id: 'gemini-4-hydrogen', tier: 'Flagship Flash', available: true },
      { id: 'gemini-3.1-flash-lite', tier: 'Flash Lite', available: true },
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

      const resolvedTone =
        typeof toneRatio === 'number' && Number.isFinite(toneRatio)
          ? Math.max(0, Math.min(100, Math.round(toneRatio)))
          : 35;
      const toneBucket = resolvedTone <= 30 ? 'friendly' : resolvedTone <= 65 ? 'balanced' : 'formal';
      const resolvedBoardRatio =
        typeof boardUsageRatio === 'number' && Number.isFinite(boardUsageRatio)
          ? Math.max(0, Math.min(100, Math.round(boardUsageRatio)))
          : autoDrawDiagrams === false
            ? 0
            : 35;
      const boardBucket =
        resolvedBoardRatio === 0
          ? 'off'
          : resolvedBoardRatio <= 35
            ? 'essential'
            : resolvedBoardRatio <= 70
              ? 'balanced'
              : 'visual';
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

      const boardPromptLine =
        resolvedBoardRatio === 0
          ? 'Whiteboard: OFF (set shouldDrawDiagram=false unless explicitly asked to draw, sketch, or graph).'
          : resolvedBoardRatio <= 35
            ? `Whiteboard: ONLY ESSENTIAL (${resolvedBoardRatio}% — default to shouldDrawDiagram=false for definitions, prose, grammar, or routine equations; draw ONLY if geometry/curve/circuit/anatomy genuinely requires a visual).`
            : resolvedBoardRatio <= 70
              ? `Whiteboard: BALANCED (${resolvedBoardRatio}% — draw when graphs, geometry, vectors, circuits, or anatomy clearly clarify; otherwise set shouldDrawDiagram=false).`
              : `Whiteboard: VISUAL HEAVY (${resolvedBoardRatio}% — actively generate rich whiteboard drawings whenever geometry, plots, systems, or structures help visualize).`;

      const textPrompt = [
        `Session: ${typeof courseTitle === 'string' ? courseTitle : 'New Session'} (Subject hint: ${resolvedSubject}) · Syllabus: ${resolvedSyllabus}`,
        boardPromptLine,
        historySummary ? `Recent context:\n${historySummary}` : '',
        attachmentTextSnippets.length > 0 ? attachmentTextSnippets.join('\n\n') : '',
        `Student: ${prompt.trim()}`,
      ]
        .filter(Boolean)
        .join('\n\n');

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
        const parsed =
          response.kind === 'backup'
            ? response.directPayload
            : extractJsonText(response.text ?? '{}', resolvedSubject, fallbackCourseTitle);

        // Ensure valid detectedSubject & sessionTitle
        const subjectStr =
          typeof parsed.detectedSubject === 'string' ? parsed.detectedSubject : resolvedSubject;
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

        // Normalize AI diagram or supply a curated preset / concept schematic strictly respecting boardUsageRatio
        const explicitlyRequestedVisual = /\b(draw|illustrate|diagram|sketch|show me|graph|plot|parabola|cross[- ]section|anatom|visuali[sz]e|whiteboard)\b/i.test(
          prompt,
        );
        const replyMentionsBoard = /\b(on the whiteboard|interactive board|on the board|look at the board|check the board)\b/i.test(
          String(parsed.replyMarkdown || ''),
        );
        const asksParabola = /\b(parabola|quadratic)\b/i.test(prompt);

        if (resolvedBoardRatio === 0 && !explicitlyRequestedVisual) {
          parsed.shouldDrawDiagram = false;
          delete parsed.diagram;
        }

        const aiWantsBoard = Boolean(parsed.shouldDrawDiagram);
        let normalized =
          (aiWantsBoard || explicitlyRequestedVisual || replyMentionsBoard) && parsed.diagram
            ? normalizeDiagramSpec(parsed.diagram)
            : null;
        const missingParabolaCurve =
          asksParabola &&
          normalized &&
          !normalized.steps.some((s) => s.kind === 'curve' || s.kind === 'path');

        const needsVisualFallback =
          !normalized || !isRichDiagram(normalized) || missingParabolaCurve;
        const allowAutoVisualFallback =
          explicitlyRequestedVisual ||
          replyMentionsBoard ||
          (resolvedBoardRatio > 45 && aiWantsBoard);

        if (needsVisualFallback && (aiWantsBoard || explicitlyRequestedVisual || replyMentionsBoard)) {
          const presetFallback = pickFallbackPresetForPrompt(
            `${prompt} ${String(parsed.sessionTitle || '')}`,
            matchedSubject,
          );
          if (presetFallback && (resolvedBoardRatio > 25 || explicitlyRequestedVisual || replyMentionsBoard)) {
            normalized = normalizeDiagramSpec(presetFallback);
            parsed.shouldDrawDiagram = true;
          } else if (allowAutoVisualFallback) {
            normalized = normalizeDiagramSpec(
              buildConceptSchematicDiagram({
                title: String(parsed.sessionTitle || courseTitle || matchedSubject),
                subject: matchedSubject,
                prompt,
                keywords: Array.isArray(parsed.keywords)
                  ? (parsed.keywords as Array<{ term: string; definition?: string }>)
                  : [],
              }),
            );
            parsed.shouldDrawDiagram = true;
          } else {
            normalized = null;
          }
        }
        if (normalized && normalized.steps.length >= 2) {
          parsed.diagram = normalized;
          parsed.shouldDrawDiagram = true;
        } else {
          delete parsed.diagram;
          parsed.shouldDrawDiagram = false;
        }

        // Only search real-world educational photos when genuinely needed or requested (never slow down regular chats!)
        const wantsRealPhoto = /\b(photo|photograph|picture|real[- ]life|microscope|micrograph|specimen|artifact|what does .+ look like)\b/i.test(
          prompt,
        );
        const aiImageQuery =
          typeof parsed.imageSearchQuery === 'string' ? parsed.imageSearchQuery.trim() : '';
        const searchPhrase =
          wantsRealPhoto
            ? (aiImageQuery || `${prompt.trim().slice(0, 50)} ${matchedSubject}`)
            : aiImageQuery.length >= 4 && !parsed.shouldDrawDiagram
              ? aiImageQuery
              : '';

        if (searchPhrase && !UNSAFE_QUERY_RE.test(searchPhrase)) {
          try {
            const refImages = await withTimeout(
              searchSafeEducationalImages(searchPhrase, 2),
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

        const VALID_ACCENTS = new Set(['emerald', 'cobalt', 'amber', 'rose', 'violet', 'teal', 'slate']);
        if (Array.isArray(parsed.widgets)) {
          const nowId = Date.now();
          parsed.widgets = parsed.widgets.filter((w: unknown, idx: number) => {
            if (!w || typeof w !== 'object') return false;
            const obj = w as Record<string, unknown>;
            if (!obj.id || typeof obj.id !== 'string') {
              obj.id = `w_${nowId}_${idx}`;
            }
            if (typeof obj.accent !== 'string' || !VALID_ACCENTS.has(obj.accent)) {
              delete obj.accent;
            }
            if (typeof obj.badge === 'string') {
              obj.badge = obj.badge.trim().slice(0, 40) || undefined;
            } else {
              delete obj.badge;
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
            if (obj.kind === 'custom_widget') {
              const validModes = new Set(['cards', 'compare', 'timeline', 'scenario']);
              if (typeof obj.mode !== 'string' || !validModes.has(obj.mode)) {
                obj.mode = 'cards';
              }
              if (typeof obj.title !== 'string' || !obj.title.trim()) {
                obj.title = 'Interactive Concept Explorer';
              }
              return (
                Array.isArray(obj.items) &&
                obj.items.length >= 2 &&
                obj.items.every(
                  (it: unknown) =>
                    Boolean(
                      it &&
                        typeof it === 'object' &&
                        typeof (it as { label?: unknown }).label === 'string' &&
                        typeof (it as { detail?: unknown }).detail === 'string',
                    ),
                )
              );
            }
            if (obj.kind === 'dynamic_ui') {
              if (typeof obj.title !== 'string' || !obj.title.trim()) {
                obj.title = 'Interactive Study Lab';
              } else {
                obj.title = obj.title.trim().slice(0, 120);
              }
              if (!obj.initialState || typeof obj.initialState !== 'object' || Array.isArray(obj.initialState)) {
                obj.initialState = {};
              } else {
                const cleanState: Record<string, string | number | boolean> = {};
                for (const [k, v] of Object.entries(obj.initialState as Record<string, unknown>).slice(0, 16)) {
                  if (typeof v === 'string' || typeof v === 'boolean') {
                    cleanState[k.slice(0, 48)] = typeof v === 'string' ? v.slice(0, 160) : v;
                  } else if (typeof v === 'number' && Number.isFinite(v)) {
                    cleanState[k.slice(0, 48)] = v;
                  }
                }
                obj.initialState = cleanState;
              }
              const validElementTypes = new Set([
                'slider',
                'toggle',
                'stepper',
                'button',
                'input',
                'select',
                'meter',
                'stat',
                'callout',
              ]);
              if (!Array.isArray(obj.elements) || obj.elements.length === 0) return false;
              const cleanElements = obj.elements
                .slice(0, 14)
                .filter(
                  (el: unknown): el is Record<string, unknown> =>
                    Boolean(
                      el &&
                        typeof el === 'object' &&
                        typeof (el as { type?: unknown }).type === 'string' &&
                        validElementTypes.has((el as { type: string }).type) &&
                        typeof (el as { label?: unknown }).label === 'string' &&
                        (el as { label: string }).label.trim().length > 0,
                    ),
                )
                .map((el, eIdx) => {
                  const cleaned: Record<string, unknown> = {
                    id: typeof el.id === 'string' && el.id.trim() ? el.id.trim().slice(0, 48) : `el_${eIdx}`,
                    type: el.type,
                    label: String(el.label).trim().slice(0, 90),
                  };
                  if (typeof el.stateKey === 'string' && el.stateKey.trim()) {
                    cleaned.stateKey = el.stateKey.trim().slice(0, 48);
                  }
                  if (typeof el.valueExpr === 'string' && el.valueExpr.trim()) {
                    cleaned.valueExpr = el.valueExpr.trim().slice(0, 200);
                  }
                  if (typeof el.min === 'number' && Number.isFinite(el.min)) cleaned.min = el.min;
                  if (typeof el.max === 'number' && Number.isFinite(el.max)) cleaned.max = el.max;
                  if (typeof el.step === 'number' && Number.isFinite(el.step) && el.step > 0) cleaned.step = el.step;
                  if (typeof el.unit === 'string' && el.unit.trim()) cleaned.unit = el.unit.trim().slice(0, 24);
                  if (typeof el.placeholder === 'string') cleaned.placeholder = el.placeholder.slice(0, 80);
                  if (typeof el.variant === 'string' && ['primary', 'secondary', 'subtle'].includes(el.variant)) {
                    cleaned.variant = el.variant;
                  }
                  if (Array.isArray(el.options)) {
                    cleaned.options = el.options
                      .filter((o: unknown): o is string => typeof o === 'string' && o.trim().length > 0)
                      .slice(0, 12);
                  }
                  return cleaned;
                });
              if (cleanElements.length === 0) return false;
              obj.elements = cleanElements;

              if (Array.isArray(obj.triggers)) {
                const validOn = new Set(['click', 'change', 'threshold']);
                obj.triggers = obj.triggers
                  .slice(0, 6)
                  .filter(
                    (tr: unknown): tr is Record<string, unknown> =>
                      Boolean(
                        tr &&
                          typeof tr === 'object' &&
                          typeof (tr as { on?: unknown }).on === 'string' &&
                          validOn.has((tr as { on: string }).on) &&
                          typeof (tr as { targetIdOrKey?: unknown }).targetIdOrKey === 'string' &&
                          typeof (tr as { instruction?: unknown }).instruction === 'string',
                      ),
                  )
                  .map((tr, tIdx) => ({
                    id: typeof tr.id === 'string' && tr.id.trim() ? tr.id.trim().slice(0, 48) : `tr_${tIdx}`,
                    on: tr.on,
                    targetIdOrKey: String(tr.targetIdOrKey).trim().slice(0, 48),
                    conditionExpr:
                      typeof tr.conditionExpr === 'string' && tr.conditionExpr.trim()
                        ? tr.conditionExpr.trim().slice(0, 160)
                        : undefined,
                    instruction: String(tr.instruction).trim().slice(0, 240),
                    sendDataKeys: Array.isArray(tr.sendDataKeys)
                      ? tr.sendDataKeys.filter((k: unknown): k is string => typeof k === 'string').slice(0, 10)
                      : undefined,
                    autoSendToAi: typeof tr.autoSendToAi === 'boolean' ? tr.autoSendToAi : true,
                  }));
              } else {
                delete obj.triggers;
              }
              return true;
            }
            return false;
          });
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
      path.resolve(process.cwd(), 'apk', 'Epique-Study-Studio.apk'),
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
