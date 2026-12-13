import { apiUrl, isNativeAndroid, isNativeDesktop, isNativeStandaloneApp } from './api';
import {
  ALLOWED_IMAGE_MIMES,
  UNSAFE_QUERY_RE,
  buildEducationalImageSearchUrls,
  buildEducationalResourceSearchUrls,
  buildTutorSystemInstruction,
  buildTutorTextPrompt,
  extractJsonText,
  finalizeTutorPayload,
  generateEmergencyAutoRescue,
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
} from './tutorCore';

type PendingNativeRequest = {
  resolve: (val: string) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

const pendingNativeRequests = new Map<string, PendingNativeRequest>();
let reqCounter = 0;

function ensureNativeHandlersRegistered() {
  if (typeof window === 'undefined') return;
  if (!window.__epiqueNativeResolve) {
    window.__epiqueNativeResolve = (reqId: string, payload: string) => {
      const pending = pendingNativeRequests.get(reqId);
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingNativeRequests.delete(reqId);
      pending.resolve(payload);
    };
  }
  if (!window.__epiqueNativeReject) {
    window.__epiqueNativeReject = (reqId: string, errorMsg: string) => {
      const pending = pendingNativeRequests.get(reqId);
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingNativeRequests.delete(reqId);
      pending.reject(new Error(errorMsg || 'Native request failed'));
    };
  }
}

async function invokeNativeGemini(model: string, bodyJson: string, timeoutMs = 22000): Promise<string> {
  if (isNativeDesktop() && typeof window?.EpiqueAndroid?.callGemini !== 'function') {
    const resp = await fetch(apiUrl('/api/desktop/gemini'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, bodyJson }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await resp.text();
    if (!resp.ok) {
      throw new Error(text || `HTTP ${resp.status}`);
    }
    return text;
  }

  ensureNativeHandlersRegistered();
  if (typeof window === 'undefined' || typeof window.EpiqueAndroid?.callGemini !== 'function') {
    return Promise.reject(new Error('Native Gemini bridge unavailable.'));
  }
  const reqId = `gem_${Date.now()}_${++reqCounter}`;
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingNativeRequests.delete(reqId);
      reject(new Error(`${model} timed out (503)`));
    }, timeoutMs);
    pendingNativeRequests.set(reqId, { resolve, reject, timer });
    try {
      // Call directly on window.EpiqueAndroid to preserve Java bridge receiver
      window.EpiqueAndroid!.callGemini!(reqId, model, bodyJson);
    } catch (err) {
      clearTimeout(timer);
      pendingNativeRequests.delete(reqId);
      reject(err instanceof Error ? err : new Error('Failed to invoke native Gemini bridge.'));
    }
  });
}

async function invokeNativeFetchJson(url: string, timeoutMs = 9000): Promise<unknown> {
  if (isNativeDesktop() && typeof window?.EpiqueAndroid?.fetchExternalJson !== 'function') {
    const resp = await fetch(apiUrl(`/api/desktop/external?url=${encodeURIComponent(url)}`), {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return resp.json();
  }

  ensureNativeHandlersRegistered();
  if (typeof window === 'undefined' || typeof window.EpiqueAndroid?.fetchExternalJson !== 'function') {
    return Promise.reject(new Error('Native external fetch bridge unavailable.'));
  }
  const reqId = `ext_${Date.now()}_${++reqCounter}`;
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingNativeRequests.delete(reqId);
      reject(new Error('External fetch timed out.'));
    }, timeoutMs);
    pendingNativeRequests.set(reqId, { resolve, reject, timer });
    try {
      window.EpiqueAndroid!.fetchExternalJson!(reqId, url);
    } catch (err) {
      clearTimeout(timer);
      pendingNativeRequests.delete(reqId);
      reject(err instanceof Error ? err : new Error('Failed to invoke native external fetch.'));
    }
  }).then((raw) => JSON.parse(raw));
}

