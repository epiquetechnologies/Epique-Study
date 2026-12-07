import React from 'react';
import { Moon, Sun, X } from 'lucide-react';
import type { AppSettings } from '../types/study';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio Settings"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#16161A] p-6 shadow-2xl space-y-6">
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
                desc: 'Illustrate algebra, physics & geography visuals automatically',
              },
              {
                key: 'autoSpeak',
                label: 'Auto-Speak Replies',
                desc: 'Narrate new tutor messages via voice output',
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
