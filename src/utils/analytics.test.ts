import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateXpTrajectory,
  cleanTextForSpeech,
  computeDailyXpSeries,
  computeRetentionDecay,
  computeUpdatedStreak,
  computeXpGain,
  forecastCourseReview,
  getCurrentWeekActivity,
  getEffectiveStreakDays,
  getLocalDateKey,
  mergeDailyXpHistory,
  mergeWeeklyStudyDays,
  rankLeaderboard,
} from './analytics';
import type { Course, LeaderboardEntry } from '../types/study';

const sampleCourses: Course[] = [
  {
    id: 'c1',
    ownerId: 'u1',
    title: 'Physics Mechanics',
    subject: 'Physics',
    summary: 'Projectile motion and vectors',
    coverImage: '/src/assets/images/course_physics_mechanics_1796658632072.jpg',
    messageCount: 6,
    offlineCached: true,
    createdAt: 1000,
    updatedAt: Date.now() - 1000 * 60 * 60 * 24 * 5,
  },
  {
    id: 'c2',
    ownerId: 'u1',
    title: 'Plate Tectonics',
    subject: 'Geography',
    summary: 'Subduction zones',
    coverImage: '/src/assets/images/course_geography_earth_1796658631936.jpg',
    messageCount: 1,
    offlineCached: true,
    createdAt: 1000,
    updatedAt: Date.now() - 1000 * 60 * 60 * 24 * 1,
  },
];

test('computeRetentionDecay stays bounded and decays with elapsed days', () => {
  const fresh = computeRetentionDecay(0, 8);
  const weekOld = computeRetentionDecay(7, 8);
  assert.equal(fresh, 100);
  assert.ok(weekOld < fresh);
  assert.ok(weekOld >= 12);
});

test('forecastCourseReview assigns High priority to low-session or stale courses', () => {
  const forecasts = forecastCourseReview(sampleCourses, Date.now());
  assert.equal(forecasts.length, 2);
  const geo = forecasts.find((f) => f.courseId === 'c2');
  assert.ok(geo);
  assert.equal(geo.reviewPriority, 'High');
  assert.equal(geo.recommendedMinutes, 25);
});

test('calculateXpTrajectory returns 7 days with upward XP curve above baseline', () => {
  const points = calculateXpTrajectory(120, 4, 90);
  assert.equal(points.length, 7);
  assert.equal(points[0].projectedXp, 120);
  assert.ok(points[6].projectedXp > points[0].projectedXp);
  assert.ok(points[6].projectedXp > points[6].baselineXp);
});

test('computeXpGain rewards depth and diagrams', () => {
  assert.equal(computeXpGain(10, false), 20);
  assert.equal(computeXpGain(60, true), 45);
});

test('rankLeaderboard sorts by XP desc then streakDays desc', () => {
  const entries: LeaderboardEntry[] = [
    { uid: 'a', displayName: 'Ada', topSubject: 'Physics', xp: 500, streakDays: 3, coursesCompleted: 2, updatedAt: 1 },
    { uid: 'b', displayName: 'Euler', topSubject: 'Calculus', xp: 500, streakDays: 5, coursesCompleted: 4, updatedAt: 1 },
    { uid: 'c', displayName: 'Noether', topSubject: 'Physics', xp: 900, streakDays: 9, coursesCompleted: 5, updatedAt: 1 },
  ];
  const ranked = rankLeaderboard(entries);
  assert.deepEqual(ranked.map((e) => e.uid), ['c', 'b', 'a']);
});

test('cleanTextForSpeech strips markdown and LaTeX symbols cleanly', () => {
  const cleaned = cleanTextForSpeech('## Kinematics\nUse $v = v_0 + at$ to find **velocity**.');
  assert.equal(cleaned, 'Kinematics Use expression to find velocity.');
});

test('computeUpdatedStreak initializes, increments consecutively, and resets after missed day', () => {
  const day1 = new Date(2026, 5, 10, 14, 0, 0).getTime();
  const day2 = new Date(2026, 5, 11, 9, 0, 0).getTime();
  const day4 = new Date(2026, 5, 13, 10, 0, 0).getTime();

  const first = computeUpdatedStreak(0, undefined, day1);
  assert.equal(first.streakDays, 1);
  assert.equal(first.lastStreakDate, getLocalDateKey(day1));
  assert.equal(first.incremented, true);

  const sameDay = computeUpdatedStreak(first.streakDays, first.lastStreakDate, day1 + 3600000);
  assert.equal(sameDay.streakDays, 1);
  assert.equal(sameDay.incremented, false);

  const nextDay = computeUpdatedStreak(sameDay.streakDays, sameDay.lastStreakDate, day2);
  assert.equal(nextDay.streakDays, 2);
  assert.equal(nextDay.lastStreakDate, getLocalDateKey(day2));
  assert.equal(nextDay.incremented, true);

  // Still valid on day2, lapses on day4 (missed day3)
  assert.equal(getEffectiveStreakDays(nextDay.streakDays, nextDay.lastStreakDate, day2), 2);
  assert.equal(getEffectiveStreakDays(nextDay.streakDays, nextDay.lastStreakDate, day4), 0);

  const restarted = computeUpdatedStreak(nextDay.streakDays, nextDay.lastStreakDate, day4);
  assert.equal(restarted.streakDays, 1);
  assert.equal(restarted.lastStreakDate, getLocalDateKey(day4));
});

test('mergeWeeklyStudyDays and getCurrentWeekActivity light studied days accurately', () => {
  const wed = new Date(2026, 5, 10, 12, 0, 0).getTime(); // Wed June 10, 2026
  const thu = new Date(2026, 5, 11, 12, 0, 0).getTime(); // Thu June 11, 2026
  let days = mergeWeeklyStudyDays([], wed);
  days = mergeWeeklyStudyDays(days, thu);
  assert.equal(days.length, 2);
  const week = getCurrentWeekActivity(days, 2, getLocalDateKey(thu), thu);
  assert.deepEqual(week, [false, false, true, true, false, false, false]);
});

test('mergeDailyXpHistory and computeDailyXpSeries slope up and down based on daily earned XP', () => {
  const yesterdayMs = new Date(2026, 6, 14, 15, 0, 0).getTime();
  const todayMs = new Date(2026, 6, 15, 15, 0, 0).getTime();

  let history = mergeDailyXpHistory(undefined, 250, yesterdayMs);
  history = mergeDailyXpHistory(history, 125, todayMs);

  const series = computeDailyXpSeries(history, todayMs, 7);
  assert.equal(series.length, 7);
  assert.equal(series[5].earnedXp, 250);
  assert.equal(series[6].dayLabel, 'Today');
  assert.equal(series[6].earnedXp, 125);
  assert.ok(series[6].earnedXp < series[5].earnedXp);
});
