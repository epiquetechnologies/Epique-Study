import React, { useEffect, useState } from 'react';
import { Cpu, Moon, ShieldCheck, Sun, Volume2, X, Zap } from 'lucide-react';
import type { AiReliabilityMode, AppSettings, SyllabusBoard, TtsProvider } from '../types/study';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

interface AiStatusData {
  hasPrimaryGeminiKey: boolean;
  hasFallbackGeminiKey: boolean;
  hasGroqBackup: boolean;
  hasOpenRouterBackup: boolean;
  curatedSyllabusRescueReady: boolean;
  models: Array<{
    id: string;
    tier: string;
    status: 'ready' | 'cooldown';
    cooldownRemainingMs: number;
    recentSpikes: number;
  }>;
}

const SYLLABUS_OPTIONS: SyllabusBoard[] = ['ZIMSEC', 'Cambridge IGCSE', 'IB Diploma', 'General'];

const GEMINI_VOICE_OPTIONS = [
  { id: 'Kore', label: 'Kore — Warm Clear Tutor' },
  { id: 'Puck', label: 'Puck — Energetic Guide' },
  { id: 'Charon', label: 'Charon — Calm Professor' },
  { id: 'Fenrir', label: 'Fenrir — Deep Authoritative' },
  { id: 'Zephyr', label: 'Zephyr — Bright Articulation' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
}) => {
  const [browserVoices, setBrowserVoices] = useState<string[]>([]);
  const [hasElevenLabs, setHasElevenLabs] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiStatusData | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch('/api/ai/tts/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.elevenlabs === 'boolean') {
          setHasElevenLabs(data.elevenlabs);
        }
      })
      .catch(() => {});

    fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AiStatusData | null) => {
        if (data) setAiStatus(data);
      })
      .catch(() => {});

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const loadVoices = () => {
        const list = window.speechSynthesis
          .getVoices()
          .map((v) => v.name)
          .filter(Boolean)
          .slice(0, 12);
        if (list.length > 0) setBrowserVoices(list);
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, [open]);

  if (!open) return null;

  const handleTestVoice = async () => {
    setTestingVoice(true);
    const sample = 'Welcome to Epique Study. Let us explore this concept clearly step by step.';
    try {
      if (settings.ttsProvider !== 'browser') {
        const resp = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: sample,
            provider: settings.ttsProvider,
            voice: settings.ttsVoice,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { mimeType?: string; base64Audio?: string };
          if (data.base64Audio && data.mimeType) {
            const audio = new Audio(`data:${data.mimeType};base64,${data.base64Audio}`);
            audio.playbackRate = settings.voiceRate;
            audio.onended = () => setTestingVoice(false);
            audio.onerror = () => setTestingVoice(false);
            await audio.play();
            return;
          }
        }
      }
    } catch {
      // Fallback to browser synthesis
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(sample);
      const match = window.speechSynthesis
        .getVoices()
        .find((v) => v.name === settings.ttsVoice);
      if (match) utter.voice = match;
      utter.rate = settings.voiceRate;
      utter.onend = () => setTestingVoice(false);
      utter.onerror = () => setTestingVoice(false);
      window.speechSynthesis.speak(utter);
    } else {
      setTestingVoice(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio Settings"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#16161A] p-6 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto no-scrollbar">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
            Epique Study Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 rounded-full bg-[#F4F4F6] dark:bg-[#222227] inline-flex items-center justify-center hover:opacity-80 text-neutral-700 dark:text-neutral-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preferred Syllabus Dropdown */}
        <div className="space-y-2">
          <label
            htmlFor="settings-syllabus-select"
            className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400"
          >
            Preferred Examination Syllabus
          </label>
          <select
            id="settings-syllabus-select"
            value={settings.syllabus}
            onChange={(e) => onUpdateSettings({ syllabus: e.target.value as SyllabusBoard })}
            className="w-full rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2.5 text-sm font-semibold text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
          >
            {SYLLABUS_OPTIONS.map((board) => (
              <option key={board} value={board}>
                {board}
              </option>
            ))}
          </select>
        </div>

        {/* Theme Switcher */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
            Appearance Theme
          </span>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227]">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              className={`inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-all ${
                settings.theme === 'light'
                  ? 'bg-white text-neutral-950 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light Paper
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              className={`inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-all ${
                settings.theme === 'dark'
                  ? 'bg-[#141416] text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Obsidian Dark
            </button>
          </div>
        </div>

        {/* Friendly vs Formal Academic Language Ratio Slider */}
        <div className="space-y-2 rounded-2xl bg-[#F8F8FA] dark:bg-[#1E1E24] p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label
              htmlFor="tone-ratio-slider"
              className="font-semibold text-neutral-950 dark:text-white"
            >
              Explanation Style
            </label>
            <span className="font-tabular font-semibold text-neutral-600 dark:text-neutral-300">
              {(settings.toneRatio ?? 35) <= 30
                ? 'Simple & Friendly'
                : (settings.toneRatio ?? 35) <= 65
                  ? 'Clear & Balanced'
                  : 'Formal Academic'}
            </span>
          </div>
          <input
            id="tone-ratio-slider"
            type="range"
            min="0"
            max="100"
            step="5"
            value={settings.toneRatio ?? 35}
            onChange={(e) => onUpdateSettings({ toneRatio: parseInt(e.target.value, 10) })}
            className="w-full accent-neutral-950 dark:accent-white"
          />
          <div className="flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400">
            <span>Everyday friendly (0%)</span>
            <span>Balanced ({settings.toneRatio ?? 35}%)</span>
            <span>Formal exam (100%)</span>
          </div>
        </div>

        {/* AI Reliability & Spike Protection */}
        <div className="space-y-3 rounded-2xl bg-[#F8F8FA] dark:bg-[#1E1E24] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-neutral-950 dark:text-white">
                AI Reliability & Spike Protection
              </span>
            </div>
            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200/50 dark:border-emerald-800/40">
              {aiStatus?.hasFallbackGeminiKey ? 'Dual Keys Active' : 'Spike Guard On'}
            </span>
          </div>

          <div>
            <label
              htmlFor="settings-ai-mode"
              className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1"
            >
              Model Selection Strategy
            </label>
            <select
              id="settings-ai-mode"
              value={settings.aiReliabilityMode || 'adaptive'}
              onChange={(e) =>
                onUpdateSettings({ aiReliabilityMode: e.target.value as AiReliabilityMode })
              }
              className="w-full rounded-xl bg-white dark:bg-[#26262E] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
            >
              <option value="adaptive">
                Adaptive Multi-Model (Least Spikes — Auto Failover)
              </option>
              <option value="high_stability">
                High Stability (gemini-3.5-flash / 3.6-flash priority)
              </option>
              <option value="ultra_fast">
                Ultra-Fast (gemini-3.5-flash-lite priority)
              </option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
            <div className="p-2 rounded-xl bg-white dark:bg-[#26262E] border border-neutral-100 dark:border-white/5 space-y-0.5">
              <p className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1">
                <Cpu className="w-3 h-3 text-sky-500" /> Gemini Models
              </p>
              <p className="text-neutral-500 dark:text-neutral-400">
                3.5-Flash, 3.5-Lite, 3.6-Flash
              </p>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-[#26262E] border border-neutral-100 dark:border-white/5 space-y-0.5">
              <p className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1">
                <Zap className="w-3 h-3 text-amber-500" /> Backup Ready
              </p>
              <p className="text-neutral-500 dark:text-neutral-400">
                {aiStatus?.hasGroqBackup
                  ? 'Groq Llama 3.3 Active'
                  : 'Syllabus Auto-Rescue'}
              </p>
            </div>
          </div>
        </div>

        {/* TTS Provider & Voice Customization */}
        <div className="space-y-2.5 rounded-2xl bg-[#F8F8FA] dark:bg-[#1E1E24] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              Tutor Voice & TTS Provider
            </span>
            <button
              type="button"
              onClick={handleTestVoice}
              disabled={testingVoice}
              className="inline-flex items-center gap-1 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-2.5 py-1 text-[11px] font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Volume2 className="w-3 h-3" />
              {testingVoice ? 'Playing...' : 'Test Voice'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="settings-tts-provider"
                className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1"
              >
                TTS Engine
              </label>
              <select
                id="settings-tts-provider"
                value={settings.ttsProvider}
                onChange={(e) => {
                  const nextProv = e.target.value as TtsProvider;
                  const nextVoice =
                    nextProv === 'gemini'
                      ? 'Kore'
                      : nextProv === 'browser'
                        ? browserVoices[0] || 'Default'
                        : 'EXAVITQu4vr4xnSDxMaL';
                  onUpdateSettings({ ttsProvider: nextProv, ttsVoice: nextVoice });
                }}
                className="w-full rounded-xl bg-white dark:bg-[#26262E] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
              >
                <option value="gemini">Gemini Studio Neural</option>
                <option value="browser">Device Browser Speech</option>
                <option value="elevenlabs" disabled={!hasElevenLabs}>
                  ElevenLabs {!hasElevenLabs ? '(Server Key Unset)' : ''}
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-tts-voice"
                className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1"
              >
                Voice Profile
              </label>
              {settings.ttsProvider === 'gemini' ? (
                <select
                  id="settings-tts-voice"
                  value={settings.ttsVoice}
                  onChange={(e) => onUpdateSettings({ ttsVoice: e.target.value })}
                  className="w-full rounded-xl bg-white dark:bg-[#26262E] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
                >
                  {GEMINI_VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              ) : settings.ttsProvider === 'browser' ? (
                <select
                  id="settings-tts-voice"
                  value={settings.ttsVoice}
                  onChange={(e) => onUpdateSettings({ ttsVoice: e.target.value })}
                  className="w-full rounded-xl bg-white dark:bg-[#26262E] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
                >
                  {browserVoices.length === 0 ? (
                    <option value="Default">System Default Voice</option>
                  ) : (
                    browserVoices.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))
                  )}
                </select>
              ) : (
                <select
                  id="settings-tts-voice"
                  value={settings.ttsVoice}
                  onChange={(e) => onUpdateSettings({ ttsVoice: e.target.value })}
                  className="w-full rounded-xl bg-white dark:bg-[#26262E] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
                >
                  <option value="EXAVITQu4vr4xnSDxMaL">Sarah — Clear Scholar</option>
                  <option value="21m00Tcm4TlvDq8ikWAM">Rachel — Warm Educator</option>
                  <option value="pNInz6obpgDQGcFmaJgB">Adam — Crisp Lecturer</option>
                </select>
              )}
            </div>
          </div>
        </div>

        {/* Toggles */}
        <div className="space-y-3">
          {(
            [
              {
                key: 'editorialSerif',
                label: 'Lora Serif Tutor Reading Mode',
                desc: 'Use classic serif typography for long-form explanations',
              },
              {
                key: 'autoDrawDiagrams',
                label: 'Auto-Draw Live Diagrams',
                desc: 'Illustrate anatomy, algebra, physics & geography automatically',
              },
              {
                key: 'autoSpeak',
                label: 'Auto-Speak Replies',
                desc: 'Narrate new tutor messages via selected TTS voice',
              },
              {
                key: 'autoCacheOffline',
                label: 'Offline Auto-Caching',
                desc: 'Save chats, formulas & diagrams locally in IndexedDB',
              },
            ] as const
          ).map((item) => {
            const active = settings[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-1"
              >
                <div>
                  <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                    {item.label}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={item.label}
                  onClick={() => onUpdateSettings({ [item.key]: !active })}
                  className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                    active
                      ? 'bg-[#141416] dark:bg-white'
                      : 'bg-neutral-200 dark:bg-[#2C2C34]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full transition-transform ${
                      active
                        ? 'translate-x-5 bg-white dark:bg-[#0B0B0D]'
                        : 'translate-x-0 bg-white dark:bg-neutral-400'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        {/* Voice Speed Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="voice-rate-slider" className="font-semibold text-neutral-800 dark:text-neutral-200">
              Speech Playback Speed
            </label>
            <span className="font-tabular font-semibold text-neutral-500 dark:text-neutral-400">
              {settings.voiceRate.toFixed(1)}x
            </span>
          </div>
          <input
            id="voice-rate-slider"
            type="range"
            min="0.8"
            max="1.5"
            step="0.1"
            value={settings.voiceRate}
            onChange={(e) => onUpdateSettings({ voiceRate: parseFloat(e.target.value) })}
            className="w-full accent-neutral-950 dark:accent-white"
          />
        </div>

        <div className="pt-2 flex items-center justify-between gap-3">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-5 py-2.5 text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
