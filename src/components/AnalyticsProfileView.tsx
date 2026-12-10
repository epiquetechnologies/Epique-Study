import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Database,
  Flame,
  LogIn,
  LogOut,
  Pencil,
  Trash2,
  TrendingUp,
  User as UserIcon,
} from 'lucide-react';
import type { Course, HighlightNote, UserProfile } from '../types/study';
import { generateScholarAccountId } from '../firebase';
import {
  calculateXpTrajectory,
  forecastCourseReview,
  getCurrentWeekActivity,
  getEffectiveStreakDays,
} from '../utils/analytics';
import { isImageAvatar } from '../utils/avatar';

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
  onOpenProfileEdit?: () => void;
}

type ProfileDropdown = 'analytics' | 'highlights' | 'storage' | null;

interface CurvePoint {
  x: number;
  y: number;
  xpProjected: number;
  xpBaseline: number;
  dayLabel: string;
}

/**
 * Converts discrete points into a smooth cubic-Bezier SVG path (Catmull-Rom spline)
 * so the XP trajectory curves organically without linear corners or point markers.
 */
function buildSmoothBezierPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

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
  onOpenProfileEdit,
}) => {
  const [openPanel, setOpenPanel] = useState<ProfileDropdown>('analytics');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const [focusedDayIdx, setFocusedDayIdx] = useState<number | null>(null);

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

  const effectiveStreakDays = useMemo(
    () => getEffectiveStreakDays(profile.streakDays, profile.lastStreakDate),
    [profile.streakDays, profile.lastStreakDate],
  );

  const trajectory = useMemo(
    () => calculateXpTrajectory(profile.xp, effectiveStreakDays, profile.studyMinutes),
    [profile.xp, effectiveStreakDays, profile.studyMinutes],
  );
  const forecasts = useMemo(
    () => forecastCourseReview(scopedCourses),
    [scopedCourses],
  );

  const chartW = 540;
  const chartH = 172;
  const padX = 16;
  const padTop = 18;
  const padBottom = 14;
  const innerH = chartH - padTop - padBottom;

  const { projectedPoints, baselinePoints } = useMemo(() => {
    const allXp = trajectory.flatMap((t) => [t.projectedXp, t.baselineXp]);
    const minXp = Math.min(...allXp);
    const maxXp = Math.max(...allXp, minXp + 50);
    const span = Math.max(1, maxXp - minXp);

    const proj: CurvePoint[] = trajectory.map((pt, i) => {
      const x = padX + (i / Math.max(1, trajectory.length - 1)) * (chartW - padX * 2);
      const y = chartH - padBottom - ((pt.projectedXp - minXp) / span) * innerH;
      return {
        x,
        y,
        xpProjected: pt.projectedXp,
        xpBaseline: pt.baselineXp,
        dayLabel: pt.dayLabel,
      };
    });

    const base = trajectory.map((pt, i) => {
      const x = padX + (i / Math.max(1, trajectory.length - 1)) * (chartW - padX * 2);
      const y = chartH - padBottom - ((pt.baselineXp - minXp) / span) * innerH;
      return { x, y };
    });

    return { projectedPoints: proj, baselinePoints: base };
  }, [trajectory, innerH]);

  const projectedCurvePath = useMemo(() => buildSmoothBezierPath(projectedPoints), [projectedPoints]);
  const baselineCurvePath = useMemo(() => buildSmoothBezierPath(baselinePoints), [baselinePoints]);

  const areaFillPath = useMemo(() => {
    if (projectedPoints.length < 2) return '';
    const first = projectedPoints[0];
    const last = projectedPoints[projectedPoints.length - 1];
    const bottomY = chartH - padBottom;
    return `${projectedCurvePath} L ${last.x.toFixed(1)} ${bottomY} L ${first.x.toFixed(1)} ${bottomY} Z`;
  }, [projectedPoints, projectedCurvePath]);

  const activePoint =
    focusedDayIdx !== null && projectedPoints[focusedDayIdx]
      ? projectedPoints[focusedDayIdx]
      : projectedPoints[projectedPoints.length - 1];

  const weekActivity = useMemo(
    () =>
      getCurrentWeekActivity(
        profile.weeklyStudyDays,
        effectiveStreakDays,
        profile.lastStreakDate,
      ),
    [profile.weeklyStudyDays, effectiveStreakDays, profile.lastStreakDate],
  );
  const weekLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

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
          <div className="w-12 h-12 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center overflow-hidden shrink-0">
            {isImageAvatar(profile.avatarUrl) ? (
              <img
                src={profile.avatarUrl}
                alt={profile.displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <UserIcon className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-neutral-950 dark:text-white truncate">
                {profile.displayName}
              </h1>
              {(() => {
                const scholarId = profile.accountId || generateScholarAccountId(profile.uid);
                return (
                  <button
                    type="button"
                    onClick={() => copyExcerpt('scholar_account_id', scholarId)}
                    title="Copy Scholar ID"
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-digits font-semibold bg-[#F4F4F6] dark:bg-[#222227] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-[#2C2C34] transition-colors"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>{scholarId}</span>
                    {copiedId === 'scholar_account_id' ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3 text-neutral-400" />
                    )}
                  </button>
                );
              })()}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {profile.targetExam ? `${profile.targetExam} Scholar` : 'Scholar'}
            </p>
            {profile.bio && (
              <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-1 italic">
                "{profile.bio}"
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenProfileEdit && (
            <button
              type="button"
              onClick={onOpenProfileEdit}
              className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#16161A] px-3.5 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors shadow-xs"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Customize</span>
            </button>
          )}

          {profile.isGuest ? (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="inline-flex items-center gap-2 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-4 py-2 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shadow-xs"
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

      {/* Minimalist Geometric Numeric KPI Strip (Zero Mastery Denominator) */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {[
          { label: 'Total XP', value: profile.xp.toLocaleString() },
          { label: 'Streak', value: `${effectiveStreakDays}d` },
          { label: 'Study Time', value: `${profile.studyMinutes}m` },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-[20px] bg-white dark:bg-[#16161A] shadow-[0_2px_12px_rgba(0,0,0,0.04)] px-3 py-3.5 text-center"
          >
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              {stat.label}
            </p>
            <p className="mt-0.5 text-lg sm:text-2xl font-bold text-neutral-950 dark:text-white font-digits">
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      {/* Dropdown 1: Minimalist Monochrome Curvy XP Trajectory & Streak (No Dots) */}
      <section className="rounded-[24px] bg-white dark:bg-[#16161A] shadow-[0_2px_16px_rgba(0,0,0,0.04)] overflow-hidden">
        <button
          type="button"
          aria-expanded={openPanel === 'analytics'}
          onClick={() => togglePanel('analytics')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#F4F4F6] dark:bg-[#222227] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4 text-neutral-900 dark:text-white" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white truncate">
                XP Pace & Study Streak
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-digits truncate">
                7-day target {trajectory[trajectory.length - 1]?.projectedXp.toLocaleString() ?? 0} XP · {effectiveStreakDays}d streak · {forecasts.length} topics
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
                {/* Strictly Black & White Streak Bar + Subject Filter */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-black/[0.05] dark:border-white/[0.06]">
                  <div className="flex items-center gap-3 pt-2">
                    <div className="inline-flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-neutral-950 dark:text-white" />
                      <span className="text-sm font-bold font-digits text-neutral-950 dark:text-white">
                        {effectiveStreakDays}d
                      </span>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        streak
                      </span>
                    </div>

                    <div className="flex items-center gap-1" aria-label="7-day streak activity">
                      {weekLabels.map((day, idx) => {
                        const lit = Boolean(weekActivity[idx]);
                        return (
                          <span
                            key={`${day}-${idx}`}
                            title={`${day} ${lit ? '— studied' : ''}`}
                            className={`w-5 h-5 rounded-full text-[9px] font-bold font-digits inline-flex items-center justify-center transition-colors ${
                              lit
                                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                                : 'bg-[#F4F4F6] text-neutral-400 dark:bg-[#222227] dark:text-neutral-500'
                            }`}
                          >
                            {day}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 flex items-center gap-2">
                    <select
                      value={selectedSubject}
                      onChange={(e) => setSelectedSubject(e.target.value)}
                      aria-label="Filter study topics by subject"
                      className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 focus:outline-none"
                    >
                      {subjectOptions.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Live Monochrome Readout Strip */}
                {activePoint && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-neutral-500 dark:text-neutral-400">
                        {activePoint.dayLabel}
                      </span>
                      <span className="font-digits font-bold text-neutral-950 dark:text-white text-sm">
                        {activePoint.xpProjected.toLocaleString()} XP
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-0.5 bg-[#141416] dark:bg-white" />
                        Streak pace
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-0.5 border-b border-dashed border-neutral-400" />
                        Casual pace
                      </span>
                    </div>
                  </div>
                )}

                {/* Minimalist Black & White Curvy Graph — Zero Point Dots */}
                <div className="w-full overflow-hidden text-[#141416] dark:text-white">
                  <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-44 select-none">
                    <defs>
                      <linearGradient id="xpMonoFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
                        <stop offset="100%" stopColor="currentColor" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {[0.25, 0.5, 0.75, 1].map((ratio) => {
                      const y = chartH - padBottom - ratio * innerH;
                      return (
                        <line
                          key={ratio}
                          x1={padX}
                          y1={y}
                          x2={chartW - padX}
                          y2={y}
                          stroke="currentColor"
                          strokeOpacity="0.08"
                          strokeDasharray="4 4"
                        />
                      );
                    })}

                    {/* Smooth Baseline Casual Pace Curve */}
                    <path
                      d={baselineCurvePath}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.32"
                      strokeWidth="1.75"
                      strokeDasharray="5 5"
                      strokeLinecap="round"
                    />

                    {/* Subtle Monochrome Gradient Area */}
                    {areaFillPath && <path d={areaFillPath} fill="url(#xpMonoFill)" />}

                    {/* Smooth Projected XP Curve (No Circles / Point Markers) */}
                    <path
                      d={projectedCurvePath}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />

                    {/* Invisible column hit zones for smooth inspection without dots */}
                    {projectedPoints.map((pt, i) => (
                      <rect
                        key={pt.dayLabel}
                        x={pt.x - 28}
                        y={0}
                        width={56}
                        height={chartH}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setFocusedDayIdx(i)}
                        onClick={() => setFocusedDayIdx(i)}
                      />
                    ))}
                  </svg>

                  <div className="flex items-center justify-between px-3 text-[11px] text-neutral-500 dark:text-neutral-400 font-digits">
                    {trajectory.map((pt, idx) => (
                      <button
                        key={pt.dayLabel}
                        type="button"
                        onClick={() => setFocusedDayIdx(idx)}
                        className={`transition-colors ${
                          focusedDayIdx === idx
                            ? 'font-bold text-neutral-950 dark:text-white'
                            : 'hover:text-neutral-800 dark:hover:text-neutral-200'
                        }`}
                      >
                        {pt.dayLabel}
                      </button>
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
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-digits">
                          {item.sessionCount} study notes · +{item.projectedXpGain} XP potential
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold font-digits text-neutral-700 dark:text-neutral-300 shrink-0">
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
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-digits">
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
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-digits">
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
