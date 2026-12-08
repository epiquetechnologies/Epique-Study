import type { DiagramSpec, DiagramStep } from '../types/study';

export const DIAGRAM_VIEWBOX_WIDTH = 800;
export const DIAGRAM_VIEWBOX_HEIGHT = 520;

const SAFE_SVG_PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/;

/**
 * Sanitizes an SVG `d` path string so only safe vector geometry commands
 * and numeric coordinates are accepted (never markup, scripts, or CSS).
 */
export function sanitizeSvgPathData(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed.length > 1600) return undefined;
  if (!SAFE_SVG_PATH_RE.test(trimmed)) return undefined;
  if (!/^[Mm]/.test(trimmed)) return undefined;
  return trimmed;
}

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
    'ellipse',
    'rect',
    'arc',
    'curve',
    'polygon',
    'path',
    'text',
  ]);

  const clampX = (n: unknown, fallback = 400) =>
    typeof n === 'number' && Number.isFinite(n)
      ? Math.max(12, Math.min(DIAGRAM_VIEWBOX_WIDTH - 12, n))
      : fallback;

  const clampY = (n: unknown, fallback = 260) =>
    typeof n === 'number' && Number.isFinite(n)
      ? Math.max(12, Math.min(DIAGRAM_VIEWBOX_HEIGHT - 12, n))
      : fallback;

  // Detect small Cartesian math coordinates (e.g. [-10, 10]) and affine-rescale into 800x520
  const rawXs: number[] = [];
  const rawYs: number[] = [];
  for (const item of candidate.steps.slice(0, 60)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.x1 === 'number' && Number.isFinite(obj.x1)) rawXs.push(obj.x1);
    if (typeof obj.x2 === 'number' && Number.isFinite(obj.x2)) rawXs.push(obj.x2);
    if (typeof obj.cx === 'number' && Number.isFinite(obj.cx)) rawXs.push(obj.cx);
    if (typeof obj.y1 === 'number' && Number.isFinite(obj.y1)) rawYs.push(obj.y1);
    if (typeof obj.y2 === 'number' && Number.isFinite(obj.y2)) rawYs.push(obj.y2);
    if (typeof obj.cy === 'number' && Number.isFinite(obj.cy)) rawYs.push(obj.cy);
    if (Array.isArray(obj.points)) {
      for (const p of obj.points) {
        if (p && typeof p === 'object') {
          const pt = p as { x?: unknown; y?: unknown };
          if (typeof pt.x === 'number' && Number.isFinite(pt.x)) rawXs.push(pt.x);
          if (typeof pt.y === 'number' && Number.isFinite(pt.y)) rawYs.push(pt.y);
        }
      }
    }
  }

  const maxAbsX = rawXs.length > 0 ? Math.max(...rawXs.map((v) => Math.abs(v))) : 400;
  const maxAbsY = rawYs.length > 0 ? Math.max(...rawYs.map((v) => Math.abs(v))) : 260;
  const needsCartesianRescale =
    rawXs.length >= 3 && rawYs.length >= 3 && maxAbsX <= 45 && maxAbsY <= 45;

  const minX = rawXs.length > 0 ? Math.min(...rawXs) : 0;
  const maxX = rawXs.length > 0 ? Math.max(...rawXs) : 10;
  const minY = rawYs.length > 0 ? Math.min(...rawYs) : 0;
  const maxY = rawYs.length > 0 ? Math.max(...rawYs) : 10;
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);

  const mapX = (n: unknown, fallback = 400) => {
    if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
    if (!needsCartesianRescale) return clampX(n, fallback);
    return clampX(96 + ((n - minX) / spanX) * 608, fallback);
  };

  const mapY = (n: unknown, fallback = 260) => {
    if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
    if (!needsCartesianRescale) return clampY(n, fallback);
    // Flip mathematical +Y upward
    return clampY(444 - ((n - minY) / spanY) * 372, fallback);
  };

  const steps: DiagramStep[] = [];
  for (let i = 0; i < Math.min(60, candidate.steps.length); i++) {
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
          ? Math.max(1, Math.min(10, s.strokeWidth))
          : 2.5,
      label: typeof s.label === 'string' ? s.label.slice(0, 80) : undefined,
    };

    if (s.kind === 'line' || s.kind === 'arrow') {
      step.x1 = mapX(s.x1, 100);
      step.y1 = mapY(s.y1, 260);
      step.x2 = mapX(s.x2, 460);
      step.y2 = mapY(s.y2, 260);
    } else if (s.kind === 'circle') {
      step.cx = mapX(s.cx, 400);
      step.cy = mapY(s.cy, 260);
      const rawR =
        typeof s.r === 'number' && Number.isFinite(s.r)
          ? needsCartesianRescale && s.r < 5
            ? Math.max(6, (s.r / spanX) * 608)
            : s.r
          : 48;
      step.r = Math.max(3, Math.min(240, rawR));
    } else if (s.kind === 'ellipse') {
      step.cx = mapX(s.cx, 400);
      step.cy = mapY(s.cy, 260);
      step.rx =
        typeof s.rx === 'number' && Number.isFinite(s.rx)
          ? Math.max(4, Math.min(340, needsCartesianRescale && s.rx < 10 ? (s.rx / spanX) * 608 : s.rx))
          : 60;
      step.ry =
        typeof s.ry === 'number' && Number.isFinite(s.ry)
          ? Math.max(4, Math.min(240, needsCartesianRescale && s.ry < 10 ? (s.ry / spanY) * 372 : s.ry))
          : 36;
      if (typeof s.rotation === 'number' && Number.isFinite(s.rotation)) {
        step.rotation = Math.max(-360, Math.min(360, s.rotation));
      }
    } else if (s.kind === 'rect') {
      step.x1 = mapX(s.x1, 160);
      step.y1 = mapY(s.y1, 140);
      step.w =
        typeof s.w === 'number' && Number.isFinite(s.w)
          ? Math.max(6, Math.min(760, needsCartesianRescale && s.w <= 20 ? (s.w / spanX) * 608 : s.w))
          : 120;
      step.h =
        typeof s.h === 'number' && Number.isFinite(s.h)
          ? Math.max(6, Math.min(480, needsCartesianRescale && s.h <= 20 ? (s.h / spanY) * 372 : s.h))
          : 80;
    } else if (s.kind === 'arc') {
      step.cx = mapX(s.cx, 400);
      step.cy = mapY(s.cy, 260);
      step.r =
        typeof s.r === 'number' && Number.isFinite(s.r)
          ? Math.max(8, Math.min(220, s.r))
          : 60;
      step.startAngle = typeof s.startAngle === 'number' ? s.startAngle : 0;
      step.endAngle = typeof s.endAngle === 'number' ? s.endAngle : 90;
    } else if (s.kind === 'curve' || s.kind === 'polygon') {
      // If AI put an SVG path inside a curve step, promote safely to path
      if (s.kind === 'curve' && !Array.isArray(s.points) && typeof s.d === 'string') {
        const promotedD = sanitizeSvgPathData(s.d);
        if (!promotedD) continue;
        step.kind = 'path';
        step.d = promotedD;
      } else {
        const pts = Array.isArray(s.points)
          ? s.points
              .slice(0, 48)
              .filter((p): p is { x: number; y: number } =>
                Boolean(
                  p &&
                    typeof p === 'object' &&
                    typeof (p as { x?: unknown }).x === 'number' &&
                    typeof (p as { y?: unknown }).y === 'number',
                ),
              )
              .map((p) => ({ x: mapX(p.x), y: mapY(p.y) }))
          : [];
        if (pts.length < 2) continue;
        step.points = pts;
      }
    } else if (s.kind === 'path') {
      const safeD = sanitizeSvgPathData(s.d);
      if (!safeD) continue;
      step.d = safeD;
      if (typeof s.x1 === 'number') step.x1 = mapX(s.x1);
      if (typeof s.y1 === 'number') step.y1 = mapY(s.y1);
    } else if (s.kind === 'text') {
      step.x1 = mapX(s.x1, 400);
      step.y1 = mapY(s.y1, 260);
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
  humanHeart: {
    title: 'Human Heart: Four Chambers, Valves & Double Circulation',
    subject: 'Biology',
    caption:
      'Anatomical longitudinal section showing deoxygenated blood (blue) through the Right Atrium/Ventricle to the lungs, and oxygenated blood (red) pumped from the thicker muscular Left Ventricle through the Aorta.',
    steps: [
      // Outer pericardial / myocardial wall
      {
        id: 'heart-outer',
        kind: 'path',
        d: 'M 380 140 C 310 112 215 148 215 245 C 215 352 296 426 402 474 C 494 426 575 344 575 238 C 575 148 486 112 418 140 Z',
        color: '#991B1B',
        fill: 'rgba(220, 38, 38, 0.08)',
        strokeWidth: 4,
      },
      // Left ventricular thick muscular myocardium highlight
      {
        id: 'lv-wall-highlight',
        kind: 'path',
        d: 'M 408 456 C 482 414 552 342 554 246 L 526 246 C 520 330 468 394 406 432 Z',
        color: '#991B1B',
        fill: 'rgba(185, 28, 28, 0.16)',
        strokeWidth: 1.5,
      },
      // Superior Vena Cava
      {
        id: 'svc',
        kind: 'path',
        d: 'M 250 56 L 250 176 L 298 176 L 298 56 Z',
        color: '#1D4ED8',
        fill: 'rgba(37, 99, 235, 0.22)',
        strokeWidth: 2.5,
      },
      // Inferior Vena Cava
      {
        id: 'ivc',
        kind: 'path',
        d: 'M 248 336 L 248 448 L 294 448 L 294 336 Z',
        color: '#1D4ED8',
        fill: 'rgba(37, 99, 235, 0.20)',
        strokeWidth: 2.5,
      },
      // Right Atrium chamber
      {
        id: 'right-atrium',
        kind: 'path',
        d: 'M 244 176 C 232 222 252 266 306 266 C 344 266 364 234 358 190 C 350 162 292 158 244 176 Z',
        color: '#2563EB',
        fill: 'rgba(37, 99, 235, 0.16)',
        strokeWidth: 2.5,
      },
      // Right Ventricle chamber
      {
        id: 'right-ventricle',
        kind: 'path',
        d: 'M 254 282 C 254 348 312 406 382 436 L 386 286 C 344 282 288 278 254 282 Z',
        color: '#2563EB',
        fill: 'rgba(37, 99, 235, 0.22)',
        strokeWidth: 2.5,
      },
      // Aortic Arch curving over pulmonary trunk
      {
        id: 'aorta',
        kind: 'path',
        d: 'M 392 250 C 392 145 360 66 446 58 C 520 52 545 106 542 152 L 500 156 C 500 118 478 96 446 98 C 412 100 432 168 432 250 Z',
        color: '#DC2626',
        fill: 'rgba(220, 38, 38, 0.24)',
        strokeWidth: 2.5,
      },
      // Pulmonary Artery trunk branching left/right
      {
        id: 'pulmonary-artery',
        kind: 'path',
        d: 'M 338 286 L 348 164 C 348 128 310 112 210 116 L 210 144 C 288 140 318 148 320 176 L 312 286 Z',
        color: '#1D4ED8',
        fill: 'rgba(59, 130, 246, 0.24)',
        strokeWidth: 2.5,
      },
      // Pulmonary Veins entering Left Atrium
      {
        id: 'pulm-vein-1',
        kind: 'path',
        d: 'M 548 184 L 628 168 L 628 194 L 548 208 Z',
        color: '#DC2626',
        fill: 'rgba(220, 38, 38, 0.22)',
        strokeWidth: 2,
      },
      {
        id: 'pulm-vein-2',
        kind: 'path',
        d: 'M 548 218 L 628 218 L 628 242 L 548 242 Z',
        color: '#DC2626',
        fill: 'rgba(220, 38, 38, 0.22)',
        strokeWidth: 2,
      },
      // Left Atrium chamber
      {
        id: 'left-atrium',
        kind: 'path',
        d: 'M 436 184 C 446 232 478 264 522 260 C 552 256 558 212 544 176 C 514 162 464 164 436 184 Z',
        color: '#DC2626',
        fill: 'rgba(220, 38, 38, 0.16)',
        strokeWidth: 2.5,
      },
      // Left Ventricle chamber (smaller lumen surrounded by thicker wall)
      {
        id: 'left-ventricle',
        kind: 'path',
        d: 'M 418 284 L 418 422 C 472 388 518 332 518 278 C 482 276 446 278 418 284 Z',
        color: '#DC2626',
        fill: 'rgba(220, 38, 38, 0.24)',
        strokeWidth: 2.5,
      },
      // Muscular Septum divider
      {
        id: 'septum',
        kind: 'path',
        d: 'M 384 264 L 420 264 L 412 448 L 386 448 Z',
        color: '#7F1D1D',
        fill: 'rgba(127, 29, 29, 0.28)',
        strokeWidth: 2,
      },
      // Valves (Tricuspid & Bicuspid/Mitral)
      {
        id: 'tricuspid-valve',
        kind: 'path',
        d: 'M 284 268 L 306 286 M 332 268 L 314 286',
        color: '#171717',
        strokeWidth: 3,
      },
      {
        id: 'bicuspid-valve',
        kind: 'path',
        d: 'M 448 266 L 466 284 M 498 266 L 478 284',
        color: '#171717',
        strokeWidth: 3,
      },
      // Blood Flow Arrows
      { id: 'flow-svc', kind: 'arrow', x1: 274, y1: 82, x2: 274, y2: 194, color: '#1D4ED8', strokeWidth: 2.5 },
      { id: 'flow-ra-rv', kind: 'arrow', x1: 298, y1: 242, x2: 316, y2: 332, color: '#1D4ED8', strokeWidth: 2.5 },
      { id: 'flow-rv-pa', kind: 'arrow', x1: 326, y1: 310, x2: 268, y2: 132, color: '#1D4ED8', strokeWidth: 2.5 },
      { id: 'flow-pv-la', kind: 'arrow', x1: 615, y1: 184, x2: 514, y2: 204, color: '#DC2626', strokeWidth: 2.5 },
      { id: 'flow-la-lv', kind: 'arrow', x1: 486, y1: 240, x2: 468, y2: 336, color: '#DC2626', strokeWidth: 2.5 },
      { id: 'flow-lv-aorta', kind: 'arrow', x1: 438, y1: 316, x2: 422, y2: 96, color: '#DC2626', strokeWidth: 2.5 },
      // Clear anatomical labels
      { id: 'lbl-aorta', kind: 'text', x1: 472, y1: 44, label: 'Aorta (to Body)', color: '#DC2626' },
      { id: 'lbl-svc', kind: 'text', x1: 92, y1: 72, label: 'Superior Vena Cava', color: '#1D4ED8' },
      { id: 'lbl-pa', kind: 'text', x1: 56, y1: 134, label: 'Pulmonary Artery', color: '#1D4ED8' },
      { id: 'lbl-pv', kind: 'text', x1: 634, y1: 194, label: 'Pulmonary Veins', color: '#DC2626' },
      { id: 'lbl-ra', kind: 'text', x1: 78, y1: 222, label: 'Right Atrium', color: '#1D4ED8' },
      { id: 'lbl-la', kind: 'text', x1: 584, y1: 274, label: 'Left Atrium', color: '#DC2626' },
      { id: 'lbl-rv', kind: 'text', x1: 74, y1: 356, label: 'Right Ventricle', color: '#1D4ED8' },
      { id: 'lbl-lv', kind: 'text', x1: 566, y1: 364, label: 'Left Ventricle (Thick Wall)', color: '#DC2626' },
      { id: 'lbl-septum', kind: 'text', x1: 368, y1: 496, label: 'Septum', color: '#7F1D1D' },
      { id: 'lbl-valves', kind: 'text', x1: 72, y1: 278, label: 'Tricuspid Valve', color: '#171717' },
      { id: 'lbl-mitral', kind: 'text', x1: 584, y1: 312, label: 'Bicuspid (Mitral) Valve', color: '#171717' },
    ],
  },
  animalCell: {
    title: 'Eukaryotic Animal Cell Ultrastructure',
    subject: 'Biology',
    caption:
      'Cell surface membrane enclosing cytoplasm, double-membraned nucleus with nucleolus, cristae mitochondria, rough ER, and Golgi apparatus.',
    steps: [
      { id: 'plasma-mem', kind: 'ellipse', cx: 400, cy: 262, rx: 240, ry: 176, color: '#0F766E', fill: 'rgba(15, 118, 110, 0.07)', strokeWidth: 3.5 },
      { id: 'nucleus-outer', kind: 'circle', cx: 360, cy: 250, r: 68, color: '#2563EB', fill: 'rgba(37, 99, 235, 0.14)', strokeWidth: 3 },
      { id: 'nucleolus', kind: 'circle', cx: 352, cy: 245, r: 22, color: '#1E40AF', fill: 'rgba(30, 64, 175, 0.42)', strokeWidth: 2, label: 'Nucleolus' },
      { id: 'er-path', kind: 'path', d: 'M 284 214 C 258 228 258 272 284 288 C 252 300 248 250 264 210', color: '#1D4ED8', strokeWidth: 2.5 },
      { id: 'mito-1', kind: 'ellipse', cx: 525, cy: 196, rx: 46, ry: 22, rotation: -24, color: '#DC2626', fill: 'rgba(220, 38, 38, 0.16)', strokeWidth: 2.5 },
      { id: 'cristae-1', kind: 'path', d: 'M 494 204 L 510 190 L 520 202 L 534 186 L 548 194', color: '#991B1B', strokeWidth: 2 },
      { id: 'mito-2', kind: 'ellipse', cx: 280, cy: 360, rx: 42, ry: 20, rotation: 18, color: '#DC2626', fill: 'rgba(220, 38, 38, 0.16)', strokeWidth: 2.5 },
      { id: 'golgi', kind: 'path', d: 'M 468 320 C 492 310 518 320 532 332 M 462 336 C 492 325 524 335 540 348 M 474 352 C 498 344 522 352 532 362', color: '#D97706', strokeWidth: 3 },
      { id: 'ribosome-1', kind: 'circle', cx: 446, cy: 148, r: 5, fill: '#171717', color: '#171717' },
      { id: 'ribosome-2', kind: 'circle', cx: 464, cy: 162, r: 5, fill: '#171717', color: '#171717' },
      { id: 'lbl-nuc', kind: 'text', x1: 314, y1: 168, label: 'Nucleus & Nuclear Envelope', color: '#2563EB' },
      { id: 'lbl-mito', kind: 'text', x1: 572, y1: 182, label: 'Mitochondrion (ATP)', color: '#DC2626' },
      { id: 'lbl-golgi', kind: 'text', x1: 548, y1: 350, label: 'Golgi Apparatus', color: '#D97706' },
      { id: 'lbl-mem', kind: 'text', x1: 618, y1: 274, label: 'Cell Membrane', color: '#0F766E' },
    ],
  },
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
  csBinarySearch: {
    title: 'Binary Search & Divide-and-Conquer Trace',
    subject: 'Computer Science',
    caption:
      'Sorted array index partitioning (low, mid, high pointers) halving the search space each iteration in O(log₂ n) time.',
    steps: [
      { id: 'arr-title', kind: 'text', x1: 68, y1: 78, label: 'Sorted Array A[0..7] · Target = 23', color: '#171717' },
      { id: 'c0', kind: 'rect', x1: 72, y1: 120, w: 78, h: 64, color: '#94A3B8', fill: 'rgba(148,163,184,0.10)', label: '[0] 4' },
      { id: 'c1', kind: 'rect', x1: 156, y1: 120, w: 78, h: 64, color: '#94A3B8', fill: 'rgba(148,163,184,0.10)', label: '[1] 9' },
      { id: 'c2', kind: 'rect', x1: 240, y1: 120, w: 78, h: 64, color: '#94A3B8', fill: 'rgba(148,163,184,0.10)', label: '[2] 15' },
      { id: 'c3', kind: 'rect', x1: 324, y1: 120, w: 78, h: 64, color: '#2563EB', fill: 'rgba(37,99,235,0.15)', label: '[3] 19' },
      { id: 'c4', kind: 'rect', x1: 408, y1: 120, w: 78, h: 64, color: '#94A3B8', fill: 'rgba(148,163,184,0.10)', label: '[4] 21' },
      { id: 'c5', kind: 'rect', x1: 492, y1: 120, w: 78, h: 64, color: '#059669', fill: 'rgba(5,150,105,0.18)', label: '[5] 23' },
      { id: 'c6', kind: 'rect', x1: 576, y1: 120, w: 78, h: 64, color: '#94A3B8', fill: 'rgba(148,163,184,0.10)', label: '[6] 34' },
      { id: 'c7', kind: 'rect', x1: 660, y1: 120, w: 78, h: 64, color: '#94A3B8', fill: 'rgba(148,163,184,0.10)', label: '[7] 48' },
      { id: 'ptr-mid1', kind: 'arrow', x1: 363, y1: 248, x2: 363, y2: 190, color: '#2563EB', label: 'mid₁ = 3 (19 < 23)' },
      { id: 'discard-left', kind: 'rect', x1: 72, y1: 286, w: 330, h: 42, color: '#DC2626', dashed: true, fill: 'rgba(220,38,38,0.06)', label: 'Discard left half [0..3]' },
      { id: 'keep-right', kind: 'rect', x1: 408, y1: 286, w: 330, h: 42, color: '#059669', fill: 'rgba(5,150,105,0.10)', label: 'Search right half [4..7] -> mid₂ = 5' },
      { id: 'ptr-mid2', kind: 'arrow', x1: 531, y1: 396, x2: 531, y2: 192, color: '#059669', label: 'Found Target 23 at index 5!' },
      { id: 'big-o', kind: 'text', x1: 72, y1: 446, label: 'Complexity: O(log₂ n) · Space: O(1) iterative', color: '#2563EB' },
    ],
  },
};