export function getNativeCapabilities(): {
  isNative: boolean;
  hasGemini: boolean;
  hasSecondaryGemini: boolean;
  hasAndroidTts: boolean;
} {
  if (!isNativeStandaloneApp() || typeof window === 'undefined') {
    return { isNative: false, hasGemini: false, hasSecondaryGemini: false, hasAndroidTts: false };
  }
  try {
    if (typeof window.EpiqueAndroid?.getNativeCapabilitiesJson === 'function') {
      const raw = window.EpiqueAndroid.getNativeCapabilitiesJson();
      return JSON.parse(raw);
    }
    if (typeof window.EpiqueDesktop?.getCapabilitiesJson === 'function') {
      const raw = window.EpiqueDesktop.getCapabilitiesJson();
      return JSON.parse(raw);
    }
  } catch {
    // ignore
  }
  return { isNative: true, hasGemini: false, hasSecondaryGemini: false, hasAndroidTts: false };
}

export function getNativeAiStatusPayload() {
  const caps = getNativeCapabilities();
  return {
    hasPrimaryGeminiKey: caps.hasGemini,
    hasFallbackGeminiKey: caps.hasSecondaryGemini,
    hasGroqBackup: false,
    hasOpenRouterBackup: false,
    curatedSyllabusRescueReady: true,
    models: [
      {
        id: 'gemini-3.5-flash-lite',
        tier: 'Ultra-Fast Flash Lite',
        status: 'ready' as const,
        cooldownRemainingMs: 0,
        recentSpikes: 0,
      },
      {
        id: 'gemini-4-hydrogen',
        tier: 'Flagship Flash',
        status: 'ready' as const,
        cooldownRemainingMs: 0,
        recentSpikes: 0,
      },
    ],
  };
}

export async function nativeSearchSafeEducationalImages(
  rawQuery: string,
  limit = 4,
): Promise<SafeEducationalImage[]> {
  const q = rawQuery.trim().slice(0, 120);
  if (!q || UNSAFE_QUERY_RE.test(q)) return [];
  const urls = buildEducationalImageSearchUrls(q, limit);
  const results: SafeEducationalImage[] = [];

  try {
    const data = await invokeNativeFetchJson(urls.primaryWikiUrl, 4500);
    for (const item of parseWikiImagesResponse(data, urls.cleanedQuery, urls.relevanceKeywords, limit)) {
      if (!results.some((r) => r.url === item.url) && results.length < limit) {
        results.push(item);
      }
    }
  } catch {
    // ignore
  }

  if (results.length === 0 && urls.secondaryWikiUrl) {
    try {
      const data = await invokeNativeFetchJson(urls.secondaryWikiUrl, 4500);
      for (const item of parseWikiImagesResponse(data, urls.simplifiedQuery, urls.relevanceKeywords, limit)) {
        if (!results.some((r) => r.url === item.url) && results.length < limit) {
          results.push(item);
        }
      }
    } catch {
      // ignore
    }
  }

  if (results.length < limit) {
    try {
      const cData = await invokeNativeFetchJson(urls.commonsUrl, 4500);
      for (const item of parseCommonsImagesResponse(cData, q, urls.relevanceKeywords, limit)) {
        if (!results.some((r) => r.url === item.url) && results.length < limit) {
          results.push(item);
        }
      }
    } catch {
      // ignore
    }
  }

  return results;
}

export async function nativeSearchResources(rawQuery: string): Promise<{
  images: SafeEducationalImage[];
  resources: SafeEducationalResource[];
}> {
  const q = rawQuery.trim().slice(0, 120);
  if (!q || UNSAFE_QUERY_RE.test(q)) {
    throw new Error('Only safe, educational search queries are supported in Epique Study Studio.');
  }

  const urls = buildEducationalResourceSearchUrls(q);
  const [imagesSettled, wikiSettled, olSettled, oaSettled, pcSettled] = await Promise.allSettled([
    nativeSearchSafeEducationalImages(q, 4),
    invokeNativeFetchJson(urls.wikiUrl, 5000).then(parseWikiSearchResources),
    invokeNativeFetchJson(urls.openLibraryUrl, 5000).then(parseOpenLibraryResources),
    invokeNativeFetchJson(urls.openAlexUrl, 5000).then(parseOpenAlexResources),
    urls.pubChemUrl
      ? invokeNativeFetchJson(urls.pubChemUrl, 4000).then((d) =>
          parsePubChemResources(d, urls.cleanTerm),
        )
      : Promise.resolve([] as SafeEducationalResource[]),
  ]);

  const images = imagesSettled.status === 'fulfilled' ? imagesSettled.value : [];
  const resources: SafeEducationalResource[] = [];
  for (const s of [wikiSettled, olSettled, oaSettled, pcSettled]) {
    if (s.status === 'fulfilled') resources.push(...s.value);
  }
  return { images, resources };
}

