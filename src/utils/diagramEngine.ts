import type { DiagramSpec, DiagramStep } from '../types/study';

export const DIAGRAM_VIEWBOX_WIDTH = 800;
export const DIAGRAM_VIEWBOX_HEIGHT = 520;

/**
 * Validates and clamps an AI-generated or cached DiagramSpec into safe coordinates
 * within the 800x520 canonical Whiteboard coordinate space.
 */
export function normalizeDiagramSpec(raw: unknown): DiagramSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const title =
    typeof candidate.title === 'string' && candidate.title.trim()
      ? candidate.title.trim().slice(0, 140)
      : 'Concept Illustration';
  const subject =
    typeof candidate.subject === 'string' && candidate.subject.trim()
      ? candidate.subject.trim().slice(0, 60)
      : 'General';
  const caption =
    typeof candidate.caption === 'string'
      ? candidate.caption.trim().slice(0, 300)
      : undefined;

  if (!Array.isArray(candidate.steps) || candidate.steps.length === 0) {
    return null;
  }

  const validKinds = new Set([
    'line',
    'arrow',
    'circle',
    'rect',
    'arc',
    'curve',
    'polygon',
    'text',
  ]);

  const clampX = (n: unknown, fallback = 400) =>
    typeof n === 'number' && Number.isFinite(n)
      ? Math.max(16, Math.min(DIAGRAM_VIEWBOX_WIDTH - 16, n))
      : fallback;

  const clampY = (n: unknown, fallback = 260) =>
    typeof n === 'number' && Number.isFinite(n)
      ? Math.max(16, Math.min(DIAGRAM_VIEWBOX_HEIGHT - 16, n))
      : fallback;

  const steps: DiagramStep[] = [];
  for (let i = 0; i < Math.min(40, candidate.steps.length); i++) {
    const s = candidate.steps[i] as Record<string, unknown>;
    if (!s || typeof s !== 'object' || typeof s.kind !== 'string' || !validKinds.has(s.kind)) {
      continue;
    }

    const step: DiagramStep = {
      id:
        typeof s.id === 'string' && s.id.trim()
          ? s.id.trim().slice(0, 48)
          : `step-${i + 1}`,
      kind: s.kind as DiagramStep['kind'],
      color: typeof s.color === 'string' ? s.color.slice(0, 32) : undefined,
      fill: typeof s.fill === 'string' ? s.fill.slice(0, 40) : undefined,
      dashed: Boolean(s.dashed),
      strokeWidth:
        typeof s.strokeWidth === 'number' && Number.isFinite(s.strokeWidth)
          ? Math.max(1, Math.min(8, s.strokeWidth))
          : 2.5,
      label: typeof s.label === 'string' ? s.label.slice(0, 80) : undefined,
    };

    if (s.kind === 'line' || s.kind === 'arrow') {
      step.x1 = clampX(s.x1, 100);
      step.y1 = clampY(s.y1, 260);
      step.x2 = clampX(s.x2, 460);
      step.y2 = clampY(s.y2, 260);
    } else if (s.kind === 'circle') {
      step.cx = clampX(s.cx, 400);
      step.cy = clampY(s.cy, 260);
      step.r =
        typeof s.r === 'number' && Number.isFinite(s.r)
          ? Math.max(4, Math.min(220, s.r))
          : 48;
    } else if (s.kind === 'rect') {
      step.x1 = clampX(s.x1, 160);
      step.y1 = clampY(s.y1, 140);
      step.w =
        typeof s.w === 'number' && Number.isFinite(s.w)
          ? Math.max(8, Math.min(760, s.w))
          : 120;
      step.h =
        typeof s.h === 'number' && Number.isFinite(s.h)
          ? Math.max(8, Math.min(480, s.h))
          : 80;
    } else if (s.kind === 'arc') {
      step.cx = clampX(s.cx, 400);
      step.cy = clampY(s.cy, 260);
      step.r =
        typeof s.r === 'number' && Number.isFinite(s.r)
          ? Math.max(8, Math.min(220, s.r))
          : 60;
      step.startAngle = typeof s.startAngle === 'number' ? s.startAngle : 0;
      step.endAngle = typeof s.endAngle === 'number' ? s.endAngle : 90;
    } else if (s.kind === 'curve' || s.kind === 'polygon') {
      const pts = Array.isArray(s.points)
        ? s.points
            .slice(0, 24)
            .filter((p): p is { x: number; y: number } =>
              Boolean(
                p &&
                  typeof p === 'object' &&
                  typeof (p as { x?: unknown }).x === 'number' &&
                  typeof (p as { y?: unknown }).y === 'number',
              ),
            )
            .map((p) => ({ x: clampX(p.x), y: clampY(p.y) }))
        : [];
      if (pts.length < 2) continue;
      step.points = pts;
    } else if (s.kind === 'text') {
      step.x1 = clampX(s.x1, 400);
      step.y1 = clampY(s.y1, 260);
      if (!step.label) continue;
    }

    steps.push(step);
  }

  if (steps.length === 0) return null;

  return {
    title,
    subject,
    caption,
    steps,
  };
}

