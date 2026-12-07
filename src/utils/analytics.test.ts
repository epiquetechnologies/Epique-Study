import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMasteryTrajectory,
  cleanTextForSpeech,
  computeRetentionDecay,
  computeXpGain,
  forecastCourseMastery,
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
    mastery: 78,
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
    mastery: 44,
    messageCount: 2,
    offlineCached: true,
    createdAt: 1000,
    updatedAt: Date.now() - 1000 * 60 * 60 * 24 * 1,
  },
];

test('computeRetentionDecay stays bounded and decays with elapsed days', () => {
  const fresh = computeRetentionDecay(0, 80);
  const weekOld = computeRetentionDecay(7, 80);
  assert.equal(fresh, 100);
  assert.ok(weekOld < fresh);
  assert.ok(weekOld >= 12);
});

test('forecastCourseMastery assigns High priority to low mastery courses', () => {
  const forecasts = forecastCourseMastery(sampleCourses, Date.now());
  assert.equal(forecasts.length, 2);
  const geo = forecasts.find((f) => f.courseId === 'c2');
  assert.ok(geo);
  assert.equal(geo.reviewPriority, 'High');
  assert.equal(geo.recommendedMinutes, 25);
});

test('calculateMasteryTrajectory returns 7 days with upward projection', () => {
  const points = calculateMasteryTrajectory(sampleCourses, 180);
  assert.equal(points.length, 7);
  assert.ok(points[6].projectedScore > points[0].projectedScore);
  assert.ok(points[6].baselineScore < points[0].baselineScore);
});

test('computeXpGain rewards depth and diagrams', () => {
  assert.equal(computeXpGain(10, false), 20);
  assert.equal(computeXpGain(60, true), 45);
});

test('rankLeaderboard sorts by XP desc then masteryAvg desc', () => {
  const entries: LeaderboardEntry[] = [
    { uid: 'a', displayName: 'Ada', topSubject: 'Physics', xp: 500, streakDays: 3, masteryAvg: 70, coursesCompleted: 2, updatedAt: 1 },
    { uid: 'b', displayName: 'Euler', topSubject: 'Calculus', xp: 500, streakDays: 5, masteryAvg: 88, coursesCompleted: 4, updatedAt: 1 },
    { uid: 'c', displayName: 'Noether', topSubject: 'Physics', xp: 900, streakDays: 9, masteryAvg: 91, coursesCompleted: 5, updatedAt: 1 },
  ];
  const ranked = rankLeaderboard(entries);
  assert.deepEqual(ranked.map((e) => e.uid), ['c', 'b', 'a']);
});

test('cleanTextForSpeech strips markdown and LaTeX symbols cleanly', () => {
  const cleaned = cleanTextForSpeech('## Kinematics\nUse $v = v_0 + at$ to find **velocity**.');
  assert.equal(cleaned, 'Kinematics Use expression to find velocity.');
});

test('calculateMasteryTrajectory starts at 0 baseline for zero-mastery new users', () => {
  const zeroCourses = sampleCourses.map((c) => ({ ...c, mastery: 0, messageCount: 0 }));
  const points = calculateMasteryTrajectory(zeroCourses, 0);
  assert.equal(points.length, 7);
  assert.equal(points[0].baselineScore, 0);
  assert.equal(points[6].baselineScore, 0);
  assert.ok(points[6].projectedScore >= 0);
});
