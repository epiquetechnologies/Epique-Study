import assert from 'node:assert/strict';
import test from 'node:test';
import { formatStudyCode, tokenizeCodeLine } from './codeSyntax';
import { evaluateSafeCondition, evaluateSafeExpression } from './safeExpr';

test('evaluateSafeExpression computes algebra, powers, and math functions safely', () => {
  const state = { v: 12, r: 4, angle: 30 };
  assert.equal(evaluateSafeExpression('v / r', state), 3);
  assert.equal(evaluateSafeExpression('v ^ 2 / (2 * r)', state), 18);
  assert.equal(evaluateSafeExpression('round(sqrt(16) + max(2, 5), 2)', state), 9);
  assert.equal(evaluateSafeExpression('state.v * 2 + 1', state), 25);
  assert.equal(evaluateSafeExpression('10 / 0', state), 0);
});

test('evaluateSafeCondition handles relational and logical comparisons', () => {
  const state = { voltage: 24, resistance: 2, active: true };
  assert.equal(evaluateSafeCondition('voltage / resistance > 10', state), true);
  assert.equal(evaluateSafeCondition('voltage / resistance < 10', state), false);
  assert.equal(evaluateSafeCondition('active && voltage >= 24', state), true);
  assert.equal(evaluateSafeCondition('!active', state), false);
});

test('tokenizeCodeLine classifies keywords, strings, numbers, and comments', () => {
  const tokens = tokenizeCodeLine('def solve(x): # math check', 'python');
  assert.equal(tokens.some((t) => t.type === 'keyword' && t.value === 'def'), true);
  assert.equal(tokens.some((t) => t.type === 'function' && t.value === 'solve'), true);
  assert.equal(tokens.some((t) => t.type === 'comment' && t.value.includes('# math')), true);

  const jsTokens = tokenizeCodeLine('const total = "hi" + 42;', 'javascript');
  assert.equal(jsTokens.some((t) => t.type === 'keyword' && t.value === 'const'), true);
  assert.equal(jsTokens.some((t) => t.type === 'string' && t.value === '"hi"'), true);
  assert.equal(jsTokens.some((t) => t.type === 'number' && t.value === '42'), true);
});

test('formatStudyCode indents Python, JavaScript, and SQL cleanly', () => {
  const py = formatStudyCode('python', 'def area(r):\nreturn 3.14 * r * r');
  assert.equal(py, 'def area(r):\n    return 3.14 * r * r');

  const js = formatStudyCode('javascript', 'function ok(x) {\nreturn x + 1;\n}');
  assert.equal(js, 'function ok(x) {\n  return x + 1;\n}');

  const sql = formatStudyCode('sql', 'select name, grade from students where grade >= 75');
  assert.equal(sql, 'SELECT name, grade\nFROM students\nWHERE grade >= 75');
});
