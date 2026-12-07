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
 * since last review and current mastery strength.
 */
export function computeRetentionDecay(daysSinceLastStudy: number, mastery: number): number {
  const safeDays = Math.max(0, daysSinceLastStudy);
  const safeMastery = clamp(mastery, 5, 100);
  // Stability scales with mastery: higher mastery slows forgetting
  const stabilityDays = 1.5 + (safeMastery / 100) * 14;
  const retention = Math.round(100 * Math.exp(-safeDays / stabilityDays));
  return clamp(retention, 12, 100);
}

/**
 * Computes per-course predictive exam readiness and spaced repetition urgency.
 */
export function forecastCourseMastery(
  courses: Course[],
  nowMs: number = Date.now(),
): PredictiveCourseForecast[] {
  return courses.map((course) => {
    const daysElapsed = Math.max(0, (nowMs - course.updatedAt) / (1000 * 60 * 60 * 24));
    const retentionScore = computeRetentionDecay(daysElapsed, course.mastery);
    const momentum = Math.min(14, Math.round(course.messageCount * 1.4));
    const predicted7DayMastery = clamp(
      Math.round(course.mastery * 0.75 + retentionScore * 0.25 + momentum),
      0,
      100,
    );

    let reviewPriority: 'High' | 'Medium' | 'Low' = 'Low';
    if (retentionScore < 65 || course.mastery < 55) {
      reviewPriority = 'High';
    } else if (retentionScore < 84 || course.mastery < 80) {
      reviewPriority = 'Medium';
    }

    const recommendedMinutes =
      reviewPriority === 'High' ? 25 : reviewPriority === 'Medium' ? 15 : 10;

    return {
      courseId: course.id,
      title: course.title,
      subject: course.subject,
      currentMastery: Math.round(course.mastery),
      retentionScore,
      predicted7DayMastery,
      reviewPriority,
      recommendedMinutes,
    };
  });
}

/**
 * Generates a 7-day projected readiness curve given current courses & study pace.
 */
export function calculateMasteryTrajectory(
  courses: Course[],
  studyMinutes: number,
): TrajectoryPoint[] {
  const avgMastery =
    courses.length > 0
      ? courses.reduce((acc, c) => acc + c.mastery, 0) / courses.length
      : 48;
  const dailyBoost = clamp(1.4 + studyMinutes / 180, 1.5, 4.5);
  const labels = ['Today', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'];

  return labels.map((dayLabel, idx) => {
    const projectedScore = clamp(Math.round(avgMastery + idx * dailyBoost), 0, 99);
    const baselineScore = clamp(Math.round(avgMastery - idx * 1.1), 0, 99);
    return {
      dayLabel,
      projectedScore,
      baselineScore,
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
 * Deterministic leaderboard ranking sorted by XP desc, then masteryAvg desc.
 */
export function rankLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.xp !== a.xp) return b.xp - a.xp;
    if (b.masteryAvg !== a.masteryAvg) return b.masteryAvg - a.masteryAvg;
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
