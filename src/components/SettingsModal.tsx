import React, { useEffect, useState } from 'react';
import { Bell, Download, KeyRound, Mail, MessageCircle, Monitor, Moon, ShieldCheck, Smartphone, Sun, Volume2, X } from 'lucide-react';
import type { AiReliabilityMode, AppSettings, SyllabusBoard, TtsProvider } from '../types/study';
import { PWAInstallButton } from './PWAInstallButton';
import { apiUrl, isNativeStandaloneApp } from '../utils/api';
import {
  getNativeAiStatusPayload,
  nativeSpeakWithAndroidTts,
  nativeStopAndroidTts,
  nativeTtsRequest,
} from '../utils/mobileServices';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSendTestReminder?: () => void | string | Promise<void | string>;
  isGuest?: boolean;
  betaUnlocked?: boolean;
  guestTrialRemainingMs?: number | null;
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

const RELIABILITY_MODES: Array<{
  id: AiReliabilityMode;
  label: string;
  desc: string;
}> = [
  {
    id: 'adaptive',
    label: 'Adaptive',
    desc: 'Routes around busy endpoints automatically with multi-provider failover.',
  },
  {
    id: 'high_stability',
    label: 'Stable',
    desc: 'Prioritizes Gemini 3.5/3.6 Flash for rich diagrams and structured JSON.',
  },
  {
    id: 'ultra_fast',
    label: 'Fast',
    desc: 'Favors Flash-Lite models with tighter timeouts for rapid replies.',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  onSendTestReminder,
  isGuest = true,
  betaUnlocked = false,
  guestTrialRemainingMs = null,
}) => {
  const [browserVoices, setBrowserVoices] = useState<string[]>([]);
  const [hasElevenLabs, setHasElevenLabs] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiStatusData | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);
  const [apkInfo, setApkInfo] = useState<{ available: boolean; sizeBytes?: number } | null>(null);
  const [exeInfo, setExeInfo] = useState<{ available: boolean; sizeBytes?: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setReminderNotice(null);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPermission(Notification.permission);
    }

    if (isNativeStandaloneApp()) {
      setHasElevenLabs(false);
      setAiStatus(getNativeAiStatusPayload());
      setApkInfo(null);
      setExeInfo(null);
    } else {
      fetch(apiUrl('/api/ai/tts/capabilities'))
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && typeof data.elevenlabs === 'boolean') {
            setHasElevenLabs(data.elevenlabs);
          }
        })
        .catch(() => {});

      fetch(apiUrl('/api/ai/status'))
        .then((r) => (r.ok ? r.json() : null))
        .then((data: AiStatusData | null) => {
          if (data) setAiStatus(data);
        })
        .catch(() => {});

      fetch(apiUrl('/api/download/apk/status'))
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { available?: boolean; sizeBytes?: number } | null) => {
          if (data && typeof data.available === 'boolean') {
            setApkInfo({ available: data.available, sizeBytes: data.sizeBytes });
          }
        })
        .catch(() => {});

      fetch(apiUrl('/api/download/windows/status'))
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { available?: boolean; sizeBytes?: number } | null) => {
          if (data && typeof data.available === 'boolean') {
            setExeInfo({ available: data.available, sizeBytes: data.sizeBytes });
          }
        })
        .catch(() => {});
    }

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

  const activeReliability = settings.aiReliabilityMode || 'adaptive';
  const activeReliabilityObj =
    RELIABILITY_MODES.find((m) => m.id === activeReliability) ?? RELIABILITY_MODES[0];
  const boardUsageRatio = settings.boardUsageRatio ?? (settings.autoDrawDiagrams === false ? 0 : 35);

  const readyModelsCount = aiStatus
    ? aiStatus.models.filter((m) => m.status === 'ready').length
    : 2;

  const handleToggleDailyReminder = async () => {
    const nextEnabled = !settings.dailyReminderEnabled;
    if (nextEnabled && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          const perm = await Notification.requestPermission();
          setNotifPermission(perm);
        } catch {
          // ignore
        }
      }
    }
    onUpdateSettings({ dailyReminderEnabled: nextEnabled });
    setReminderNotice(
      nextEnabled
        ? `Daily study reminder scheduled for ${settings.dailyReminderTime || '18:00'}.`
        : 'Daily reminders paused.',
    );
  };

  const handleRequestNotifPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setReminderNotice('Browser notifications unsupported here; in-app reminders will still appear.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      setReminderNotice(
        perm === 'granted'
          ? 'Browser notifications enabled.'
          : 'Notifications blocked in browser settings; in-app banners will remind you instead.',
      );
    } catch {
      setReminderNotice('Could not request permission right now.');
    }
  };

  const handleTestVoice = async () => {
    setTestingVoice(true);
    const sample = 'Welcome to Epique Study. Let us explore this concept clearly step by step.';
    try {
      if (isNativeStandaloneApp()) {
        nativeStopAndroidTts();
        if (settings.ttsProvider !== 'browser') {
          const nativeAudio = await nativeTtsRequest(sample, settings.ttsVoice);
          if (nativeAudio?.base64Audio && nativeAudio?.mimeType) {
            const audio = new Audio(`data:${nativeAudio.mimeType};base64,${nativeAudio.base64Audio}`);
            audio.playbackRate = settings.voiceRate;
            audio.onended = () => setTestingVoice(false);
            audio.onerror = () => setTestingVoice(false);
            await audio.play();
            return;
          }
        }
        if (nativeSpeakWithAndroidTts(sample, settings.voiceRate)) {
          window.setTimeout(() => setTestingVoice(false), 3800);
          return;
        }
      } else if (settings.ttsProvider !== 'browser') {
        const resp = await fetch(apiUrl('/api/ai/tts'), {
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



  const formattedTrialLeft =
    typeof guestTrialRemainingMs === 'number'
      ? `${Math.floor(Math.max(0, Math.ceil(guestTrialRemainingMs / 1000)) / 60)}m ${String(
          Math.max(0, Math.ceil(guestTrialRemainingMs / 1000)) % 60,
        ).padStart(2, '0')}s`
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Epique Study Studio Settings"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#16161A] p-6 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto no-scrollbar">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-neutral-950 dark:text-white">
              Epique Study Studio
            </h2>
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              Settings · Developed by Epique Technologies
            </p>
          </div>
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
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2">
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

        {/* Whiteboard Usage Frequency Slider */}
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label
              htmlFor="board-usage-slider"
              className="font-semibold text-neutral-950 dark:text-white"
            >
              Whiteboard Usage Frequency
            </label>
            <span className="font-tabular font-semibold text-neutral-600 dark:text-neutral-300">
              {boardUsageRatio === 0
                ? 'Off'
                : boardUsageRatio <= 35
                  ? 'Only Essential'
                  : boardUsageRatio <= 70
                    ? 'Balanced'
                    : 'Visual Heavy'}
            </span>
          </div>
          <input
            id="board-usage-slider"
            type="range"
            min="0"
            max="100"
            step="5"
            value={boardUsageRatio}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              onUpdateSettings({
                boardUsageRatio: val,
                autoDrawDiagrams: val > 0,
              });
            }}
            className="w-full accent-neutral-950 dark:accent-white"
          />
          <div className="flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400">
            <span>Off (0%)</span>
            <span>Essential ({boardUsageRatio}%)</span>
            <span>Visual Heavy (100%)</span>
          </div>
        </div>

        {/* Clean Hairline Section: AI Reliability & Spike Protection */}
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                AI Reliability & Failover
              </span>
            </div>
            <span className="text-[11px] font-tabular font-medium text-neutral-500 dark:text-neutral-400 shrink-0">
              {readyModelsCount}/{aiStatus?.models.length ?? 2} ready ·{' '}
              {aiStatus?.hasFallbackGeminiKey ? 'Dual Keys' : 'Spike Guard'}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Model selection strategy"
            className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227]"
          >
            {RELIABILITY_MODES.map((mode) => {
              const selected = activeReliability === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onUpdateSettings({ aiReliabilityMode: mode.id })}
                  className={`rounded-full py-1.5 text-xs font-semibold transition-all ${
                    selected
                      ? 'bg-white dark:bg-[#141416] text-neutral-950 dark:text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
            <p>{activeReliabilityObj.desc}</p>
            <p className="font-tabular">
              Pool: Gemini 3.5 / 4 · Backup:{' '}
              {aiStatus?.hasGroqBackup
                ? 'Groq Active'
                : aiStatus?.hasOpenRouterBackup
                  ? 'OpenRouter Active'
                  : 'Syllabus Rescue Ready'}
            </p>
          </div>
        </div>

        {/* Clean Hairline Section: Daily Study Reminders */}
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-start gap-2 min-w-0">
              <Bell className="w-4 h-4 text-neutral-700 dark:text-neutral-300 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                  Daily Study Reminders
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Protect your daily streak with a gentle check-in alert
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.dailyReminderEnabled)}
              aria-label="Daily Study Reminders"
              onClick={handleToggleDailyReminder}
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                settings.dailyReminderEnabled
                  ? 'bg-[#141416] dark:bg-white'
                  : 'bg-neutral-200 dark:bg-[#2C2C34]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full transition-transform ${
                  settings.dailyReminderEnabled
                    ? 'translate-x-5 bg-white dark:bg-[#0B0B0D]'
                    : 'translate-x-0 bg-white dark:bg-neutral-400'
                }`}
              />
            </button>
          </div>

          {settings.dailyReminderEnabled && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
                <span>Reminder time</span>
                <input
                  type="time"
                  aria-label="Daily reminder time"
                  value={settings.dailyReminderTime || '18:00'}
                  onChange={(e) => onUpdateSettings({ dailyReminderTime: e.target.value })}
                  className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1 text-xs font-semibold font-tabular text-neutral-950 dark:text-white focus:outline-none"
                />
              </label>

              <div className="flex items-center gap-1.5">
                {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={handleRequestNotifPermission}
                    className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-85"
                  >
                    Allow Browser Alerts
                  </button>
                )}
                {onSendTestReminder && (
                  <button
                    type="button"
                    onClick={async () => {
                      const resultMsg = await onSendTestReminder();
                      setReminderNotice(
                        typeof resultMsg === 'string' && resultMsg
                          ? resultMsg
                          : 'Test reminder sent!',
                      );
                    }}
                    className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1 text-[11px] font-semibold hover:opacity-90"
                  >
                    Test Alert
                  </button>
                )}
              </div>
            </div>
          )}

          {reminderNotice && (
            <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
              {reminderNotice}
            </p>
          )}
        </div>

        {/* TTS Provider & Voice Customization */}
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2.5">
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
                className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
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
                  className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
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
                  className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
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
                  className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#222227] px-3 py-2 text-xs font-semibold text-neutral-950 dark:text-white focus:outline-none"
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
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] space-y-3">
          {(
            [
              {
                key: 'editorialSerif',
                label: 'Lora Serif Tutor Reading Mode',
                desc: 'Use classic serif typography for long-form explanations',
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

        {/* Developer Credentials, Support Links & Lora PDF Documentation */}
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.07] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-950 dark:text-white">
              <KeyRound className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
              Epique Technologies · Beta Support
            </span>
            <span className="text-[11px] font-digits font-semibold text-neutral-500 dark:text-neutral-400">
              {!isGuest
                ? betaUnlocked
                  ? 'Signed In · Active'
                  : 'Google Connected'
                : formattedTrialLeft
                  ? `Guest · ${formattedTrialLeft}`
                  : betaUnlocked
                    ? 'Beta Active'
                    : 'Beta Locked'}
            </span>
          </div>

          <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-500 dark:text-neutral-400">Company</span>
              <span className="font-semibold text-neutral-950 dark:text-white">
                Epique Technologies
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-500 dark:text-neutral-400">Support Email</span>
              <a
                href="mailto:epiquetechnologies@gmail.com"
                className="inline-flex items-center gap-1.5 font-semibold text-neutral-950 dark:text-white hover:underline"
              >
                <Mail className="w-3.5 h-3.5" />
                epiquetechnologies@gmail.com
              </a>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-500 dark:text-neutral-400">Senior Developer (Leon)</span>
              <a
                href="https://wa.me/263780619021"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold font-digits text-neutral-950 dark:text-white hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                +263 78 061 9021
              </a>
            </div>
          </div>

          {apkInfo?.available && (
            <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-white dark:bg-[#16161A] flex items-center justify-center text-neutral-900 dark:text-white shrink-0">
                  <Smartphone className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                    Android Package (APK)
                  </p>
                  <p className="text-[11px] font-tabular text-neutral-500 dark:text-neutral-400">
                    {apkInfo.sizeBytes
                      ? `${(apkInfo.sizeBytes / (1024 * 1024)).toFixed(1)} MB · Ready to install`
                      : 'Ready to install'}
                  </p>
                </div>
              </div>
              <a
                href="/api/download/apk"
                download="Epique-Study-Studio.apk"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-2 text-xs font-semibold hover:opacity-90 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download APK</span>
              </a>
            </div>
          )}

          {exeInfo?.available && (
            <div className="rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-white dark:bg-[#16161A] flex items-center justify-center text-neutral-900 dark:text-white shrink-0">
                  <Monitor className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                    Windows Desktop App (.exe)
                  </p>
                  <p className="text-[11px] font-tabular text-neutral-500 dark:text-neutral-400">
                    {exeInfo.sizeBytes
                      ? `${(exeInfo.sizeBytes / (1024 * 1024)).toFixed(1)} MB · Standalone app`
                      : 'Standalone app'}
                  </p>
                </div>
              </div>
              <a
                href="/api/download/windows"
                download="Epique-Study-Studio.exe"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3.5 py-2 text-xs font-semibold hover:opacity-90 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .exe</span>
              </a>
            </div>
          )}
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
