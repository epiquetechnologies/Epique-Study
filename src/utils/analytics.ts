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
