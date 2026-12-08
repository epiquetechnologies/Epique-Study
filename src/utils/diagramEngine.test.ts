import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIAGRAM_VIEWBOX_HEIGHT,
  DIAGRAM_VIEWBOX_WIDTH,
  isRichDiagram,
  normalizeDiagramSpec,
  pickFallbackPresetForPrompt,
  PRESET_DIAGRAMS,
  sanitizeSvgPathData,
} from './diagramEngine';
import { getSubjectArtwork } from '../data/subjectArtwork';
import { markdownToPlainPdfText } from './pdfExport';
import {
  normalizeLatexDelimiters,
  stripLatexToReadableText,
  tokenizeMarkdownPreservingMath,
} from './latexUtils';
import { runStudyCode } from './codeSandbox';

test('normalizeDiagramSpec clamps out-of-bounds coordinates and filters invalid steps', () => {
  const spec = normalizeDiagramSpec({
    title: 'Projectile',
    subject: 'Physics',
    steps: [
      { kind: 'arrow', x1: -50, y1: 999, x2: 2000, y2: 100, label: 'F_net' },
      { kind: 'invalid_shape', x1: 10, y1: 10 },
      { kind: 'ellipse', cx: 400, cy: 260, rx: 80, ry: 40, rotation: 15, label: 'Cell' },
    ],
  });
  assert.ok(spec);
  assert.equal(spec.steps.length, 2);
  assert.equal(spec.steps[0].x1, 12);
  assert.equal(spec.steps[0].y1, DIAGRAM_VIEWBOX_HEIGHT - 12);
  assert.equal(spec.steps[0].x2, DIAGRAM_VIEWBOX_WIDTH - 12);
  assert.equal(spec.steps[1].kind, 'ellipse');
});

test('normalizeDiagramSpec auto-rescales Cartesian math coordinates into 800x520 canvas', () => {
  const spec = normalizeDiagramSpec({
    title: 'Parabola y = x^2 - 4',
    subject: 'Mathematics',
    steps: [
      { kind: 'arrow', x1: -5, y1: 0, x2: 5, y2: 0, label: 'x' },
      { kind: 'arrow', x1: 0, y1: -5, x2: 0, y2: 6, label: 'y' },
      {
        kind: 'curve',
        points: [
          { x: -3, y: 5 },
          { x: -2, y: 0 },
          { x: 0, y: -4 },
          { x: 2, y: 0 },
          { x: 3, y: 5 },
        ],
        label: 'y = x^2 - 4',
      },
      { kind: 'circle', cx: 0, cy: -4, r: 0.2, label: 'Vertex (0, -4)' },
    ],
  });
  assert.ok(spec);
  const xAxis = spec.steps[0];
  assert.equal(xAxis.x1, 96);
  assert.equal(xAxis.x2, 704);
  const curve = spec.steps.find((s) => s.kind === 'curve');
  assert.ok(curve?.points && curve.points.length === 5);
  // Rescaled X should span wide across canvas, and higher mathematical Y (5) must map to smaller SVG Y than vertex (-4)
  assert.ok(curve.points[0].x > 180 && curve.points[0].x < 250);
  assert.ok(curve.points[4].x > 550 && curve.points[4].x < 620);
  assert.ok(curve.points[0].y < curve.points[2].y);
});

test('isRichDiagram rejects thin single-arrow specs and accepts full diagrams', () => {
  const thin = normalizeDiagramSpec({
    title: 'Broken',
    subject: 'Mathematics',
    steps: [{ kind: 'arrow', x1: 100, y1: 260, x2: 700, y2: 260, label: 'x' }],
  });
  assert.equal(isRichDiagram(thin), false);
  assert.equal(isRichDiagram(PRESET_DIAGRAMS.quadraticParabola), true);
  assert.equal(isRichDiagram(PRESET_DIAGRAMS.csBinarySearch), true);
});