export function pickFallbackPresetForPrompt(prompt: string, subject: string): DiagramSpec | null {
  const text = `${subject} ${prompt}`.toLowerCase();
  if (/\b(heart|cardiac|ventricle|atrium|aorta|circulation|vena cava)\b/.test(text)) {
    return PRESET_DIAGRAMS.humanHeart;
  }
  if (/\b(cell|mitochondria|nucleus|organelle|cytoplasm)\b/.test(text)) {
    return PRESET_DIAGRAMS.animalCell;
  }
  if (/\b(quadratic|parabola|vertex|discriminant|y\s*=\s*x\^2)\b/.test(text)) {
    return PRESET_DIAGRAMS.quadraticParabola;
  }
  if (/\b(binary search|divide and conquer|sorted array)\b/.test(text)) {
    return PRESET_DIAGRAMS.csBinarySearch;
  }
  if (/\b(projectile|trajectory|launch|gravity)\b/.test(text)) {
    return PRESET_DIAGRAMS.projectileMotion;
  }
  if (/\b(subduction|tectonic|volcano|plate)\b/.test(text)) {
    return PRESET_DIAGRAMS.subductionZone;
  }
  if (/\b(integral|riemann|antiderivative|area under)\b/.test(text)) {
    return PRESET_DIAGRAMS.riemannIntegral;
  }
  if (/\b(tetrahedral|hybridization|vsepr|methane|lattice)\b/.test(text)) {
    return PRESET_DIAGRAMS.crystalLattice;
  }
  return null;
}

export function isRichDiagram(spec: DiagramSpec | null): boolean {
  if (!spec || spec.steps.length < 4) return false;
  const nonTextSteps = spec.steps.filter((s) => s.kind !== 'text');
  return nonTextSteps.length >= 3;
}
