import type {
  Course,
  LeaderboardEntry,
  PredictiveCourseForecast,
  TrajectoryPoint,
} from '../types/study';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes Ebbinghaus-inspired memory retention (0-100) based on days elapsed
 * since last review and practice session depth (no mastery denominator).
 */
export function computeRetentionDecay(daysSinceLastStudy: number, sessionCount: number): number {
  const safeDays = Math.max(0, daysSinceLastStudy);
  const stabilityDays = 1.5 + clamp(sessionCount, 0, 20) * 0.7;
  const retention = Math.round(100 * Math.exp(-safeDays / stabilityDays));
  return clamp(retention, 12, 100);
}

/**
 * Computes per-course spaced repetition priority and XP growth potential
 * without using artificial percentage mastery denominators.
 */
export function forecastCourseReview(
  courses: Course[],
  nowMs: number = Date.now(),
): PredictiveCourseForecast[] {
  return courses.map((course) => {
    const daysElapsed = Math.max(0, (nowMs - course.updatedAt) / (1000 * 60 * 60 * 24));
    const retentionScore = computeRetentionDecay(daysElapsed, course.messageCount);
    const projectedXpGain = 25 + Math.min(45, course.messageCount * 5);

    let reviewPriority: 'High' | 'Medium' | 'Low' = 'Low';
    if (retentionScore < 65 || course.messageCount < 2) {
      reviewPriority = 'High';
    } else if (retentionScore < 84 || course.messageCount < 6) {
      reviewPriority = 'Medium';
    }

    const recommendedMinutes =
      reviewPriority === 'High' ? 25 : reviewPriority === 'Medium' ? 15 : 10;

    return {
      courseId: course.id,
      title: course.title,
      subject: course.subject,
      sessionCount: course.messageCount,
      retentionScore,
      projectedXpGain,
      reviewPriority,
      recommendedMinutes,
    };
  });
}

/**
 * Generates a smooth 7-day XP trajectory given current XP, streak, and study cadence.
 */
export function calculateXpTrajectory(
  currentXp: number,
  streakDays: number,
  studyMinutes: number,
): TrajectoryPoint[] {
  const safeXp = Math.max(0, Math.round(currentXp));
  const dailyPace = Math.round(35 + clamp(streakDays, 0, 30) * 8 + clamp(studyMinutes, 0, 600) * 0.2);
  const baselinePace = Math.round(dailyPace * 0.35);
  const labels = ['Today', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'];

  return labels.map((dayLabel, idx) => {
    // Organic accelerating curve factor with streak momentum
    const curveFactor = idx + Math.pow(idx / 6, 1.45) * 1.4;
    const projectedXp = Math.round(safeXp + dailyPace * curveFactor);
    const baselineXp = Math.round(safeXp + baselinePace * idx * 0.6);
    return {
      dayLabel,
      projectedXp,
      baselineXp,
    };
  });
}

/**
 * Deterministic XP reward per study interaction.
 */
export function computeXpGain(promptLength: number, hasDiagram: boolean): number {
  const base = 20;
  const depthBonus = clamp(Math.floor(promptLength / 25) * 5, 0, 25);
  const visualBonus = hasDiagram ? 15 : 0;
  return base + depthBonus + visualBonus;
}

/**
 * Deterministic leaderboard ranking sorted by XP desc, then streakDays desc.
 */
export function rankLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.xp !== a.xp) return b.xp - a.xp;
    if (b.streakDays !== a.streakDays) return b.streakDays - a.streakDays;
    return a.displayName.localeCompare(b.displayName);
  });
}

/**
 * Strips Markdown and LaTeX notation for clean Text-to-Speech narration.
 */
