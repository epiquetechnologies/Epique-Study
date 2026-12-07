import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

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

const TUTOR_SYSTEM_INSTRUCTION = `You are Epique Study, an interactive, patient, and deeply visual AI teacher breaking the barrier of passive study.
Always structure your response as JSON matching the schema.
Rules for replyMarkdown:
1. Write engaging, clear explanations using Markdown (headings, bullet lists, tables when helpful, bold key terms).
2. Always format math, algebra, physics, and chemistry formulas with KaTeX-compatible LaTeX: inline $...$ and block $$...$$.
3. End with one crisp Socratic question or mini-challenge inviting the student to interact, test an intuition, or sketch on the whiteboard.
Rules for diagram:
1. Whenever the question involves Algebra/Math (quadratic equations, parabolas, vertex, roots, linear systems, functions, geometry, triangles), Physics (forces, trajectories, circuits, waves, optics), Geography (tectonic plates, river basins, rain shadow, climate zones), Calculus (integrals, derivatives, tangents), Chemistry (molecules, orbitals, energy profiles), or any spatial concept, set shouldDrawDiagram = true and construct a highly accurate, textbook-grade diagram in an 800x520 canvas coordinate space (x in [48, 752], y in [48, 472]).
2. Aim for 10 to 24 well-spaced, detailed primitives in steps:
   - line / arrow: x1, y1, x2, y2, label, color, dashed, strokeWidth
   - circle: cx, cy, r, label, color, fill
   - rect: x1, y1, w, h, label, color, fill
   - arc: cx, cy, r, startAngle, endAngle, label, color
   - curve / polygon: points [{x, y}], label, color, fill
   - text: x1, y1, label, color
3. Include coordinate axes, tick marks, dashed projection lines, shaded regions, key points (roots, vertex, maxima), and clean non-overlapping labels using crisp Unicode subscripts (x₁, x₂, v₀, Hₘₐₓ, Δx, θ).
4. Use cohesive hex colors (#171717, #2563EB, #059669, #DC2626, #0F766E, #D97706).`;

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
      : cleaned;
  return JSON.parse(jsonSlice) as Record<string, unknown>;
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

async function generateTutorWithRetry(
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
) {
  const schemaConfig = {
    systemInstruction: TUTOR_SYSTEM_INSTRUCTION,
    responseMimeType: 'application/json',
    thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        replyMarkdown: { type: Type.STRING },
        shouldDrawDiagram: { type: Type.BOOLEAN },
        predictiveTip: { type: Type.STRING },
        diagram: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            caption: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  kind: {
                    type: Type.STRING,
                    enum: ['line', 'arrow', 'circle', 'rect', 'arc', 'curve', 'polygon', 'text'],
                  },
                  x1: { type: Type.NUMBER },
                  y1: { type: Type.NUMBER },
                  x2: { type: Type.NUMBER },
                  y2: { type: Type.NUMBER },
                  cx: { type: Type.NUMBER },
                  cy: { type: Type.NUMBER },
                  r: { type: Type.NUMBER },
                  w: { type: Type.NUMBER },
                  h: { type: Type.NUMBER },
                  startAngle: { type: Type.NUMBER },
                  endAngle: { type: Type.NUMBER },
                  points: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        x: { type: Type.NUMBER },
                        y: { type: Type.NUMBER },
                      },
                      required: ['x', 'y'],
                    },
                  },
                  label: { type: Type.STRING },
                  color: { type: Type.STRING },
                  fill: { type: Type.STRING },
                  dashed: { type: Type.BOOLEAN },
                  strokeWidth: { type: Type.NUMBER },
                },
                required: ['kind'],
              },
            },
          },
          required: ['title', 'subject', 'steps'],
        },
      },
      required: ['replyMarkdown', 'shouldDrawDiagram'],
    },
  };

  const jsonPromptConfig = {
    systemInstruction: `${TUTOR_SYSTEM_INSTRUCTION}\nReturn ONLY valid JSON with keys: replyMarkdown (string), shouldDrawDiagram (boolean), predictiveTip (string), diagram ({ title, subject, caption, steps: [...] }).`,
    responseMimeType: 'application/json',
  };

  const attempts = [
    { model: 'gemini-4-hydrogen', config: schemaConfig, delayMs: 550 },
    { model: 'gemini-3.1-flash-lite', config: jsonPromptConfig, delayMs: 1100 },
    { model: 'gemini-4-hydrogen', config: { ...jsonPromptConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }, delayMs: 0 },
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
        9500,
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
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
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
        history = [],
        whiteboardImageBase64,
        autoDrawDiagrams = true,
      } = req.body ?? {};

      if (typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Prompt is required.' });
      }

      const resolvedSubject =
        typeof subject === 'string'
          ? subject
          : typeof courseSubject === 'string'
            ? courseSubject
            : 'Interdisciplinary';

      const historySummary = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m: { role?: string; content?: string }) =>
              `${m.role === 'assistant' ? 'Teacher' : 'Student'}: ${(m.content || '').slice(0, 600)}`,
            )
            .join('\n')
        : '';

      const textPrompt = [
        `Course: ${typeof courseTitle === 'string' ? courseTitle : 'General Study'} (${resolvedSubject})`,
        autoDrawDiagrams
          ? 'Live Whiteboard Diagramming: ENABLED (generate a rich, accurate 10-26 step diagram in 800x520 coordinates whenever visually helpful).'
          : 'Live Whiteboard Diagramming: ON DEMAND ONLY.',
        historySummary ? `Recent conversation:\n${historySummary}` : '',
        `Student message: ${prompt.trim()}`,
      ]
        .filter(Boolean)
        .join('\n\n');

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
      parts.push({ text: textPrompt });

      const response = await generateTutorWithRetry(parts);
      const rawText = response.text ?? '{}';
      const parsed = extractJsonText(rawText);
      return res.json(parsed);
    } catch (error) {
      const { status, message } = parseApiError(error);
      console.error('Tutor API error:', status, message);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const { text, voiceId = 'EXAVITQu4vr4xnSDxMaL' } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }
      const trimmed = text.trim().slice(0, 1800);

      if (process.env.ELEVENLABS_API_KEY) {
        try {
          const elResponse = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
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
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        });
        const base64Audio =
          ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          return res.json({ mimeType: 'audio/wav', base64Audio, provider: 'gemini' });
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