export interface NativeTutorRequestInput {
  prompt: string;
  courseTitle?: string;
  subject?: string;
  courseSubject?: string;
  syllabus?: string;
  gradeLevel?: string;
  history?: Array<{ role?: string; content?: string }>;
  whiteboardImageBase64?: string;
  attachments?: Array<{
    name?: string;
    mimeType?: string;
    dataBase64?: string;
    textExcerpt?: string;
  }>;
  autoDrawDiagrams?: boolean;
  boardUsageRatio?: number;
  toneRatio?: number;
}

export async function nativeTutorRequest(
  input: NativeTutorRequestInput,
): Promise<Record<string, unknown>> {
  const prompt = (input.prompt || '').trim();
  if (!prompt) {
    throw new Error('Prompt is required.');
  }
  if (UNSAFE_QUERY_RE.test(prompt)) {
    return {
      sessionTitle: 'Educational Focus Mode',
      detectedSubject: 'English',
      shouldDrawDiagram: false,
      replyMarkdown:
        'Epique Study Studio is dedicated strictly to safe, educational learning across school and university subjects. Let us focus on a syllabus topic in Mathematics, Science, Humanities, or Computing — what would you like to study next?',
      keywords: [],
      widgets: [],
    };
  }

  const { resolvedTone, resolvedBoardRatio } = resolveTutorToneAndBoard({
    toneRatio: input.toneRatio,
    boardUsageRatio: input.boardUsageRatio,
    autoDrawDiagrams: input.autoDrawDiagrams,
  });

  const systemInstruction = buildTutorSystemInstruction(resolvedTone, resolvedBoardRatio);
  const resolvedSubject = input.subject || input.courseSubject || 'General';
  const resolvedSyllabus = (input.syllabus || 'ZIMSEC').trim() || 'ZIMSEC';

  const historySummary = Array.isArray(input.history)
    ? input.history
        .slice(-4)
        .map((m) => `${m.role === 'assistant' ? 'Teacher' : 'Student'}: ${(m.content || '').slice(0, 420)}`)
        .join('\n')
    : '';

  const attachmentTextSnippets: string[] = [];
  const restParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

  if (typeof input.whiteboardImageBase64 === 'string' && input.whiteboardImageBase64.length > 50) {
    restParts.push({
      inlineData: {
        mimeType: 'image/png',
        data: input.whiteboardImageBase64.replace(/^data:image\/\w+;base64,/, ''),
      },
    });
  }

  if (Array.isArray(input.attachments)) {
    for (const att of input.attachments.slice(0, 3)) {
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
        restParts.push({
          inlineData: {
            mimeType: mime,
            data: att.dataBase64.replace(/^data:[^;]+;base64,/, ''),
          },
        });
      }
    }
  }

  const textPrompt = buildTutorTextPrompt({
    prompt,
    courseTitle: input.courseTitle,
    subject: resolvedSubject,
    syllabus: resolvedSyllabus,
    gradeLevel: input.gradeLevel,
    resolvedBoardRatio,
    historySummary,
    attachmentTextSnippets,
  });
  restParts.push({ text: textPrompt });

  const requestBody = JSON.stringify({
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: restParts }],
    generationConfig: {
      responseMimeType: 'application/json',
    },
  });

  const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
  let rawText: string | null = null;
  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    try {
      const respStr = await invokeNativeGemini(model, requestBody, 28000);
      const respJson = JSON.parse(respStr) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const candidateText =
        respJson?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';
      if (candidateText) {
        rawText = candidateText;
        break;
      }
    } catch (err) {
      lastErr = err;
      const parsedErr = parseApiError(err);
      if (parsedErr.status === 403 && String(err).includes('No native Gemini API key')) {
        break;
      }
    }
  }

  const fallbackCourseTitle =
    input.courseTitle &&
    input.courseTitle !== 'New Chat' &&
    input.courseTitle !== 'Untitled Session'
      ? input.courseTitle
      : prompt.slice(0, 48) || 'Study Session';

  const rawParsed = rawText
    ? extractJsonText(rawText, resolvedSubject, fallbackCourseTitle)
    : generateEmergencyAutoRescue(prompt, resolvedSubject, input.courseTitle);

  if (!rawText && lastErr) {
    console.warn('Native Gemini failed over to syllabus auto-rescue:', lastErr);
  }

  const { payload, imageSearchPhrase } = finalizeTutorPayload(rawParsed, {
    prompt,
    resolvedSubject,
    courseTitle: input.courseTitle,
    resolvedBoardRatio,
  });

  if (imageSearchPhrase && !UNSAFE_QUERY_RE.test(imageSearchPhrase)) {
    try {
      const refImages = await nativeSearchSafeEducationalImages(imageSearchPhrase, 2);
      if (refImages.length > 0) {
        payload.referenceImages = refImages;
      }
    } catch {
      // Non-fatal
    }
  }

  return payload;
}

