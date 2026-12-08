import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Database,
  LogIn,
  LogOut,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { Course, HighlightNote, UserProfile } from '../types/study';
import {
  calculateMasteryTrajectory,
  forecastCourseMastery,
} from '../utils/analytics';

interface AnalyticsProfileViewProps {
  profile: UserProfile;
  courses: Course[];
  highlights: HighlightNote[];
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteHighlight: (id: string) => void;
  onSelectCourse: (courseId: string) => void;
  onCacheAllOffline: () => Promise<void>;
  onClearOffline: () => Promise<void>;
  authError: string | null;
}

type ProfileDropdown = 'analytics' | 'highlights' | 'storage' | null;

export const AnalyticsProfileView: React.FC<AnalyticsProfileViewProps> = ({
  profile,
  courses,
  highlights,
  onSignInGoogle,
  onSignOut,
  onDeleteHighlight,
  onSelectCourse,
  onCacheAllOffline,
  onClearOffline,
  authError,
}) => {
  const [openPanel, setOpenPanel] = useState<ProfileDropdown>('analytics');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  const subjectOptions = useMemo(() => {
    const s = new Set(courses.map((c) => c.subject));
    return ['All', ...Array.from(s)];
  }, [courses]);

  const scopedCourses = useMemo(
    () =>
      selectedSubject === 'All'
        ? courses
        : courses.filter((c) => c.subject === selectedSubject),
    [courses, selectedSubject],
  );

  const trajectory = useMemo(
    () => calculateMasteryTrajectory(scopedCourses, profile.studyMinutes),
    [scopedCourses, profile.studyMinutes],
  );
  const forecasts = useMemo(
    () => forecastCourseMastery(scopedCourses),
    [scopedCourses],
  );

  const chartW = 540;
  const chartH = 165;
  const padX = 28;
  const padY = 18;

  const toPoints = (vals: number[]) =>
    vals
      .map((v, i) => {
        const x = padX + (i / Math.max(1, vals.length - 1)) * (chartW - padX * 2);
        const y = chartH - padY - (v / 100) * (chartH - padY * 2);
        return `${x},${y}`;
      })
      .join(' ');

  const projectedLine = toPoints(trajectory.map((t) => t.projectedScore));
  const baselineLine = toPoints(trajectory.map((t) => t.baselineScore));

  const copyExcerpt = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const togglePanel = (key: Exclude<ProfileDropdown, null>) => {
    setOpenPanel((curr) => (curr === key ? null : key));
  };

  const cachedCount = courses.filter((c) => c.offlineCached).length;

  return (
    <div className="space-y-4 pb-24 md:pb-12 max-w-4xl mx-auto">
      {/* Compact Profile Identity Card */}
      <section className="rounded-[24px] bg-white dark:bg-[#16161A] shadow-[0_2px_16px_rgba(0,0,0,0.045)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center text-lg font-bold shrink-0">
            {profile.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-neutral-950 dark:text-white truncate">
              {profile.displayName}
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {profile.isGuest ? 'Guest Study Mode · Local Sync' : 'Google Synced · Cloud Active'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {profile.isGuest ? (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="inline-flex items-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-4 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-85 transition-opacity whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Switch to Guest
            </button>
          )}
        </div>
      </section>

      {authError && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {authError}
        </div>
      )}

      {/* Compact 4-Metric KPI Strip (Default 0 for new users) */}
      <section className="grid grid-cols-4 gap-2.5 sm:gap-3">
        {[
          { label: 'Total XP', value: profile.xp.toLocaleString() },
          { label: 'Streak', value: `${profile.streakDays}d` },
          { label: 'Time', value: `${profile.studyMinutes}m` },
          { label: 'Mastery', value: `${profile.masteryAvg}%` },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-[20px] bg-white dark:bg-[#16161A] shadow-[0_2px_12px_rgba(0,0,0,0.04)] px-3 py-3.5 text-center"
          >
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              {stat.label}
            </p>
            <p className="mt-0.5 text-base sm:text-xl font-bold text-neutral-950 dark:text-white font-tabular">
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      {/* Dropdown 1: Predictive Mastery & Spaced Repetition */}
      <section className="rounded-[24px] bg-white dark:bg-[#16161A] shadow-[0_2px_16px_rgba(0,0,0,0.04)] overflow-hidden">
        <button
          type="button"
          aria-expanded={openPanel === 'analytics'}
          onClick={() => togglePanel('analytics')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4 text-neutral-800 dark:text-neutral-200" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white truncate">
                Predictive Mastery & Review Queue
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-tabular truncate">
                7-day goal {trajectory[trajectory.length - 1]?.projectedScore ?? 0}% · {forecasts.length} courses tracked
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-neutral-500 transition-transform shrink-0 ${
              openPanel === 'analytics' ? 'rotate-180' : ''
            }`}
          />
        </button>

        <AnimatePresence initial={false}>
          {openPanel === 'analytics' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-5 pb-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    Focus subject filter
                  </span>
                  <select
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                    aria-label="Filter analytics by subject"
                    className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 focus:outline-none"
                  >
                    {subjectOptions.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="w-full overflow-hidden">
                  <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-40">
                    {[25, 50, 75, 100].map((tick) => {
                      const y = chartH - padY - (tick / 100) * (chartH - padY * 2);
                      return (
                        <g key={tick}>
                          <line
                            x1={padX}
                            y1={y}
                            x2={chartW - padX}
                            y2={y}
                            stroke="currentColor"
                            className="text-neutral-200 dark:text-neutral-800"
                            strokeDasharray="4 4"
                          />
                          <text
                            x={4}
                            y={y + 3}
                            fontSize="10"
                            className="fill-neutral-400 font-tabular"
                          >
                            {tick}
                          </text>
                        </g>
                      );
                    })}
                    <polyline
                      fill="none"
                      stroke="#9CA3AF"
                      strokeWidth="2"
                      strokeDasharray="5 5"
                      points={baselineLine}
                    />
                    <polyline
                      fill="none"
                      stroke="currentColor"
                      className="text-neutral-950 dark:text-white"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={projectedLine}
                    />
                  </svg>
                  <div className="flex items-center justify-between px-3 text-[11px] text-neutral-500 dark:text-neutral-400 font-tabular">
                    {trajectory.map((pt) => (
                      <span key={pt.dayLabel}>{pt.dayLabel}</span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  {forecasts.map((item) => (
                    <button
                      key={item.courseId}
                      type="button"
                      onClick={() => onSelectCourse(item.courseId)}
                      className="w-full text-left rounded-2xl bg-[#F6F6F8] dark:bg-[#202026] px-4 py-2.5 flex items-center justify-between gap-2 hover:opacity-85 transition-opacity"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-tabular">
                          Mastery {item.currentMastery}% → Projected {item.predicted7DayMastery}%
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold font-tabular text-neutral-700 dark:text-neutral-300 shrink-0">
                        {item.reviewPriority} · {item.recommendedMinutes}m
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Dropdown 2: Saved Study Highlights */}
      <section className="rounded-[24px] bg-white dark:bg-[#16161A] shadow-[0_2px_16px_rgba(0,0,0,0.04)] overflow-hidden">
        <button
          type="button"
          aria-expanded={openPanel === 'highlights'}
          onClick={() => togglePanel('highlights')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4 text-neutral-800 dark:text-neutral-200" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white truncate">
                Saved Study Highlights
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-tabular">
                {highlights.length} saved notes
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-neutral-500 transition-transform shrink-0 ${
              openPanel === 'highlights' ? 'rotate-180' : ''
            }`}
          />
        </button>

        <AnimatePresence initial={false}>
          {openPanel === 'highlights' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-5 pb-5 space-y-2.5">
                {highlights.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Tap Highlight on any tutor explanation to save key takeaways here.
                  </p>
                ) : (
                  highlights.map((hl) => {
                    const pillColor =
                      hl.color === 'amber'
                        ? 'bg-amber-200/75 text-amber-950 dark:bg-amber-400/25 dark:text-amber-100'
                        : hl.color === 'emerald'
                          ? 'bg-emerald-200/75 text-emerald-950 dark:bg-emerald-400/25 dark:text-emerald-100'
                          : hl.color === 'cobalt'
                            ? 'bg-sky-200/75 text-sky-950 dark:bg-sky-400/25 dark:text-sky-100'
                            : 'bg-neutral-300/70 text-neutral-950 dark:bg-neutral-600/45 dark:text-white';
                    return (
                      <div
                        key={hl.id}
                        className="rounded-3xl bg-[#F6F6F8] dark:bg-[#202026] px-4 py-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                            {hl.courseTitle}
                          </p>
                          <p className="text-xs sm:text-sm leading-relaxed">
                            <span
                              className={`inline rounded-2xl px-2.5 py-1 box-decoration-clone font-medium ${pillColor}`}
                            >
                              {hl.excerpt}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyExcerpt(hl.id, hl.excerpt)}
                            aria-label={`Copy highlight from ${hl.courseTitle}`}
                            className="w-8 h-8 rounded-full inline-flex items-center justify-center hover:bg-white dark:hover:bg-neutral-800"
                          >
                            {copiedId === hl.id ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHighlight(hl.id)}
                            aria-label={`Delete highlight from ${hl.courseTitle}`}
                            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-neutral-500 hover:text-red-600 hover:bg-white dark:hover:bg-neutral-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Dropdown 3: Offline Storage & Sync */}
      <section className="rounded-[24px] bg-white dark:bg-[#16161A] shadow-[0_2px_16px_rgba(0,0,0,0.04)] overflow-hidden">
        <button
          type="button"
          aria-expanded={openPanel === 'storage'}
          onClick={() => togglePanel('storage')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-center shrink-0">
              <Database className="w-4 h-4 text-neutral-800 dark:text-neutral-200" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white truncate">
                Offline Storage & Cache
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-tabular">
                {cachedCount} of {courses.length} courses cached locally
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-neutral-500 transition-transform shrink-0 ${
              openPanel === 'storage' ? 'rotate-180' : ''
            }`}
          />
        </button>

        <AnimatePresence initial={false}>
          {openPanel === 'storage' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-5 pb-5 space-y-3">
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Chats, LaTeX proofs, diagram vectors, and course covers stay cached automatically in IndexedDB for offline access.
                </p>

                {cacheNotice && (
                  <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                    {cacheNotice}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onCacheAllOffline();
                      setCacheNotice('All courses & diagrams cached offline.');
                    }}
                    className="flex-1 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-2.5 text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    Sync All Offline
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onClearOffline();
                      setCacheNotice('Local cache cleared and reset.');
                    }}
                    className="flex-1 rounded-full bg-[#F4F4F6] dark:bg-[#222227] py-2.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:opacity-85 transition-opacity"
                  >
                    Reset Cache
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
};