test('sanitizeSvgPathData accepts safe vector paths and rejects unsafe payloads', () => {
  assert.equal(
    sanitizeSvgPathData('M 100 100 C 120 80 180 80 200 100 Z'),
    'M 100 100 C 120 80 180 80 200 100 Z',
  );
  assert.equal(sanitizeSvgPathData('M 0 0 <script>alert(1)</script>'), undefined);
  assert.equal(sanitizeSvgPathData('onclick=alert(1)'), undefined);
});

test('pickFallbackPresetForPrompt selects humanHeart, animalCell, parabola, and csBinarySearch reliably', () => {
  const heart = pickFallbackPresetForPrompt('Please illustrate the human heart chambers', 'Biology');
  assert.ok(heart);
  assert.match(heart.title, /Human Heart/i);

  const cell = pickFallbackPresetForPrompt('Draw a eukaryotic cell organelle diagram', 'Biology');
  assert.ok(cell);
  assert.match(cell.title, /Animal Cell/i);

  const cs = pickFallbackPresetForPrompt('Illustrate binary search in a sorted array', 'Computer Science');
  assert.ok(cs);
  assert.match(cs.title, /Binary Search/i);
});

test('normalizeDiagramSpec returns null when no valid steps remain', () => {
  assert.equal(normalizeDiagramSpec({ title: 'Empty', steps: [] }), null);
  assert.equal(normalizeDiagramSpec(null), null);
});

test('PRESET_DIAGRAMS including humanHeart and csBinarySearch are all valid under normalizeDiagramSpec', () => {
  assert.ok(PRESET_DIAGRAMS.humanHeart);
  assert.ok(PRESET_DIAGRAMS.humanHeart.steps.length >= 20);
  for (const [key, diagram] of Object.entries(PRESET_DIAGRAMS)) {
    const normalized = normalizeDiagramSpec(diagram);
    assert.ok(normalized, `Preset ${key} failed normalization`);
    assert.ok(normalized.steps.length >= 5);
  }
});

test('getSubjectArtwork, LaTeX helpers, and WinAnsi PDF cleanup produce clean outputs', () => {
  assert.ok(getSubjectArtwork('Biology').includes('subject_biology_art'));
  assert.ok(getSubjectArtwork('History').endsWith('/history.svg'));
  assert.equal(normalizeLatexDelimiters('Solve \\(x^2 - 4 = 0\\)'), 'Solve $x^2 - 4 = 0$');

  const tokens = tokenizeMarkdownPreservingMath('Solve $x^2 - 5x + 6 = 0$ step by step');
  assert.ok(tokens.includes('$x^2 - 5x + 6 = 0$'));

  const plain = markdownToPlainPdfText('### Heart **Chambers**\nFormula: $\\frac{a}{b}$ and $\\sqrt{16} \\pi \\pm 1$ − $x_1$');
  assert.equal(plain, 'Heart Chambers\nFormula: (a)/(b) and sqrt(16) pi +/- 1 - x_1');
  assert.equal(stripLatexToReadableText('\\[x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}\\]').trim(), 'x = (-b +/- sqrt(Delta ))/(2a)');
});

test('runStudyCode executes Python Binary Search and JS sandbox safely', () => {
  const py = runStudyCode(
    'python',
    `nums = [2, 5, 8, 12, 16, 23]\ntarget = 23\nlow = 0\nhigh = len(nums) - 1\nwhile low <= high:\n    mid = (low + high) // 2\n    if nums[mid] == target:\n        print("Found", mid)\n        break\n    elif nums[mid] < target:\n        low = mid + 1\n    else:\n        high = mid - 1`,
  );
  assert.equal(py.ok, true);
  assert.ok(py.stdout.some((line) => line.includes('Found 5')));

  const js = runStudyCode('javascript', `const arr = [1, 2, 3]; console.log(arr.map(x => x * 2).join(','));`);
  assert.equal(js.ok, true);
  assert.deepEqual(js.stdout, ['2,4,6']);
});
