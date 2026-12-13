import React from 'react';
import { GraduationCap } from 'lucide-react';

export const GLOBAL_GRADE_LEVEL_PRESETS = [
  '5th Grade',
  'Grade 6',
  'Grade 7',
  'Form 1 / Grade 8',
  'Form 2 / Grade 9',
  'Form 3 / Grade 10',
  'Form 4 / O-Level',
  'Form 5 / Year 12',
  'Form 6 / A-Level',
  'University / College',
] as const;

interface GradeLevelSelectorProps {
  value: string;
  onChange: (next: string) => void;
  compact?: boolean;
  label?: string;
}

export const GradeLevelSelector: React.FC<GradeLevelSelectorProps> = ({
  value,
  onChange,
  compact = false,
  label = 'Grade / Form / Class Level',
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900 dark:text-neutral-100">
          <GraduationCap className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
          <span>{label}</span>
        </label>
        <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
          Any region supported
        </span>
      </div>

      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 60))}
        maxLength={60}
        placeholder="e.g. 5th Grade, Grade 6, Form 3, Year 10, A-Level"
        aria-label={label}
        className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-[#222227] text-xs font-medium text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white"
      />

      <div
        className={`flex flex-wrap gap-1.5 ${
          compact ? 'max-h-24 overflow-y-auto no-scrollbar' : ''
        }`}
      >
        {GLOBAL_GRADE_LEVEL_PRESETS.map((preset) => {
          const active = value.trim().toLowerCase() === preset.toLowerCase();
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                active
                  ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                  : 'bg-[#F4F4F6] dark:bg-[#222227] text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {preset}
            </button>
          );
        })}
      </div>
    </div>
  );
};