export const PRESET_DIAGRAMS: Record<string, DiagramSpec> = {
  projectileMotion: {
    title: 'Projectile Trajectory & Force Decomposition',
    subject: 'Physics',
    caption:
      'Parabolic trajectory showing initial velocity decomposition (v₀ₓ, v₀ᵧ), constant horizontal velocity vₓ, apex symmetry, and gravitational acceleration g.',
    steps: [
      { id: 'ground', kind: 'rect', x1: 68, y1: 428, w: 660, h: 16, color: '#94A3B8', fill: 'rgba(148, 163, 184, 0.14)' },
      { id: 'ax-x', kind: 'arrow', x1: 82, y1: 428, x2: 734, y2: 428, label: 'Range R (m)', strokeWidth: 2 },
      { id: 'ax-y', kind: 'arrow', x1: 82, y1: 428, x2: 82, y2: 58, label: 'Height y (m)', strokeWidth: 2 },
      { id: 'tick-h1', kind: 'line', x1: 74, y1: 270, x2: 90, y2: 270, strokeWidth: 1.5 },
      { id: 'tick-h2', kind: 'line', x1: 74, y1: 112, x2: 90, y2: 112, strokeWidth: 1.5, label: 'Hₘₐₓ' },
      {
        id: 'traj',
        kind: 'curve',
        points: [
          { x: 82, y: 428 },
          { x: 235, y: 196 },
          { x: 392, y: 112 },
          { x: 549, y: 196 },
          { x: 702, y: 428 },
        ],
        color: '#2563EB',
        strokeWidth: 3.5,
      },
      { id: 'v0', kind: 'arrow', x1: 82, y1: 428, x2: 205, y2: 276, color: '#059669', strokeWidth: 3, label: 'v₀' },
      { id: 'v0x', kind: 'arrow', x1: 82, y1: 428, x2: 205, y2: 428, color: '#0F766E', dashed: true, strokeWidth: 2, label: 'v₀ₓ = v₀ cos(θ)' },
      { id: 'v0y', kind: 'arrow', x1: 205, y1: 428, x2: 205, y2: 276, color: '#0F766E', dashed: true, strokeWidth: 2, label: 'v₀ᵧ = v₀ sin(θ)' },
      { id: 'angle-arc', kind: 'arc', cx: 82, cy: 428, r: 52, startAngle: -50, endAngle: 0, color: '#059669', label: 'θ' },
      { id: 'apex-dot', kind: 'circle', cx: 392, cy: 112, r: 6, fill: '#2563EB', color: '#2563EB' },
      { id: 'vx-top', kind: 'arrow', x1: 392, y1: 112, x2: 515, y2: 112, color: '#059669', strokeWidth: 2.5, label: 'vₓ (vᵧ = 0 at apex)' },
      { id: 'g-vec', kind: 'arrow', x1: 392, y1: 112, x2: 392, y2: 204, color: '#DC2626', strokeWidth: 2.5, label: 'g = 9.81 m/s²' },
      { id: 'h-max', kind: 'line', x1: 392, y1: 112, x2: 392, y2: 428, dashed: true, strokeWidth: 1.5, label: 't = t_half' },
      { id: 'range-mark', kind: 'text', x1: 635, y1: 462, label: 'R = v₀² sin(2θ) / g', color: '#2563EB' },
    ],
  },
  subductionZone: {
    title: 'Convergent Subduction & Volcanic Arc Cross-Section',
    subject: 'Geography',
    caption:
      'Stratified geological cross-section showing basaltic oceanic plate subduction, Wadati-Benioff earthquakes, flux melting, and volcanic arc uplift.',
    steps: [
      { id: 'mantle', kind: 'rect', x1: 52, y1: 265, w: 696, h: 205, color: '#D97706', fill: 'rgba(217, 119, 6, 0.08)', label: 'Asthenosphere Mantle' },
      { id: 'ocean-water', kind: 'polygon', points: [{ x: 52, y: 175 }, { x: 355, y: 175 }, { x: 325, y: 222 }, { x: 52, y: 205 }], color: '#0284C7', fill: 'rgba(2, 132, 199, 0.14)', label: 'Ocean Basin' },
      {
        id: 'ocean-slab',
        kind: 'polygon',
        points: [
          { x: 52, y: 205 },
          { x: 325, y: 222 },
          { x: 560, y: 455 },
          { x: 492, y: 472 },
          { x: 295, y: 274 },
          { x: 52, y: 256 },
        ],
        color: '#0F766E',
        fill: 'rgba(15, 118, 110, 0.16)',
        label: 'Oceanic Lithosphere (ρ ≈ 3.0 g/cm³)',
      },
      {
        id: 'cont-crust',
        kind: 'polygon',
        points: [
          { x: 342, y: 184 },
          { x: 748, y: 184 },
          { x: 748, y: 294 },
          { x: 412, y: 294 },
        ],
        color: '#334155',
        fill: 'rgba(51, 65, 85, 0.12)',
        label: 'Continental Crust (ρ ≈ 2.7 g/cm³)',
      },
      { id: 'wedge', kind: 'polygon', points: [{ x: 320, y: 215 }, { x: 365, y: 184 }, { x: 382, y: 245 }], color: '#64748B', fill: 'rgba(100, 116, 139, 0.25)' },
      { id: 'volcano', kind: 'polygon', points: [{ x: 506, y: 184 }, { x: 564, y: 88 }, { x: 622, y: 184 }], color: '#DC2626', fill: 'rgba(220, 38, 38, 0.15)', label: 'Volcanic Arc' },
      { id: 'magma-chamber', kind: 'circle', cx: 564, cy: 256, r: 22, color: '#DC2626', fill: 'rgba(220, 38, 38, 0.25)', label: 'Magma' },
      { id: 'magma-plume', kind: 'arrow', x1: 475, y1: 378, x2: 564, y2: 112, color: '#DC2626', dashed: true, strokeWidth: 2.5, label: 'Flux Melting Ascent' },
      { id: 'slab-pull', kind: 'arrow', x1: 140, y1: 230, x2: 270, y2: 238, color: '#2563EB', strokeWidth: 3, label: 'Subduction Vector' },
      { id: 'convect', kind: 'arc', cx: 220, cy: 380, r: 46, startAngle: 0, endAngle: 230, color: '#D97706', label: 'Convection' },
      { id: 'trench-txt', kind: 'text', x1: 276, y1: 158, label: 'Ocean Trench (7–11 km)', color: '#0284C7' },
      { id: 'eq-txt', kind: 'text', x1: 425, y1: 432, label: 'Wadati-Benioff Seismicity', color: '#0F766E' },
    ],
  },
  riemannIntegral: {
    title: 'Definite Integral & Riemann Partitioning',
    subject: 'Calculus',
    caption:
      'Visual convergence of left/midpoint Riemann rectangles f(xᵢ*)Δx toward the continuous area ∫ₐᵇ f(x) dx.',
    steps: [
      { id: 'x-axis', kind: 'arrow', x1: 68, y1: 416, x2: 736, y2: 416, label: 'x', strokeWidth: 2 },
      { id: 'y-axis', kind: 'arrow', x1: 108, y1: 452, x2: 108, y2: 58, label: 'f(x)', strokeWidth: 2 },
      { id: 'bar-1', kind: 'rect', x1: 170, y1: 298, w: 82, h: 118, color: '#2563EB', fill: 'rgba(37, 99, 235, 0.14)' },
      { id: 'bar-2', kind: 'rect', x1: 252, y1: 206, w: 82, h: 210, color: '#2563EB', fill: 'rgba(37, 99, 235, 0.14)' },
      { id: 'bar-3', kind: 'rect', x1: 334, y1: 146, w: 82, h: 270, color: '#2563EB', fill: 'rgba(37, 99, 235, 0.14)' },
      { id: 'bar-4', kind: 'rect', x1: 416, y1: 174, w: 82, h: 242, color: '#2563EB', fill: 'rgba(37, 99, 235, 0.14)' },
      { id: 'bar-5', kind: 'rect', x1: 498, y1: 254, w: 82, h: 162, color: '#2563EB', fill: 'rgba(37, 99, 235, 0.14)' },
      {
        id: 'curve-fx',
        kind: 'curve',
        points: [
          { x: 120, y: 368 },
          { x: 252, y: 220 },
          { x: 375, y: 136 },
          { x: 515, y: 230 },
          { x: 660, y: 356 },
        ],
        strokeWidth: 3.5,
        label: 'y = f(x)',
      },
      { id: 'bound-a', kind: 'line', x1: 170, y1: 298, x2: 170, y2: 432, dashed: true, strokeWidth: 1.5, label: 'x = a' },
      { id: 'bound-b', kind: 'line', x1: 580, y1: 254, x2: 580, y2: 432, dashed: true, strokeWidth: 1.5, label: 'x = b' },
      { id: 'dx-brace', kind: 'arrow', x1: 334, y1: 444, x2: 416, y2: 444, color: '#059669', strokeWidth: 2, label: 'Δx = (b - a)/n' },
      { id: 'sample-pt', kind: 'circle', cx: 375, cy: 146, r: 5, fill: '#DC2626', color: '#DC2626' },
      { id: 'formula', kind: 'text', x1: 530, y1: 96, label: 'Area ≈ Σ f(xᵢ*) Δx', color: '#2563EB' },
    ],
  },
  crystalLattice: {
    title: 'Tetrahedral sp³ Hybridization & VSEPR Geometry',
    subject: 'Chemistry',
    caption:
      'Three-dimensional tetrahedral orbital arrangement minimizing electron-pair repulsion at 109.47°.',
    steps: [
      { id: 'orbit-ring', kind: 'circle', cx: 400, cy: 265, r: 165, color: '#94A3B8', fill: 'rgba(148, 163, 184, 0.05)' },
      { id: 'b1', kind: 'line', x1: 400, y1: 265, x2: 400, y2: 112, strokeWidth: 3.5, label: 'In-plane' },
      { id: 'b2', kind: 'line', x1: 400, y1: 265, x2: 262, y2: 374, strokeWidth: 3.5 },
      { id: 'b3', kind: 'polygon', points: [{ x: 400, y: 265 }, { x: 545, y: 356 }, { x: 532, y: 376 }], color: '#171717', fill: 'rgba(23, 23, 23, 0.78)', label: 'Wedge (Front)' },
      { id: 'b4', kind: 'line', x1: 400, y1: 265, x2: 508, y2: 206, dashed: true, strokeWidth: 2.5, label: 'Dash (Rear)' },
      { id: 'c-atom', kind: 'circle', cx: 400, cy: 265, r: 30, fill: '#171717', color: '#171717', label: 'C (sp³)' },
      { id: 'h1', kind: 'circle', cx: 400, cy: 112, r: 20, fill: '#FFFFFF', color: '#171717', label: 'H' },
      { id: 'h2', kind: 'circle', cx: 262, cy: 374, r: 20, fill: '#FFFFFF', color: '#171717', label: 'H' },
      { id: 'h3', kind: 'circle', cx: 544, cy: 366, r: 20, fill: '#FFFFFF', color: '#171717', label: 'H' },
      { id: 'h4', kind: 'circle', cx: 508, cy: 206, r: 17, fill: '#F5F5F5', color: '#525252', label: 'H' },
      { id: 'angle', kind: 'arc', cx: 400, cy: 265, r: 64, startAngle: -90, endAngle: 142, color: '#2563EB', label: '109.5°' },
      { id: 'eq-note', kind: 'text', x1: 96, y1: 92, label: 'θ = arccos(-1/3) ≈ 109.47°', color: '#2563EB' },
    ],
  },
  quadraticParabola: {
    title: 'Quadratic Function: y = x² − 4x + 3',
    subject: 'Mathematics',
    caption:
      'Parabola showing axis of symmetry x = −b/2a = 2, vertex minimum (2, −1), y-intercept (0, 3), and real roots x₁ = 1, x₂ = 3.',
    steps: [
      { id: 'x-axis', kind: 'arrow', x1: 80, y1: 350, x2: 720, y2: 350, label: 'x', strokeWidth: 2 },
      { id: 'y-axis', kind: 'arrow', x1: 260, y1: 470, x2: 260, y2: 56, label: 'y', strokeWidth: 2 },
      { id: 'sym-axis', kind: 'line', x1: 420, y1: 68, x2: 420, y2: 460, color: '#059669', dashed: true, strokeWidth: 2, label: 'x = 2' },
      {
        id: 'parabola',
        kind: 'curve',
        points: [
          { x: 220, y: 80 },
          { x: 260, y: 170 },
          { x: 300, y: 260 },
          { x: 340, y: 350 },
          { x: 380, y: 395 },
          { x: 420, y: 410 },
          { x: 460, y: 395 },
          { x: 500, y: 350 },
          { x: 540, y: 260 },
          { x: 580, y: 170 },
          { x: 620, y: 80 },
        ],
        color: '#2563EB',
        strokeWidth: 3.5,
        label: 'y = x² − 4x + 3',
      },
      { id: 'y-int', kind: 'circle', cx: 260, cy: 170, r: 6, color: '#171717', fill: '#FFFFFF' },
      { id: 'y-int-lbl', kind: 'text', x1: 274, y1: 168, label: '(0, 3)', color: '#171717' },
      { id: 'root-1', kind: 'circle', cx: 340, cy: 350, r: 7, color: '#DC2626', fill: '#DC2626' },
      { id: 'root-1-lbl', kind: 'text', x1: 305, y1: 374, label: 'x₁ = 1', color: '#DC2626' },
      { id: 'root-2', kind: 'circle', cx: 500, cy: 350, r: 7, color: '#DC2626', fill: '#DC2626' },
      { id: 'root-2-lbl', kind: 'text', x1: 506, y1: 374, label: 'x₂ = 3', color: '#DC2626' },
      { id: 'vertex', kind: 'circle', cx: 420, cy: 410, r: 7, color: '#059669', fill: '#059669' },
      { id: 'vertex-lbl', kind: 'text', x1: 432, y1: 428, label: 'Vertex (2, −1)', color: '#059669' },
      { id: 'formula-txt', kind: 'text', x1: 470, y1: 96, label: 'x = (−b ± √(b² − 4ac)) / 2a', color: '#2563EB' },
    ],
  },
};
