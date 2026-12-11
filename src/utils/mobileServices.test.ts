import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getNativeAiStatusPayload,
  getNativeCapabilities,
  nativeSearchResources,
  nativeSpeakWithAndroidTts,
  nativeStartVoiceInput,
  nativeStopAndroidTts,
  nativeTutorRequest,
  saveFileCrossPlatform,
} from './mobileServices';
import { isNativeAndroid } from './api';

type MockBridge = {
  isNativeAndroid: () => boolean;
  setSystemTheme: (isDark: boolean) => void;
  getNativeCapabilitiesJson: () => string;
  callGemini: (reqId: string, model: string, bodyJson: string) => void;
  fetchExternalJson: (reqId: string, url: string) => void;
  speakNativeText: (text: string, rate: number) => boolean;
  stopNativeSpeech: () => void;
  saveBase64File: (fileName: string, mimeType: string, base64OrDataUrl: string) => boolean;
  startNativeVoiceInput: () => void;
};

describe('mobileServices & Android GinJavaBridge receiver binding', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  function installStrictGinJavaBridge(handlers?: {
    onGemini?: (reqId: string, model: string, bodyJson: string) => void;
    onExternal?: (reqId: string, url: string) => void;
    onSaveFile?: (fileName: string, mimeType: string, base64OrDataUrl: string) => boolean;
    onVoiceInput?: () => void;
  }): MockBridge {
    const win: Record<string, unknown> = {};
    const bridge: MockBridge = {
      isNativeAndroid() {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
        return true;
      },
      setSystemTheme() {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
      },
      getNativeCapabilitiesJson() {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
        return JSON.stringify({
          isNative: true,
          hasGemini: true,
          hasSecondaryGemini: true,
          hasAndroidTts: true,
        });
      },
      callGemini(reqId: string, model: string, bodyJson: string) {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
        handlers?.onGemini?.(reqId, model, bodyJson);
      },
      fetchExternalJson(reqId: string, url: string) {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
        handlers?.onExternal?.(reqId, url);
      },
      speakNativeText() {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
        return true;
      },
      stopNativeSpeech() {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
      },
      saveBase64File(fileName: string, mimeType: string, base64OrDataUrl: string) {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
        return handlers?.onSaveFile ? handlers.onSaveFile(fileName, mimeType, base64OrDataUrl) : true;
      },
      startNativeVoiceInput() {
        if (this !== bridge) throw new Error("Java bridge method can't be invoked on a non-injected object.");
        handlers?.onVoiceInput?.();
      },
    };
    win.EpiqueAndroid = bridge;
    (globalThis as { window?: unknown }).window = win;
    return bridge;
  }

  it('preserves strict bridge receiver for native capabilities & TTS calls', () => {
    installStrictGinJavaBridge();
    assert.equal(isNativeAndroid(), true);
    const caps = getNativeCapabilities();
    assert.equal(caps.hasGemini, true);
    assert.equal(caps.hasAndroidTts, true);

    const status = getNativeAiStatusPayload();
    assert.equal(status.hasPrimaryGeminiKey, true);
    assert.equal(status.models[0].id, 'gemini-3.5-flash-lite');

    assert.equal(nativeSpeakWithAndroidTts('Hello scholar', 1.0), true);
    assert.doesNotThrow(() => nativeStopAndroidTts());
  });

  it('invokes Gemini over strict GinJavaBridge and returns finalized tutor payload', async () => {
    installStrictGinJavaBridge({
      onGemini: (reqId, model) => {
        const resolve = (globalThis.window as unknown as {
          __epiqueNativeResolve: (id: string, payload: string) => void;
        }).__epiqueNativeResolve;
        queueMicrotask(() => {
          resolve(
            reqId,
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          sessionTitle: 'Quadratic Roots',
                          detectedSubject: 'Mathematics',
                          replyMarkdown: `Answered cleanly by ${model}.`,
                          shouldDrawDiagram: false,
                          keywords: [{ term: 'Root', definition: 'Value making f(x)=0' }],
                          widgets: [],
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
          );
        });
      },
      onExternal: (reqId) => {
        const resolve = (globalThis.window as unknown as {
          __epiqueNativeResolve: (id: string, payload: string) => void;
        }).__epiqueNativeResolve;
        queueMicrotask(() => resolve(reqId, JSON.stringify({ query: { pages: {} } })));
      },
    });

    const result = await nativeTutorRequest({
      prompt: 'Solve x^2 - 5x + 6 = 0',
      subject: 'Mathematics',
      syllabus: 'ZIMSEC',
      boardUsageRatio: 0,
    });

    assert.equal(result.sessionTitle, 'Quadratic Roots');
    assert.equal(result.detectedSubject, 'Mathematics');
    assert.match(String(result.replyMarkdown), /Answered cleanly by gemini-3\.5-flash-lite/);
  });

  it('auto-rescues cleanly when native Gemini models error temporarily', async () => {
    installStrictGinJavaBridge({
      onGemini: (reqId) => {
        const reject = (globalThis.window as unknown as {
          __epiqueNativeReject: (id: string, msg: string) => void;
        }).__epiqueNativeReject;
        queueMicrotask(() => reject(reqId, '503 busy'));
      },
    });

    const rescued = await nativeTutorRequest({
      prompt: 'Explain osmosis in plant cells',
      subject: 'Biology',
      syllabus: 'ZIMSEC',
      boardUsageRatio: 35,
    });

    assert.equal(rescued.detectedSubject, 'Biology');
    assert.match(String(rescued.replyMarkdown), /High-Demand Auto-Rescue Active/);
  });

  it('searches Wikipedia educational resources cleanly via strict native bridge', async () => {
    installStrictGinJavaBridge({
      onExternal: (reqId, url) => {
        const resolve = (globalThis.window as unknown as {
          __epiqueNativeResolve: (id: string, payload: string) => void;
        }).__epiqueNativeResolve;
        queueMicrotask(() => {
          if (url.includes('wikipedia.org') && url.includes('list=search')) {
            resolve(
              reqId,
              JSON.stringify({
                query: {
                  search: [{ title: 'Osmosis', snippet: 'Movement of water across a membrane.' }],
                },
              }),
            );
          } else {
            resolve(reqId, JSON.stringify({}));
          }
        });
      },
    });

    const out = await nativeSearchResources('Osmosis');
    assert.equal(out.resources.some((r) => r.title === 'Osmosis'), true);
  });

  it('routes file saving and voice input strictly through window.EpiqueAndroid', () => {
    let savedArgs: [string, string, string] | null = null;
    let voiceTranscript = '';
    installStrictGinJavaBridge({
      onSaveFile: (fileName, mimeType, base64OrDataUrl) => {
        savedArgs = [fileName, mimeType, base64OrDataUrl];
        return true;
      },
      onVoiceInput: () => {
        const cb = (globalThis.window as unknown as {
          __epiqueNativeVoiceCallback?: (t: string | null, e: string | null) => void;
        }).__epiqueNativeVoiceCallback;
        cb?.('Explain Newton second law', null);
      },
    });

    const saved = saveFileCrossPlatform({
      fileName: 'notes.pdf',
      mimeType: 'application/pdf',
      dataUrlOrBase64: 'data:application/pdf;base64,JVBERi0=',
    });
    assert.equal(saved, true);
    assert.deepEqual(savedArgs, ['notes.pdf', 'application/pdf', 'data:application/pdf;base64,JVBERi0=']);

    const voiceStarted = nativeStartVoiceInput((t) => {
      voiceTranscript = t;
    });
    assert.equal(voiceStarted, true);
    assert.equal(voiceTranscript, 'Explain Newton second law');
  });
});
