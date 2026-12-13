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
  assert.ok(paths.includes('/account_directory/{accountId}'));
  assert.ok(paths.includes('/friend_requests/{requestId}'));
  assert.ok(paths.includes('/conversations/{conversationId}'));
  assert.ok(paths.includes('/conversations/{conversationId}/messages/{messageId}'));
  assert.ok(paths.includes('/announcements/{announcementId}'));
  assert.ok(paths.includes('/users/{userId}/inbox/{notificationId}'));

  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/courses\/\{courseId\}/);
  assert.match(rules, /match \/messages\/\{messageId\}/);
  assert.match(rules, /match \/highlights\/\{highlightId\}/);
  assert.match(rules, /match \/leaderboard\/\{userId\}/);
  assert.match(rules, /match \/account_directory\/\{accountId\}/);
  assert.match(rules, /match \/friend_requests\/\{requestId\}/);
  assert.match(rules, /match \/conversations\/\{conversationId\}/);
  assert.match(rules, /match \/announcements\/\{announcementId\}/);
  assert.match(rules, /match \/inbox\/\{notificationId\}/);
});

test('all update blocks enforce validation helpers and affectedKeys allowlists', () => {
  assert.match(rules, /isValidUserProfile\(incoming\(\), userId\)/);
  assert.match(rules, /isValidCourse\(incoming\(\), userId, courseId\)/);
  assert.match(rules, /isValidHighlight\(incoming\(\), userId, highlightId\)/);
  assert.match(rules, /isValidLeaderboardEntry\(incoming\(\), userId\)/);
  assert.match(rules, /isValidAccountDirectoryEntry\(incoming\(\), accountId\)/);
  assert.match(rules, /isValidFriendRequest\(incoming\(\), requestId\)/);
  assert.match(rules, /isValidConversation\(incoming\(\), conversationId\)/);
  assert.match(rules, /isValidAnnouncement\(incoming\(\), announcementId\)/);
  assert.match(rules, /isValidUserInboxNotification\(incoming\(\), userId, notificationId\)/);
  assert.ok(!rules.includes('allow list: if isSignedIn();'));
});

test('Dirty Dozen constraints: PII isolation, email verification, and size limits', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /isValidId\(id\)/);
  assert.ok(!blueprint.entities.LeaderboardEntry.properties.email);
  assert.match(rules, /diagram\.steps\.size\(\) <= 60/);
});

test('UserProfile supports customization, accountId, streak dates, uploaded avatars, and optional mastery', () => {
  assert.match(rules, /betaUnlocked/);
  assert.match(rules, /betaCodeHash/);
  assert.match(rules, /accountId/);
  assert.match(rules, /targetExam/);
  assert.match(rules, /gradeLevel/);
  assert.match(rules, /dailyXpHistory/);
  assert.match(rules, /poll/);
  assert.match(rules, /deletedFor/);
  assert.match(rules, /isAuthenticatedUser/);
  assert.match(rules, /lastStreakDate/);
  assert.match(rules, /weeklyStudyDays/);
  assert.match(rules, /avatarUrl\.size\(\) <= 150000/);
  assert.ok(blueprint.entities.UserProfile.properties.accountId);
  assert.ok(blueprint.entities.UserProfile.properties.bio);
  assert.ok(blueprint.entities.UserProfile.properties.gradeLevel);
  assert.ok(blueprint.entities.UserProfile.properties.dailyXpHistory);
  assert.ok(blueprint.entities.UserProfile.properties.targetExam);
  assert.ok(blueprint.entities.UserProfile.properties.interests);
  assert.ok(blueprint.entities.UserProfile.properties.lastStreakDate);
  assert.ok(blueprint.entities.UserProfile.properties.weeklyStudyDays);
  assert.ok(blueprint.entities.AccountDirectoryEntry.properties.interests);
  assert.ok(blueprint.entities.AccountDirectoryEntry.properties.gradeLevel);
  assert.ok(blueprint.entities.ConversationMessage.properties.poll);
  assert.ok(blueprint.entities.ConversationMessage.properties.deletedFor);
  assert.ok(blueprint.entities.UserProfile.properties.betaUnlocked);
  assert.ok(blueprint.entities.UserProfile.properties.betaCodeHash);
  assert.ok(!blueprint.entities.Course.required.includes('mastery'));
  assert.ok(!blueprint.entities.UserProfile.required.includes('masteryAvg'));
});

test('Storage management rule allows deletion of 7-day expired cloud messages by conversation members', () => {
  assert.match(rules, /expiresAt <= request\.time/);
});

test('Verified Epique admin rules allow monitoring users, activities, and messaging chat inboxes', () => {
  assert.match(rules, /function isAdmin\(\)/);
  assert.match(rules, /allow list: if isAdmin\(\) && resource\.data\.uid is string/);
  assert.match(rules, /isAdmin\(\) \|\| isConversationMember\(conversationId\)/);
  assert.match(rules, /isAdmin\(\) && resource\.data\.ownerId == userId/);
});

test('Friend requests allow receiver to accept or decline without senderUid mismatch rejection', () => {
  const match = rules.match(/function isValidFriendRequest\([^)]*\)\s*\{([\s\S]*?)\}/);
  assert.ok(match, 'isValidFriendRequest function should exist');
  assert.ok(!match[1].includes('data.senderUid == request.auth.uid'), 'isValidFriendRequest should not require senderUid to equal auth.uid');
  assert.match(rules, /allow create: if isValidId\(requestId\)[\s\S]*?incoming\(\)\.senderUid == request\.auth\.uid/);
  assert.match(rules, /allow update: if isValidId\(requestId\)[\s\S]*?isOwner\(existing\(\)\.receiverUid\) \|\| isOwner\(existing\(\)\.senderUid\)/);
});



