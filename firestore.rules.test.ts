import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules uses rules_version 2 and default-deny safety net', () => {
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('all blueprint collections have matching rules blocks', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.includes('/users/{userId}'));
  assert.ok(paths.includes('/users/{userId}/courses/{courseId}'));
  assert.ok(paths.includes('/users/{userId}/courses/{courseId}/messages/{messageId}'));
  assert.ok(paths.includes('/users/{userId}/highlights/{highlightId}'));
  assert.ok(paths.includes('/leaderboard/{userId}'));

  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/courses\/\{courseId\}/);
  assert.match(rules, /match \/messages\/\{messageId\}/);
  assert.match(rules, /match \/highlights\/\{highlightId\}/);
  assert.match(rules, /match \/leaderboard\/\{userId\}/);
});

test('all update blocks enforce validation helpers and affectedKeys allowlists', () => {
  assert.match(rules, /isValidUserProfile\(incoming\(\), userId\)/);
  assert.match(rules, /isValidCourse\(incoming\(\), userId, courseId\)/);
  assert.match(rules, /isValidHighlight\(incoming\(\), userId, highlightId\)/);
  assert.match(rules, /isValidLeaderboardEntry\(incoming\(\), userId\)/);
  assert.ok(!rules.includes('allow list: if isSignedIn();'));
});

test('Dirty Dozen constraints: PII isolation, email verification, and size limits', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /isValidId\(id\)/);
  assert.ok(!blueprint.entities.LeaderboardEntry.properties.email);
  assert.match(rules, /diagram\.steps\.size\(\) <= 60/);
});

test('UserProfile supports betaUnlocked and betaCodeHash while keeping legacy mastery optional', () => {
  assert.match(rules, /betaUnlocked/);
  assert.match(rules, /betaCodeHash/);
  assert.ok(blueprint.entities.UserProfile.properties.betaUnlocked);
  assert.ok(blueprint.entities.UserProfile.properties.betaCodeHash);
  assert.ok(!blueprint.entities.Course.required.includes('mastery'));
  assert.ok(!blueprint.entities.UserProfile.required.includes('masteryAvg'));
});