export async function nativeTtsRequest(
  text: string,
  voice = 'Kore',
): Promise<{ mimeType: string; base64Audio: string } | null> {
  const safeVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
  const safeVoice = safeVoices.has(voice) ? voice : 'Kore';
  const bodyJson = JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [{ text: text.trim().slice(0, 1800) }],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: safeVoice },
        },
      },
    },
  });

  try {
    const respStr = await invokeNativeGemini('gemini-3.8-flash-lite-tts', bodyJson, 15000);
    const respJson = JSON.parse(respStr) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
    };
    const inlineData = respJson?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (inlineData?.data) {
      return {
        mimeType: inlineData.mimeType || 'audio/wav',
        base64Audio: inlineData.data,
      };
    }
  } catch {
    // Fall back to Android native TTS
  }
  return null;
}

export function nativeSpeakWithAndroidTts(text: string, rate = 1.0): boolean {
  if (!isNativeAndroid() || typeof window === 'undefined') return false;
  if (typeof window.EpiqueAndroid?.speakNativeText === 'function') {
    try {
      return Boolean(window.EpiqueAndroid.speakNativeText(text, rate));
    } catch {
      return false;
    }
  }
  return false;
}

export function nativeStopAndroidTts(): void {
  if (!isNativeAndroid() || typeof window === 'undefined') return;
  if (typeof window.EpiqueAndroid?.stopNativeSpeech === 'function') {
    try {
      window.EpiqueAndroid.stopNativeSpeech();
    } catch {
      // ignore
    }
  }
}

export function saveFileCrossPlatform(params: {
  fileName: string;
  mimeType: string;
  dataUrlOrBase64: string;
}): boolean {
  const { fileName, mimeType, dataUrlOrBase64 } = params;
  if (typeof window === 'undefined' || !dataUrlOrBase64) return false;

  if (isNativeAndroid() && typeof window.EpiqueAndroid?.saveBase64File === 'function') {
    try {
      // Preserve strict window.EpiqueAndroid receiver for GinJavaBridge
      if (window.EpiqueAndroid.saveBase64File(fileName, mimeType, dataUrlOrBase64)) {
        return true;
      }
    } catch {
      // Fall through to browser download
    }
  }

  if (typeof document !== 'undefined') {
    const href = dataUrlOrBase64.startsWith('data:')
      ? dataUrlOrBase64
      : `data:${mimeType};base64,${dataUrlOrBase64}`;
    const a = document.createElement('a');
    a.href = href;
    a.download = fileName;
    a.click();
    return true;
  }
  return false;
}

export function nativeStartVoiceInput(
  onTranscript: (text: string) => void,
  onError?: (errorMsg: string) => void,
): boolean {
  if (
    !isNativeAndroid() ||
    typeof window === 'undefined' ||
    typeof window.EpiqueAndroid?.startNativeVoiceInput !== 'function'
  ) {
    return false;
  }
  window.__epiqueNativeVoiceCallback = (transcript, error) => {
    window.__epiqueNativeVoiceCallback = null;
    if (transcript && transcript.trim()) {
      onTranscript(transcript.trim());
    } else if (error && error !== 'cancelled') {
      onError?.(error);
    } else {
      onError?.('');
    }
  };
  try {
    // Preserve strict window.EpiqueAndroid receiver for GinJavaBridge
    window.EpiqueAndroid.startNativeVoiceInput();
    return true;
  } catch {
    window.__epiqueNativeVoiceCallback = null;
    return false;
  }
}