export function cleanTextForSpeech(markdown: string): string {
  return markdown
    .replace(/\$\$[\s\S]*?\$\$/g, ' formula ')
    .replace(/\$[^$]+\$/g, ' expression ')
    .replace(/```[\s\S]*?```/g, ' code block ')
    .replace(/[#>*_`~\[\]]/g, '')
    .replace(/\(https?:\/\/[^)]+\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats a timestamp as a local calendar key 'YYYY-MM-DD'.
 */
export function getLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function parseUtcDayIndex(dateKey?: string): number | null {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Updates daily streak count reliably based on calendar day difference.
 * - First study action: sets streak to max(1, prevStreak).
 * - Same day: keeps current streak (>= 1).
 * - Next consecutive day: increments streak by 1.
 * - Missed 1+ full days: resets streak to 1 for today's study session.
 */
export function computeUpdatedStreak(
  prevStreak: number,
  lastStreakDate?: string,
  nowMs: number = Date.now(),
): { streakDays: number; lastStreakDate: string; incremented: boolean } {
  const todayKey = getLocalDateKey(nowMs);
  const todayIdx = parseUtcDayIndex(todayKey)!;
  const lastIdx = parseUtcDayIndex(lastStreakDate);
  const safePrev = Math.max(0, Math.round(prevStreak || 0));

  if (lastIdx === null) {
    return {
      streakDays: Math.max(1, safePrev),
      lastStreakDate: todayKey,
      incremented: true,
    };
  }

  const diff = todayIdx - lastIdx;
  if (diff === 0) {
    return {
      streakDays: Math.max(1, safePrev),
      lastStreakDate: todayKey,
      incremented: false,
    };
  }
  if (diff === 1) {
    return {
      streakDays: Math.max(1, safePrev) + 1,
      lastStreakDate: todayKey,
      incremented: true,
    };
  }
  if (diff < 0) {
    return {
      streakDays: Math.max(1, safePrev),
      lastStreakDate: lastStreakDate!,
      incremented: false,
    };
  }
  return {
    streakDays: 1,
    lastStreakDate: todayKey,
    incremented: true,
  };
}

/**
 * Returns the active display streak (returns 0 if a full day has been missed without studying).
 */
export function getEffectiveStreakDays(
  streakDays: number,
  lastStreakDate?: string,
  nowMs: number = Date.now(),
): number {
  const safeStreak = Math.max(0, Math.round(streakDays || 0));
  if (!lastStreakDate) return safeStreak;
  const todayIdx = parseUtcDayIndex(getLocalDateKey(nowMs))!;
  const lastIdx = parseUtcDayIndex(lastStreakDate);
  if (lastIdx === null) return safeStreak;
  const diff = todayIdx - lastIdx;
  if (diff > 1) return 0;
  return safeStreak;
}

/**
 * Keeps a deduplicated window of the 7 most recent study dates ('YYYY-MM-DD').
 */
export function mergeWeeklyStudyDays(
  prevDays: string[] | undefined,
  nowMs: number = Date.now(),
): string[] {
  const todayKey = getLocalDateKey(nowMs);
  const todayIdx = parseUtcDayIndex(todayKey)!;
  const valid = (Array.isArray(prevDays) ? prevDays : []).filter((d) => {
    const idx = parseUtcDayIndex(d);
    return idx !== null && todayIdx - idx >= 0 && todayIdx - idx < 14;
  });
  const set = new Set([...valid, todayKey]);
  return Array.from(set).sort().slice(-7);
}

/**
 * Maps weekly study activity onto Monday..Sunday slots for the current week.
 */
export function getCurrentWeekActivity(
  weeklyStudyDays: string[] | undefined,
  streakDays: number,
  lastStreakDate?: string,
  nowMs: number = Date.now(),
): boolean[] {
  const d = new Date(nowMs);
  const dayOfWeek = (d.getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dayOfWeek);
  const weekKeys = Array.from({ length: 7 }, (_, i) =>
    getLocalDateKey(
      new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i).getTime(),
    ),
  );

  if (Array.isArray(weeklyStudyDays) && weeklyStudyDays.length > 0) {
    const studiedSet = new Set(weeklyStudyDays);
    if (lastStreakDate) studiedSet.add(lastStreakDate);
    return weekKeys.map((k) => studiedSet.has(k));
  }

  const effective = getEffectiveStreakDays(streakDays, lastStreakDate, nowMs);
  if (effective <= 0) return weekKeys.map(() => false);

  const anchorKey = lastStreakDate || getLocalDateKey(nowMs);
  const anchorIdx = parseUtcDayIndex(anchorKey);
  if (anchorIdx === null) return weekKeys.map((_, i) => i < Math.min(7, effective));

  return weekKeys.map((wk) => {
    const wkIdx = parseUtcDayIndex(wk)!;
    const delta = anchorIdx - wkIdx;
    return delta >= 0 && delta < Math.min(7, effective);
  });
}

export interface DailyXpPoint {
  dateKey: string;
  dayLabel: string;
  earnedXp: number;
  isToday: boolean;
}

/**
 * Adds earned XP into the current local calendar day bucket and retains
 * the 30 most recent days so daily XP curves accurately rise and fall.
 */
export function mergeDailyXpHistory(
  prevHistory: Record<string, number> | undefined,
  xpDelta: number,
  nowMs: number = Date.now(),
): Record<string, number> {
  const next: Record<string, number> = {};
  if (prevHistory && typeof prevHistory === 'object') {
    for (const [k, v] of Object.entries(prevHistory)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        next[k] = Math.round(v);
      }
    }
  }
  const todayKey = getLocalDateKey(nowMs);
  const safeDelta = Math.max(0, Math.round(xpDelta || 0));
  next[todayKey] = (next[todayKey] ?? 0) + safeDelta;

  const sortedKeys = Object.keys(next).sort();
  if (sortedKeys.length > 30) {
    for (const oldKey of sortedKeys.slice(0, sortedKeys.length - 30)) {
      delete next[oldKey];
    }
  }
  return next;
}

/**
 * Produces a 7-day (or N-day) series of actual daily earned XP up to today,
 * allowing the graph to slope upward or downward day by day.
 */
export function computeDailyXpSeries(
  history: Record<string, number> | undefined,
  nowMs: number = Date.now(),
  days: number = 7,
): DailyXpPoint[] {
  const safeDays = Math.max(2, Math.min(30, Math.round(days)));
  const anchor = new Date(nowMs);
  const shortDayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const points: DailyXpPoint[] = [];

  for (let offset = safeDays - 1; offset >= 0; offset--) {
    const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offset);
    const dateKey = getLocalDateKey(d.getTime());
    const isToday = offset === 0;
    const earnedRaw = history && typeof history[dateKey] === 'number' ? history[dateKey] : 0;
    points.push({
      dateKey,
      dayLabel: isToday ? 'Today' : shortDayNames[d.getDay()],
      earnedXp: Math.max(0, Math.round(Number.isFinite(earnedRaw) ? earnedRaw : 0)),
      isToday,
    });
  }

  return points;
}
