import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIAGRAM_VIEWBOX_HEIGHT,
  DIAGRAM_VIEWBOX_WIDTH,
  normalizeDiagramSpec,
  PRESET_DIAGRAMS,
} from './diagramEngine';

test('normalizeDiagramSpec clamps out-of-bounds coordinates and filters invalid steps', () => {
  const spec = normalizeDiagramSpec({
    title: 'Projectile',
    subject: 'Physics',
    steps: [
      { kind: 'arrow', x1: -50, y1: 999, x2: 2000, y2: 100, label: 'F_net' },
      { kind: 'invalid_shape', x1: 10, y1: 10 },
    ],
  });
  assert.ok(spec);
  assert.equal(spec.steps.length, 1);
  assert.equal(spec.steps[0].x1, 16);
  assert.equal(spec.steps[0].y1, DIAGRAM_VIEWBOX_HEIGHT - 16);
  assert.equal(spec.steps[0].x2, DIAGRAM_VIEWBOX_WIDTH - 16);
});

test('normalizeDiagramSpec returns null when no valid steps remain', () => {
  assert.equal(normalizeDiagramSpec({ title: 'Empty', steps: [] }), null);
  assert.equal(normalizeDiagramSpec(null), null);
});

test('PRESET_DIAGRAMS are all valid under normalizeDiagramSpec', () => {
  for (const [key, diagram] of Object.entries(PRESET_DIAGRAMS)) {
    const normalized = normalizeDiagramSpec(diagram);
    assert.ok(normalized, `Preset ${key} failed normalization`);
    assert.ok(normalized.steps.length >= 5);
  }
});
