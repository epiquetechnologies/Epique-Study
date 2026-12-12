import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEducationalImageSearchUrls,
  buildTutorSystemInstruction,
  detectTestRequest,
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

  it('detects customizable test requests defaulting to 10 questions', () => {
    assert.deepEqual(detectTestRequest('Explain photosynthesis in detail'), {
      isTestRequest: false,
      requestedCount: 10,
    });
    assert.deepEqual(detectTestRequest('Create a physics test on mechanics'), {
      isTestRequest: true,
      requestedCount: 10,
    });
    assert.deepEqual(detectTestRequest('Make me a 15-question chemistry quiz'), {
      isTestRequest: true,
      requestedCount: 15,
    });
    assert.deepEqual(detectTestRequest('Give me five questions on calculus'), {
      isTestRequest: true,
      requestedCount: 5,
    });
  });

  it('disables diagram when boardUsageRatio=0 and drops lazy unrequested boxy flowcharts', () => {
    const finalizedOff = finalizeTutorPayload(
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
        widgets: [],
      },
      {
        prompt: 'Explain price elasticity of demand',
        resolvedSubject: 'Economics',
        resolvedBoardRatio: 0,
      },
    );

    assert.equal(finalizedOff.payload.shouldDrawDiagram, false);
    assert.equal(finalizedOff.payload.diagram, undefined);
    assert.equal(finalizedOff.matchedSubject, 'Economics');

    const finalizedBoxy = finalizeTutorPayload(
      {
        sessionTitle: 'Essay Writing',
        detectedSubject: 'English',
        replyMarkdown: 'A clear argumentative essay needs thesis, evidence, and rebuttal.',
        shouldDrawDiagram: true,
        diagram: {
          title: 'Boxes',
          subject: 'English',
          steps: [
            { kind: 'rect', x1: 100, y1: 100, w: 120, h: 60, label: 'Intro' },
            { kind: 'arrow', x1: 220, y1: 130, x2: 300, y2: 130 },
            { kind: 'rect', x1: 300, y1: 100, w: 120, h: 60, label: 'Body' },
            { kind: 'arrow', x1: 420, y1: 130, x2: 500, y2: 130 },
            { kind: 'rect', x1: 500, y1: 100, w: 120, h: 60, label: 'End' },
          ],
        },
        widgets: [],
      },
      {
        prompt: 'Explain how to write an argumentative essay',
        resolvedSubject: 'English',
        resolvedBoardRatio: 35,
      },
    );
    assert.equal(finalizedBoxy.payload.shouldDrawDiagram, false);
    assert.equal(finalizedBoxy.payload.diagram, undefined);
  });

  it('builds emergency auto-rescue without forced widgets on explanations and with requested N-Q quiz_test on tests', () => {
    const rescueExplain = generateEmergencyAutoRescue('Explain photosynthesis', 'Biology');
    assert.equal(rescueExplain.detectedSubject, 'Biology');
    assert.equal(rescueExplain.isAutoRescued, true);
    assert.match(String(rescueExplain.replyMarkdown), /High-Demand Auto-Rescue Active/);
    assert.deepEqual(rescueExplain.widgets, []);

    const rescueTest10 = generateEmergencyAutoRescue('Create a physics test', 'Physics');
    const widgets10 = rescueTest10.widgets as Array<{ kind: string; questions: unknown[] }>;
    assert.equal(widgets10.length, 1);
    assert.equal(widgets10[0].kind, 'quiz_test');
    assert.equal(widgets10[0].questions.length, 10);

    const rescueTest5 = generateEmergencyAutoRescue('Create a 5-question quiz on quadratics', 'Mathematics');
    const widgets5 = rescueTest5.widgets as Array<{ kind: string; questions: unknown[] }>;
    assert.equal(widgets5.length, 1);
    assert.equal(widgets5[0].questions.length, 5);
  });

  it('builds Wikimedia URLs safely from queries', () => {
    const urls = buildEducationalImageSearchUrls('Plant chloroplast micrograph');
    assert.ok(urls.primaryWikiUrl.startsWith('https://en.wikipedia.org/w/api.php'));
    assert.ok(urls.commonsUrl.startsWith('https://commons.wikimedia.org/w/api.php'));
  });
});
