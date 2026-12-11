import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEducationalImageSearchUrls,
  buildTutorSystemInstruction,
  extractJsonText,
  finalizeTutorPayload,
  generateEmergencyAutoRescue,
  resolveTutorToneAndBoard,
} from './tutorCore';

describe('tutorCore pure functions', () => {
  it('resolves tone and board frequency ratios within bounds', () => {
    const res = resolveTutorToneAndBoard({
      toneRatio: 120,
      boardUsageRatio: -10,
      autoDrawDiagrams: true,
    });
    assert.equal(res.resolvedTone, 100);
    assert.equal(res.toneBucket, 'formal');
    assert.equal(res.resolvedBoardRatio, 0);
    assert.equal(res.boardBucket, 'off');
  });

  it('builds system instructions honoring board OFF and friendly mode', () => {
    const instr = buildTutorSystemInstruction(15, 0);
    assert.match(instr, /VERY SIMPLE & FRIENDLY ENGLISH/);
    assert.match(instr, /Whiteboard Usage Frequency \(0% — OFF\)/);
  });

  it('repairs truncated JSON and extracts replyMarkdown cleanly', () => {
    const raw =
      '```json\n{"sessionTitle":"Quadratic Roots","detectedSubject":"Mathematics","replyMarkdown":"Step 1: factorize."';
    const parsed = extractJsonText(raw, 'Mathematics', 'Fallback');
    assert.equal(parsed.sessionTitle, 'Quadratic Roots');
    assert.equal(parsed.replyMarkdown, 'Step 1: factorize.');
  });

  it('disables diagram when boardUsageRatio=0 and prompt has no explicit draw request', () => {
    const finalized = finalizeTutorPayload(
      {
        sessionTitle: 'Demand Elasticity',
        detectedSubject: 'Economics',
        replyMarkdown: 'Price elasticity measures responsiveness.',
        shouldDrawDiagram: true,
        diagram: {
          title: 'Dummy',
          subject: 'Economics',
          steps: [{ kind: 'line', x1: 50, y1: 50, x2: 100, y2: 100 }],
        },
        widgets: [
          {
            kind: 'multiple_choice',
            question: 'What is PED?',
            options: ['A', 'B'],
            correctIndex: 0,
            accent: 'rose',
          },
        ],
      },
      {
        prompt: 'Explain price elasticity of demand',
        resolvedSubject: 'Economics',
        resolvedBoardRatio: 0,
      },
    );

    assert.equal(finalized.payload.shouldDrawDiagram, false);
    assert.equal(finalized.payload.diagram, undefined);
    assert.equal(finalized.matchedSubject, 'Economics');
    assert.equal(Array.isArray(finalized.payload.widgets), true);
  });

  it('builds emergency auto-rescue syllabus response when servers spike', () => {
    const rescue = generateEmergencyAutoRescue('Explain photosynthesis', 'Biology');
    assert.equal(rescue.detectedSubject, 'Biology');
    assert.equal(rescue.isAutoRescued, true);
    assert.match(String(rescue.replyMarkdown), /High-Demand Auto-Rescue Active/);
  });

  it('builds Wikimedia URLs safely from queries', () => {
    const urls = buildEducationalImageSearchUrls('Plant chloroplast micrograph');
    assert.ok(urls.primaryWikiUrl.startsWith('https://en.wikipedia.org/w/api.php'));
    assert.ok(urls.commonsUrl.startsWith('https://commons.wikimedia.org/w/api.php'));
  });
});
