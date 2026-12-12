import type { DiagramSpec, DiagramStep } from '../types/study';
import { evaluateSafeExpression, normalizeMathExpression } from './safeExpr';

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

function toFiniteNum(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed && /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

function resolveDiagramKind(rawKind: unknown): DiagramStep['kind'] | null {
  if (typeof rawKind !== 'string') return null;
  const k = rawKind.trim().toLowerCase();
  if (
    k === 'line' ||
    k === 'arrow' ||
    k === 'circle' ||
    k === 'ellipse' ||
    k === 'rect' ||
    k === 'arc' ||
    k === 'curve' ||
    k === 'polygon' ||
    k === 'path' ||
    k === 'text'
  ) {
    return k;
  }
  if (k === 'rectangle' || k === 'box' || k === 'square') return 'rect';
  if (k === 'oval') return 'ellipse';
  if (k === 'vector' || k === 'ray') return 'arrow';
  if (k === 'polyline' || k === 'spline' || k === 'graph' || k === 'wave') return 'curve';
  if (k === 'poly' || k === 'triangle' || k === 'shape') return 'polygon';
  if (k === 'label' || k === 'annotation' || k === 'caption' || k === 'title') return 'text';
  if (k === 'dot' || k === 'point' || k === 'node') return 'circle';
  if (k === 'segment' || k === 'axis') return 'line';
  return null;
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

  const clampX = (n: number | undefined, fallback = 400) =>
    n !== undefined && Number.isFinite(n)
      ? Math.max(12, Math.min(DIAGRAM_VIEWBOX_WIDTH - 12, n))
      : fallback;

  const clampY = (n: number | undefined, fallback = 260) =>
    n !== undefined && Number.isFinite(n)
      ? Math.max(12, Math.min(DIAGRAM_VIEWBOX_HEIGHT - 12, n))
      : fallback;

  // Detect small Cartesian math coordinates (e.g. [-10, 10]) and affine-rescale into 800x520
  const rawXs: number[] = [];
  const rawYs: number[] = [];
  for (const item of candidate.steps.slice(0, 60)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    for (const xKey of ['x1', 'x2', 'cx', 'x', 'startX', 'endX']) {
      const n = toFiniteNum(obj[xKey]);
      if (n !== undefined) rawXs.push(n);
    }
    for (const yKey of ['y1', 'y2', 'cy', 'y', 'startY', 'endY']) {
      const n = toFiniteNum(obj[yKey]);
      if (n !== undefined) rawYs.push(n);
    }
    if (Array.isArray(obj.points)) {
      for (const p of obj.points) {
        if (Array.isArray(p) && p.length >= 2) {
          const px = toFiniteNum(p[0]);
          const py = toFiniteNum(p[1]);
          if (px !== undefined) rawXs.push(px);
          if (py !== undefined) rawYs.push(py);
        } else if (p && typeof p === 'object') {
          const pt = p as { x?: unknown; y?: unknown };
          const px = toFiniteNum(pt.x);
          const py = toFiniteNum(pt.y);
          if (px !== undefined) rawXs.push(px);
          if (py !== undefined) rawYs.push(py);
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

  const mapX = (rawVal: unknown, fallback = 400) => {
    const n = toFiniteNum(rawVal);
    if (n === undefined) return fallback;
    if (!needsCartesianRescale) return clampX(n, fallback);
    return clampX(96 + ((n - minX) / spanX) * 608, fallback);
  };

  const mapY = (rawVal: unknown, fallback = 260) => {
    const n = toFiniteNum(rawVal);
    if (n === undefined) return fallback;
    if (!needsCartesianRescale) return clampY(n, fallback);
    // Flip mathematical +Y upward
    return clampY(444 - ((n - minY) / spanY) * 372, fallback);
  };

  const steps: DiagramStep[] = [];
  for (let i = 0; i < Math.min(60, candidate.steps.length); i++) {
    const s = candidate.steps[i] as Record<string, unknown>;
    if (!s || typeof s !== 'object') continue;
    const rawKindToken = s.kind ?? s.type ?? s.shape;
    const resolvedKind = resolveDiagramKind(rawKindToken);
    if (!resolvedKind) continue;

    const rawLabelText = s.label ?? s.text ?? s.content ?? s.value;
    const strokeW = toFiniteNum(s.strokeWidth);

    const step: DiagramStep = {
      id:
        typeof s.id === 'string' && s.id.trim()
          ? s.id.trim().slice(0, 48)
          : `step-${i + 1}`,
      kind: resolvedKind,
      color: typeof s.color === 'string' ? s.color.slice(0, 32) : undefined,
      fill: typeof s.fill === 'string' ? s.fill.slice(0, 40) : undefined,
      dashed: Boolean(s.dashed),
      strokeWidth:
        strokeW !== undefined ? Math.max(1, Math.min(10, strokeW)) : 2.5,
      label: typeof rawLabelText === 'string' ? rawLabelText.slice(0, 80) : undefined,
    };

    if (resolvedKind === 'line' || resolvedKind === 'arrow') {
      step.x1 = mapX(s.x1 ?? s.startX ?? s.x, 100);
      step.y1 = mapY(s.y1 ?? s.startY ?? s.y, 260);
      step.x2 = mapX(s.x2 ?? s.endX, 460);
      step.y2 = mapY(s.y2 ?? s.endY, 260);
    } else if (resolvedKind === 'circle') {
      step.cx = mapX(s.cx ?? s.x, 400);
      step.cy = mapY(s.cy ?? s.y, 260);
      const isPointToken =
        typeof rawKindToken === 'string' &&
        /^(dot|point)$/i.test(rawKindToken.trim());
      const rawRVal = toFiniteNum(s.r ?? s.radius);
      const rawR =
        rawRVal !== undefined
          ? needsCartesianRescale && rawRVal < 5
            ? Math.max(6, (rawRVal / spanX) * 608)
            : rawRVal
          : isPointToken
            ? 6
            : 40;
      step.r = Math.max(3, Math.min(240, rawR));
    } else if (resolvedKind === 'ellipse') {
      step.cx = mapX(s.cx ?? s.x, 400);
      step.cy = mapY(s.cy ?? s.y, 260);
      const rxVal = toFiniteNum(s.rx ?? s.radiusX);
      const ryVal = toFiniteNum(s.ry ?? s.radiusY);
      const rotVal = toFiniteNum(s.rotation);
      step.rx =
        rxVal !== undefined
          ? Math.max(4, Math.min(340, needsCartesianRescale && rxVal < 10 ? (rxVal / spanX) * 608 : rxVal))
          : 60;
      step.ry =
        ryVal !== undefined
          ? Math.max(4, Math.min(240, needsCartesianRescale && ryVal < 10 ? (ryVal / spanY) * 372 : ryVal))
          : 36;
      if (rotVal !== undefined) {
        step.rotation = Math.max(-360, Math.min(360, rotVal));
      }
    } else if (resolvedKind === 'rect') {
      step.x1 = mapX(s.x1 ?? s.x, 160);
      step.y1 = mapY(s.y1 ?? s.y, 140);
      const wVal = toFiniteNum(s.w ?? s.width);
      const hVal = toFiniteNum(s.h ?? s.height);
      step.w =
        wVal !== undefined
          ? Math.max(6, Math.min(760, needsCartesianRescale && wVal <= 20 ? (wVal / spanX) * 608 : wVal))
          : 120;
      step.h =
        hVal !== undefined
          ? Math.max(6, Math.min(480, needsCartesianRescale && hVal <= 20 ? (hVal / spanY) * 372 : hVal))
          : 80;
    } else if (resolvedKind === 'arc') {
      step.cx = mapX(s.cx ?? s.x, 400);
      step.cy = mapY(s.cy ?? s.y, 260);
      const arcR = toFiniteNum(s.r ?? s.radius);
      step.r = arcR !== undefined ? Math.max(8, Math.min(220, arcR)) : 60;
      step.startAngle = toFiniteNum(s.startAngle) ?? 0;
      step.endAngle = toFiniteNum(s.endAngle) ?? 90;
    } else if (resolvedKind === 'curve' || resolvedKind === 'polygon') {
      // If AI put an SVG path inside a curve step, promote safely to path
      if (resolvedKind === 'curve' && !Array.isArray(s.points) && typeof s.d === 'string') {
        const promotedD = sanitizeSvgPathData(s.d);
        if (!promotedD) continue;
        step.kind = 'path';
        step.d = promotedD;
      } else {
        const pts: Array<{ x: number; y: number }> = [];
        if (Array.isArray(s.points)) {
          for (const p of s.points.slice(0, 48)) {
            if (Array.isArray(p) && p.length >= 2) {
              const px = toFiniteNum(p[0]);
              const py = toFiniteNum(p[1]);
              if (px !== undefined && py !== undefined) {
                pts.push({ x: mapX(px), y: mapY(py) });
              }
            } else if (p && typeof p === 'object') {
              const pt = p as { x?: unknown; y?: unknown };
              const px = toFiniteNum(pt.x);
              const py = toFiniteNum(pt.y);
              if (px !== undefined && py !== undefined) {
                pts.push({ x: mapX(px), y: mapY(py) });
              }
            }
          }
        }
        if (pts.length < 2) continue;
        step.points = pts;
      }
    } else if (resolvedKind === 'path') {
      const safeD = sanitizeSvgPathData(s.d);
      if (!safeD) continue;
      step.d = safeD;
      const x1Val = toFiniteNum(s.x1 ?? s.x);
      const y1Val = toFiniteNum(s.y1 ?? s.y);
      if (x1Val !== undefined) step.x1 = mapX(x1Val);
      if (y1Val !== undefined) step.y1 = mapY(y1Val);
    } else if (resolvedKind === 'text') {
      step.x1 = mapX(s.x1 ?? s.x ?? s.cx, 400);
      step.y1 = mapY(s.y1 ?? s.y ?? s.cy, 260);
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
  newtonForces: {
    title: 'Free-Body Force Diagram & Newton’s Second Law (F = ma)',
    subject: 'Physics',
    caption: 'Horizontal applied push F overcoming opposing kinetic friction f while Weight mg balances Normal Force N.',
    steps: [
      { id: 'floor', kind: 'rect', x1: 72, y1: 368, w: 656, h: 16, color: '#94A3B8', fill: 'rgba(148, 163, 184, 0.16)' },
      { id: 'box', kind: 'rect', x1: 310, y1: 238, w: 150, h: 130, color: '#171717', fill: 'rgba(37, 99, 235, 0.10)', strokeWidth: 3, label: 'Mass m' },
      { id: 'normal', kind: 'arrow', x1: 385, y1: 238, x2: 385, y2: 108, color: '#059669', strokeWidth: 3, label: 'Normal Force (N)' },
      { id: 'weight', kind: 'arrow', x1: 385, y1: 368, x2: 385, y2: 472, color: '#7C3AED', strokeWidth: 3, label: 'Weight (W = mg)' },
      { id: 'applied', kind: 'arrow', x1: 460, y1: 302, x2: 642, y2: 302, color: '#2563EB', strokeWidth: 3.5, label: 'Applied Force F' },
      { id: 'friction', kind: 'arrow', x1: 310, y1: 336, x2: 175, y2: 336, color: '#DC2626', strokeWidth: 2.5, label: 'Friction (f)' },
      { id: 'accel', kind: 'arrow', x1: 330, y1: 186, x2: 520, y2: 186, color: '#D97706', dashed: true, strokeWidth: 2.5, label: 'Acceleration a = F_net / m' },
      { id: 'law-eq', kind: 'text', x1: 88, y1: 86, label: 'ΣF_x = F − f = m·a', color: '#2563EB' },
    ],
  },
  enzymeLockKey: {
    title: 'Enzyme Catalysis: Lock-and-Key Active Site Model',
    subject: 'Biology',
    caption: 'Complementary substrate binds specifically into the enzyme active site to form an enzyme-substrate complex, releasing products unchanged.',
    steps: [
      { id: 'enzyme-body', kind: 'path', d: 'M 110 220 C 110 140 240 140 240 210 L 195 210 L 195 270 L 240 270 C 240 340 110 340 110 220 Z', color: '#059669', fill: 'rgba(5, 150, 105, 0.14)', strokeWidth: 3 },
      { id: 'substrate', kind: 'polygon', points: [{ x: 280, y: 205 }, { x: 345, y: 205 }, { x: 345, y: 275 }, { x: 280, y: 275 }, { x: 262, y: 240 }], color: '#2563EB', fill: 'rgba(37, 99, 235, 0.18)', label: 'Substrate' },
      { id: 'arrow-1', kind: 'arrow', x1: 365, y1: 240, x2: 425, y2: 240, color: '#171717', strokeWidth: 2.5, label: 'Bind' },
      { id: 'complex-enz', kind: 'path', d: 'M 445 220 C 445 140 575 140 575 210 L 530 210 L 530 270 L 575 270 C 575 340 445 340 445 220 Z', color: '#059669', fill: 'rgba(5, 150, 105, 0.14)', strokeWidth: 3 },
      { id: 'complex-sub', kind: 'rect', x1: 530, y1: 210, w: 62, h: 60, color: '#2563EB', fill: 'rgba(37, 99, 235, 0.24)', label: 'Complex' },
      { id: 'arrow-2', kind: 'arrow', x1: 540, y1: 325, x2: 540, y2: 392, color: '#D97706', strokeWidth: 2.5, label: 'Products Released' },
      { id: 'prod-1', kind: 'circle', cx: 486, cy: 432, r: 24, color: '#DC2626', fill: 'rgba(220, 38, 38, 0.18)', label: 'P₁' },
      { id: 'prod-2', kind: 'circle', cx: 590, cy: 432, r: 24, color: '#D97706', fill: 'rgba(217, 119, 6, 0.18)', label: 'P₂' },
      { id: 'lbl-site', kind: 'text', x1: 122, y1: 372, label: 'Active Site (Specific Fit)', color: '#059669' },
      { id: 'lbl-unchanged', kind: 'text', x1: 122, y1: 420, label: 'Enzyme stays unchanged after reaction', color: '#171717' },
    ],
  },
  electricCircuit: {
    title: 'Ohm’s Law Series Circuit (V = I·R)',
    subject: 'Physics',
    caption: 'Closed DC loop showing Battery EMF source, Ammeter in series, Resistor R, and Voltmeter connected in parallel.',
    steps: [
      { id: 'wire-loop', kind: 'rect', x1: 160, y1: 130, w: 480, h: 240, color: '#171717', strokeWidth: 3 },
      { id: 'battery', kind: 'rect', x1: 136, y1: 222, w: 48, h: 56, color: '#DC2626', fill: '#FFFFFF', label: 'Cell (V)' },
      { id: 'ammeter', kind: 'circle', cx: 400, cy: 130, r: 26, color: '#2563EB', fill: '#FFFFFF', label: 'A' },
      { id: 'resistor', kind: 'rect', x1: 335, y1: 350, w: 130, h: 40, color: '#059669', fill: '#FFFFFF', label: 'Resistor R' },
      { id: 'volt-wire-l', kind: 'line', x1: 310, y1: 370, x2: 310, y2: 452, color: '#7C3AED', strokeWidth: 2 },
      { id: 'volt-wire-r', kind: 'line', x1: 490, y1: 370, x2: 490, y2: 452, color: '#7C3AED', strokeWidth: 2 },
      { id: 'volt-wire-b', kind: 'line', x1: 310, y1: 452, x2: 490, y2: 452, color: '#7C3AED', strokeWidth: 2 },
      { id: 'voltmeter', kind: 'circle', cx: 400, cy: 452, r: 24, color: '#7C3AED', fill: '#FFFFFF', label: 'V' },
      { id: 'curr-top', kind: 'arrow', x1: 240, y1: 110, x2: 325, y2: 110, color: '#2563EB', strokeWidth: 2.5, label: 'Current I' },
      { id: 'eq-ohm', kind: 'text', x1: 292, y1: 72, label: 'V = I × R  (Current same everywhere in series)', color: '#2563EB' },
    ],
  },
  waveTransverse: {
    title: 'Transverse Wave Profile (v = f·λ)',
    subject: 'Physics',
    caption: 'Sinusoidal transverse wave showing equilibrium axis, Crest, Trough, Amplitude A, and Wavelength λ.',
    steps: [
      { id: 'eq-line', kind: 'arrow', x1: 76, y1: 260, x2: 736, y2: 260, color: '#94A3B8', dashed: true, strokeWidth: 2, label: 'Direction of Travel' },
      { id: 'disp-axis', kind: 'arrow', x1: 96, y1: 430, x2: 96, y2: 88, color: '#171717', strokeWidth: 2, label: 'Displacement' },
      {
        id: 'sine-wave',
        kind: 'curve',
        points: [
          { x: 96, y: 260 },
          { x: 170, y: 120 },
          { x: 244, y: 260 },
          { x: 318, y: 400 },
          { x: 392, y: 260 },
          { x: 466, y: 120 },
          { x: 540, y: 260 },
          { x: 614, y: 400 },
          { x: 688, y: 260 },
        ],
        color: '#2563EB',
        strokeWidth: 3.5,
      },
      { id: 'amp', kind: 'arrow', x1: 170, y1: 260, x2: 170, y2: 122, color: '#059669', strokeWidth: 2.5, label: 'Amplitude (A)' },
      { id: 'lambda', kind: 'arrow', x1: 170, y1: 98, x2: 466, y2: 98, color: '#DC2626', strokeWidth: 2.5, label: 'Wavelength (λ)' },
      { id: 'crest', kind: 'text', x1: 446, y1: 108, label: 'Crest', color: '#2563EB' },
      { id: 'trough', kind: 'text', x1: 298, y1: 428, label: 'Trough', color: '#2563EB' },
    ],
  },
  rightTriangleTrig: {
    title: 'Right-Angled Trigonometry & Pythagoras Theorem',
    subject: 'Mathematics',
    caption: 'Right triangle showing Hypotenuse (c), Opposite (a), Adjacent (b), angle θ, and SOH-CAH-TOA ratios.',
    steps: [
      { id: 'tri', kind: 'polygon', points: [{ x: 180, y: 400 }, { x: 580, y: 400 }, { x: 580, y: 140 }], color: '#2563EB', fill: 'rgba(37, 99, 235, 0.08)', strokeWidth: 3.5 },
      { id: 'right-sq', kind: 'rect', x1: 552, y1: 372, w: 28, h: 28, color: '#171717', strokeWidth: 2 },
      { id: 'theta-arc', kind: 'arc', cx: 180, cy: 400, r: 62, startAngle: -34, endAngle: 0, color: '#059669', label: 'θ' },
      { id: 'lbl-hyp', kind: 'text', x1: 300, y1: 240, label: 'Hypotenuse (c)', color: '#2563EB' },
      { id: 'lbl-opp', kind: 'text', x1: 594, y1: 274, label: 'Opposite (a)', color: '#DC2626' },
      { id: 'lbl-adj', kind: 'text', x1: 335, y1: 434, label: 'Adjacent (b)', color: '#059669' },
      { id: 'lbl-pyth', kind: 'text', x1: 96, y1: 96, label: 'a² + b² = c²   |   sin θ = a/c   |   cos θ = b/c   |   tan θ = a/b', color: '#171717' },
    ],
  },
  supplyDemand: {
    title: 'Market Equilibrium: Supply & Demand Curves',
    subject: 'Economics',
    caption: 'Demand D slopes downward and Supply S slopes upward, intersecting at equilibrium price P* and quantity Q*.',
    steps: [
      { id: 'p-axis', kind: 'arrow', x1: 120, y1: 430, x2: 120, y2: 70, color: '#171717', strokeWidth: 2.5, label: 'Price (P)' },
      { id: 'q-axis', kind: 'arrow', x1: 120, y1: 430, x2: 700, y2: 430, color: '#171717', strokeWidth: 2.5, label: 'Quantity (Q)' },
      { id: 'demand', kind: 'line', x1: 165, y1: 118, x2: 615, y2: 392, color: '#DC2626', strokeWidth: 3.5, label: 'Demand (D)' },
      { id: 'supply', kind: 'line', x1: 165, y1: 392, x2: 615, y2: 118, color: '#059669', strokeWidth: 3.5, label: 'Supply (S)' },
      { id: 'eq-p', kind: 'line', x1: 120, y1: 255, x2: 390, y2: 255, color: '#2563EB', dashed: true, strokeWidth: 2, label: 'P*' },
      { id: 'eq-q', kind: 'line', x1: 390, y1: 255, x2: 390, y2: 430, color: '#2563EB', dashed: true, strokeWidth: 2, label: 'Q*' },
      { id: 'eq-pt', kind: 'circle', cx: 390, cy: 255, r: 8, color: '#2563EB', fill: '#2563EB' },
      { id: 'eq-lbl', kind: 'text', x1: 408, y1: 248, label: 'Equilibrium E (Q*, P*)', color: '#2563EB' },
    ],
  },
  bohrAtom: {
    title: 'Bohr Atomic Shell Model: Carbon-12 (2, 4)',
    subject: 'Chemistry',
    caption: 'Central nucleus (6 protons, 6 neutrons) surrounded by K (n=1, 2e⁻) and L (n=2, 4 valence e⁻) shells.',
    steps: [
      { id: 'shell-2', kind: 'circle', cx: 390, cy: 262, r: 168, color: '#64748B', dashed: true, strokeWidth: 2 },
      { id: 'shell-1', kind: 'circle', cx: 390, cy: 262, r: 96, color: '#2563EB', strokeWidth: 2 },
      { id: 'nucleus', kind: 'circle', cx: 390, cy: 262, r: 34, color: '#DC2626', fill: 'rgba(220,38,38,0.16)', strokeWidth: 3, label: '6p⁺ 6n⁰' },
      { id: 'e1', kind: 'circle', cx: 390, cy: 166, r: 8, color: '#2563EB', fill: '#2563EB' },
      { id: 'e2', kind: 'circle', cx: 390, cy: 358, r: 8, color: '#2563EB', fill: '#2563EB' },
      { id: 'e3', kind: 'circle', cx: 390, cy: 94, r: 8, color: '#D97706', fill: '#D97706' },
      { id: 'e4', kind: 'circle', cx: 558, cy: 262, r: 8, color: '#D97706', fill: '#D97706' },
      { id: 'e5', kind: 'circle', cx: 390, cy: 430, r: 8, color: '#D97706', fill: '#D97706' },
      { id: 'e6', kind: 'circle', cx: 222, cy: 262, r: 8, color: '#D97706', fill: '#D97706' },
      { id: 'lbl-k', kind: 'text', x1: 492, y1: 186, label: 'Inner K Shell (2e⁻)', color: '#2563EB' },
      { id: 'lbl-l', kind: 'text', x1: 545, y1: 118, label: 'Valence Shell L (4e⁻)', color: '#D97706' },
      { id: 'lbl-cfg', kind: 'text', x1: 86, y1: 84, label: 'Config: 2, 4  (1s² 2s² 2p²)', color: '#171717' },
    ],
  },
  concaveLensOptics: {
    title: 'Converging Convex Lens Ray Diagram (Object Beyond 2F)',
    subject: 'Physics',
    caption: 'Parallel ray refracts through principal focus F; central ray passes undeviated to form a real, inverted, diminished image.',
    steps: [
      { id: 'principal-axis', kind: 'line', x1: 68, y1: 270, x2: 736, y2: 270, color: '#64748B', dashed: true, strokeWidth: 2, label: 'Principal Axis' },
      { id: 'lens-axis', kind: 'line', x1: 400, y1: 72, x2: 400, y2: 468, color: '#94A3B8', dashed: true, strokeWidth: 1.5 },
      { id: 'lens-shape', kind: 'path', d: 'M 400 92 C 428 178 428 362 400 448 C 372 362 372 178 400 92 Z', color: '#2563EB', fill: 'rgba(37,99,235,0.14)', strokeWidth: 3 },
      { id: 'f1', kind: 'circle', cx: 290, cy: 270, r: 5, color: '#171717', fill: '#171717' },
      { id: 'f1-lbl', kind: 'text', x1: 284, y1: 294, label: 'F', color: '#171717' },
      { id: '2f1', kind: 'circle', cx: 180, cy: 270, r: 5, color: '#171717', fill: '#171717' },
      { id: '2f1-lbl', kind: 'text', x1: 170, y1: 294, label: '2F', color: '#171717' },
      { id: 'f2', kind: 'circle', cx: 510, cy: 270, r: 5, color: '#171717', fill: '#171717' },
      { id: 'f2-lbl', kind: 'text', x1: 504, y1: 294, label: 'F′', color: '#171717' },
      { id: '2f2', kind: 'circle', cx: 620, cy: 270, r: 5, color: '#171717', fill: '#171717' },
      { id: '2f2-lbl', kind: 'text', x1: 612, y1: 294, label: '2F′', color: '#171717' },
      { id: 'obj-arrow', kind: 'arrow', x1: 136, y1: 270, x2: 136, y2: 158, color: '#059669', strokeWidth: 3.5, label: 'Object' },
      { id: 'ray1-a', kind: 'arrow', x1: 136, y1: 158, x2: 400, y2: 158, color: '#DC2626', strokeWidth: 2.5 },
      { id: 'ray1-b', kind: 'arrow', x1: 400, y1: 158, x2: 590, y2: 352, color: '#DC2626', strokeWidth: 2.5, label: 'Through F′' },
      { id: 'ray2', kind: 'arrow', x1: 136, y1: 158, x2: 590, y2: 352, color: '#D97706', strokeWidth: 2.5, label: 'Optical Centre' },
      { id: 'img-arrow', kind: 'arrow', x1: 565, y1: 270, x2: 565, y2: 342, color: '#7C3AED', strokeWidth: 3.5, label: 'Real Inverted Image' },
      { id: 'lens-eq', kind: 'text', x1: 86, y1: 72, label: '1/f = 1/u + 1/v   ·   Real, Inverted, Diminished (between F′ & 2F′)', color: '#2563EB' },
    ],
  },
  leafPhotosynthesis: {
    title: 'Chloroplast: Light-Dependent Stage & Calvin Cycle',
    subject: 'Biology',
    caption: 'Solar energy splits H₂O in thylakoid membranes to yield ATP + NADPH, driving CO₂ fixation into glucose in the stroma.',
    steps: [
      { id: 'outer-mem', kind: 'ellipse', cx: 400, cy: 266, rx: 300, ry: 172, color: '#059669', fill: 'rgba(5,150,105,0.08)', strokeWidth: 3.5 },
      { id: 'inner-mem', kind: 'ellipse', cx: 400, cy: 266, rx: 282, ry: 154, color: '#10B981', dashed: true, strokeWidth: 2 },
      { id: 'grana-1', kind: 'ellipse', cx: 245, cy: 266, rx: 46, ry: 22, color: '#047857', fill: 'rgba(4,120,87,0.28)', strokeWidth: 2.5 },
      { id: 'grana-2', kind: 'ellipse', cx: 245, cy: 234, rx: 46, ry: 22, color: '#047857', fill: 'rgba(4,120,87,0.28)', strokeWidth: 2.5 },
      { id: 'grana-3', kind: 'ellipse', cx: 245, cy: 298, rx: 46, ry: 22, color: '#047857', fill: 'rgba(4,120,87,0.28)', strokeWidth: 2.5, label: 'Thylakoid' },
      { id: 'calvin-ring', kind: 'circle', cx: 530, cy: 266, r: 72, color: '#2563EB', fill: 'rgba(37,99,235,0.08)', strokeWidth: 3, label: 'Calvin Cycle' },
      { id: 'sun-in', kind: 'arrow', x1: 120, y1: 108, x2: 205, y2: 212, color: '#D97706', strokeWidth: 3, label: 'Sunlight + H₂O' },
      { id: 'atp-out', kind: 'arrow', x1: 295, y1: 244, x2: 452, y2: 244, color: '#DC2626', strokeWidth: 2.5, label: 'ATP + NADPH' },
      { id: 'adp-back', kind: 'arrow', x1: 452, y1: 290, x2: 295, y2: 290, color: '#64748B', dashed: true, strokeWidth: 2, label: 'ADP + NADP⁺' },
      { id: 'co2-in', kind: 'arrow', x1: 530, y1: 112, x2: 530, y2: 190, color: '#171717', strokeWidth: 2.5, label: 'CO₂ (Stroma)' },
      { id: 'o2-out', kind: 'arrow', x1: 245, y1: 326, x2: 245, y2: 460, color: '#059669', strokeWidth: 2.5, label: 'O₂ Released' },
      { id: 'glucose-out', kind: 'arrow', x1: 530, y1: 342, x2: 530, y2: 460, color: '#7C3AED', strokeWidth: 2.5, label: 'Glucose (C₆H₁₂O₆)' },
      { id: 'eq-photo', kind: 'text', x1: 250, y1: 72, label: '6CO₂ + 6H₂O  →  C₆H₁₂O₆ + 6O₂', color: '#047857' },
    ],
  },
  titrationSetup: {
    title: 'Volumetric Acid-Base Titration Apparatus',
    subject: 'Chemistry',
    caption: 'Burette delivers standard titrant dropwise into conical flask until indicator shows sharp endpoint colour change.',
    steps: [
      { id: 'stand-base', kind: 'rect', x1: 200, y1: 452, w: 260, h: 16, color: '#64748B', fill: 'rgba(100,116,139,0.25)' },
      { id: 'stand-rod', kind: 'line', x1: 240, y1: 76, x2: 240, y2: 452, color: '#64748B', strokeWidth: 5 },
      { id: 'clamp', kind: 'line', x1: 240, y1: 170, x2: 374, y2: 170, color: '#475569', strokeWidth: 4 },
      { id: 'burette-tube', kind: 'rect', x1: 376, y1: 68, w: 28, h: 205, color: '#2563EB', fill: 'rgba(37,99,235,0.08)', strokeWidth: 2.5 },
      { id: 'burette-meniscus', kind: 'line', x1: 378, y1: 132, x2: 402, y2: 132, color: '#2563EB', strokeWidth: 2.5 },
      { id: 'tap', kind: 'circle', cx: 390, cy: 258, r: 9, color: '#DC2626', fill: '#DC2626' },
      { id: 'flask-body', kind: 'path', d: 'M 366 320 L 414 320 L 462 436 C 466 446 458 450 448 450 L 332 450 C 322 450 314 446 318 436 Z', color: '#171717', fill: 'rgba(236,72,153,0.12)', strokeWidth: 3 },
      { id: 'drop', kind: 'circle', cx: 390, cy: 294, r: 4, color: '#2563EB', fill: '#2563EB' },
      { id: 'lbl-bur', kind: 'text', x1: 422, y1: 118, label: 'Burette (Titrant ±0.05 cm³)', color: '#2563EB' },
      { id: 'lbl-tap', kind: 'text', x1: 422, y1: 262, label: 'Stopcock (Dropwise control)', color: '#DC2626' },
      { id: 'lbl-flask', kind: 'text', x1: 472, y1: 398, label: 'Conical Flask + Indicator', color: '#171717' },
      { id: 'formula-mol', kind: 'text', x1: 72, y1: 72, label: 'n₁ / n₂ = (C₁V₁) / (C₂V₂)', color: '#2563EB' },
    ],
  },
  binaryTreeCs: {
    title: 'Binary Search Tree (BST) Traversal & Invariant',
    subject: 'Computer Science',
    caption: 'Every left descendant key < node key < right descendant key, enabling O(h) lookup and sorted in-order traversal.',
    steps: [
      { id: 'e-50-30', kind: 'line', x1: 400, y1: 118, x2: 245, y2: 222, color: '#64748B', strokeWidth: 2.5 },
      { id: 'e-50-70', kind: 'line', x1: 400, y1: 118, x2: 555, y2: 222, color: '#64748B', strokeWidth: 2.5 },
      { id: 'e-30-20', kind: 'line', x1: 245, y1: 222, x2: 155, y2: 336, color: '#64748B', strokeWidth: 2.5 },
      { id: 'e-30-40', kind: 'line', x1: 245, y1: 222, x2: 335, y2: 336, color: '#64748B', strokeWidth: 2.5 },
      { id: 'e-70-60', kind: 'line', x1: 555, y1: 222, x2: 465, y2: 336, color: '#64748B', strokeWidth: 2.5 },
      { id: 'e-70-85', kind: 'line', x1: 555, y1: 222, x2: 645, y2: 336, color: '#64748B', strokeWidth: 2.5 },
      { id: 'n-50', kind: 'circle', cx: 400, cy: 118, r: 28, color: '#2563EB', fill: 'rgba(37,99,235,0.16)', strokeWidth: 3, label: '50' },
      { id: 'n-30', kind: 'circle', cx: 245, cy: 222, r: 26, color: '#171717', fill: '#FFFFFF', strokeWidth: 2.5, label: '30' },
      { id: 'n-70', kind: 'circle', cx: 555, cy: 222, r: 26, color: '#171717', fill: '#FFFFFF', strokeWidth: 2.5, label: '70' },
      { id: 'n-20', kind: 'circle', cx: 155, cy: 336, r: 24, color: '#059669', fill: 'rgba(5,150,105,0.14)', strokeWidth: 2.5, label: '20' },
      { id: 'n-40', kind: 'circle', cx: 335, cy: 336, r: 24, color: '#059669', fill: 'rgba(5,150,105,0.14)', strokeWidth: 2.5, label: '40' },
      { id: 'n-60', kind: 'circle', cx: 465, cy: 336, r: 24, color: '#059669', fill: 'rgba(5,150,105,0.14)', strokeWidth: 2.5, label: '60' },
      { id: 'n-85', kind: 'circle', cx: 645, cy: 336, r: 24, color: '#059669', fill: 'rgba(5,150,105,0.14)', strokeWidth: 2.5, label: '85' },
      { id: 'inorder-lbl', kind: 'text', x1: 170, y1: 432, label: 'In-order (L → Root → R): 20, 30, 40, 50, 60, 70, 85', color: '#2563EB' },
    ],
  },
};

export function pickFallbackPresetForPrompt(prompt: string, subject: string): DiagramSpec | null {
  const text = `${subject} ${prompt}`.toLowerCase();
  if (/\b(heart|cardiac|ventricle|atrium|aorta|circulation|vena cava)\b/.test(text)) {
    return PRESET_DIAGRAMS.humanHeart;
  }
  if (/\b(photosynthesis|chloroplast|thylakoid|calvin cycle|chlorophyll|stroma)\b/.test(text)) {
    return PRESET_DIAGRAMS.leafPhotosynthesis;
  }
  if (/\b(enzyme|substrate|active site|lock[- ]and[- ]key|cataly[sz])\b/.test(text)) {
    return PRESET_DIAGRAMS.enzymeLockKey;
  }
  if (/\b(cell|mitochondria|nucleus|organelle|cytoplasm)\b/.test(text)) {
    return PRESET_DIAGRAMS.animalCell;
  }
  if (/\b(titration|burette|conical flask|phenolphthalein|methyl orange|endpoint)\b/.test(text)) {
    return PRESET_DIAGRAMS.titrationSetup;
  }
  if (/\b(bohr|atom|electron shell|valence shell|orbital|electron configuration)\b/.test(text)) {
    return PRESET_DIAGRAMS.bohrAtom;
  }
  if (/\b(lens|converging|diverging|focal length|refraction|ray diagram|optics)\b/.test(text)) {
    return PRESET_DIAGRAMS.concaveLensOptics;
  }
  if (/\b(quadratic|parabola|vertex|discriminant|y\s*=\s*x\^2)\b/.test(text)) {
    return PRESET_DIAGRAMS.quadraticParabola;
  }
  if (/\b(pythagor[a-z]*|trigonometr[a-z]*|soh\s*cah\s*toa|hypotenuse|sine|cosine|right(?:[- ]angle[d]?)? triangle)\b/.test(text)) {
    return PRESET_DIAGRAMS.rightTriangleTrig;
  }
  if (/\b(newton|free[- ]body|f\s*=\s*ma|friction|normal force|pushing|applied force)\b/.test(text)) {
    return PRESET_DIAGRAMS.newtonForces;
  }
  if (/\b(circuit|ohm|resistor|voltmeter|ammeter|voltage|current)\b/.test(text)) {
    return PRESET_DIAGRAMS.electricCircuit;
  }
  if (/\b(wave|wavelength|crest|trough|amplitude|frequency)\b/.test(text)) {
    return PRESET_DIAGRAMS.waveTransverse;
  }
  if (/\b(binary tree|bst|tree traversal|in-order|pre-order|post-order)\b/.test(text)) {
    return PRESET_DIAGRAMS.binaryTreeCs;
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
  if (/\b(supply|demand|equilibrium|elasticity|surplus)\b/.test(text)) {
    return PRESET_DIAGRAMS.supplyDemand;
  }
  return null;
}

/**
 * Generates an accurate Cartesian vector graph DiagramSpec for any math function expression f(x),
 * using deterministic numerical sampling (zero AI guesswork, free-tier instantaneous).
 */
export function buildMathGraphDiagram(
  rawExpr: string,
  opts?: { xMin?: number; xMax?: number; title?: string; color?: string },
): DiagramSpec | null {
  const normalizedExpr = normalizeMathExpression(rawExpr);
  if (!normalizedExpr) return null;

  const xMin = opts?.xMin ?? -6;
  const xMax = opts?.xMax ?? 6;
  if (!(xMax > xMin)) return null;

  const samples = 48;
  const rawPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    const y = evaluateSafeExpression(normalizedExpr, { x });
    if (Number.isFinite(y) && Math.abs(y) < 1e4) {
      rawPts.push({ x, y });
    }
  }
  if (rawPts.length < 4) return null;

  const ys = rawPts.map((p) => p.y);
  let yMin = Math.min(...ys, 0);
  let yMax = Math.max(...ys, 0);
  if (Math.abs(yMax - yMin) < 1e-3) {
    yMin -= 4;
    yMax += 4;
  } else {
    const pad = (yMax - yMin) * 0.14;
    yMin -= pad;
    yMax += pad;
  }

  const left = 96;
  const right = 720;
  const top = 66;
  const bottom = 454;
  const toSvgX = (x: number) => left + ((x - xMin) / (xMax - xMin)) * (right - left);
  const toSvgY = (y: number) => bottom - ((y - yMin) / (yMax - yMin)) * (bottom - top);

  const steps: DiagramStep[] = [];
  // Subtle Cartesian gridlines
  for (let gx = Math.ceil(xMin); gx <= Math.floor(xMax); gx += Math.max(1, Math.round((xMax - xMin) / 8))) {
    if (gx === 0) continue;
    const sx = toSvgX(gx);
    steps.push({
      id: `gx-${gx}`,
      kind: 'line',
      x1: sx,
      y1: top,
      x2: sx,
      y2: bottom,
      color: '#CBD5E1',
      dashed: true,
      strokeWidth: 1,
    });
  }
  const ySpan = yMax - yMin;
  const yStep = Math.max(1, Math.pow(10, Math.floor(Math.log10(ySpan / 5))));
  for (let gy = Math.ceil(yMin / yStep) * yStep; gy <= yMax; gy += yStep) {
    if (Math.abs(gy) < 1e-6) continue;
    const sy = toSvgY(gy);
    steps.push({
      id: `gy-${Math.round(gy * 100)}`,
      kind: 'line',
      x1: left,
      y1: sy,
      x2: right,
      y2: sy,
      color: '#CBD5E1',
      dashed: true,
      strokeWidth: 1,
    });
  }

  const axisY = yMin <= 0 && yMax >= 0 ? toSvgY(0) : bottom;
  const axisX = xMin <= 0 && xMax >= 0 ? toSvgX(0) : left;

  steps.push({
    id: 'x-axis',
    kind: 'arrow',
    x1: left - 16,
    y1: axisY,
    x2: right + 20,
    y2: axisY,
    color: '#171717',
    strokeWidth: 2,
    label: 'x',
  });
  steps.push({
    id: 'y-axis',
    kind: 'arrow',
    x1: axisX,
    y1: bottom + 14,
    x2: axisX,
    y2: top - 16,
    color: '#171717',
    strokeWidth: 2,
    label: 'y',
  });

  // Main sampled curve
  const svgPoints = rawPts.map((p) => ({
    x: Number(toSvgX(p.x).toFixed(1)),
    y: Number(toSvgY(p.y).toFixed(1)),
  }));
  steps.push({
    id: 'fn-curve',
    kind: 'curve',
    points: svgPoints,
    color: opts?.color || '#2563EB',
    strokeWidth: 3.5,
    label: `y = ${rawExpr.replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '').trim()}`,
  });

  // Mark y-intercept if inside domain
  if (xMin <= 0 && xMax >= 0) {
    const y0 = evaluateSafeExpression(normalizedExpr, { x: 0 });
    if (Number.isFinite(y0) && y0 >= yMin && y0 <= yMax) {
      steps.push({
        id: 'y-intercept',
        kind: 'circle',
        cx: toSvgX(0),
        cy: toSvgY(y0),
        r: 6,
        color: '#059669',
        fill: '#059669',
      });
      steps.push({
        id: 'y-int-lbl',
        kind: 'text',
        x1: Math.min(right - 70, toSvgX(0) + 12),
        y1: Math.max(top + 20, toSvgY(y0) - 8),
        label: `(0, ${Number(y0.toFixed(2))})`,
        color: '#059669',
      });
    }
  }

  // Mark approximate x-intercepts (zero crossings)
  let rootCount = 0;
  for (let i = 1; i < rawPts.length && rootCount < 3; i++) {
    const p1 = rawPts[i - 1];
    const p2 = rawPts[i];
    if ((p1.y <= 0 && p2.y >= 0) || (p1.y >= 0 && p2.y <= 0)) {
      const denom = p2.y - p1.y;
      const rx = Math.abs(denom) < 1e-6 ? p1.x : p1.x - (p1.y * (p2.x - p1.x)) / denom;
      rootCount += 1;
      steps.push({
        id: `root-${rootCount}`,
        kind: 'circle',
        cx: toSvgX(rx),
        cy: toSvgY(0),
        r: 6,
        color: '#DC2626',
        fill: '#DC2626',
      });
      steps.push({
        id: `root-lbl-${rootCount}`,
        kind: 'text',
        x1: toSvgX(rx) - 18,
        y1: Math.min(bottom + 24, toSvgY(0) + 22),
        label: `(${Number(rx.toFixed(2))}, 0)`,
        color: '#DC2626',
      });
    }
  }

  const displayExpr = rawExpr.replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '').trim();
  return {
    title: opts?.title || `Graph: y = ${displayExpr}`,
    subject: 'Mathematics',
    caption: `Cartesian plot of y = ${displayExpr} over x ∈ [${xMin}, ${xMax}] with intercepts marked.`,
    steps,
  };
}

export function tryBuildMathGraphFromPrompt(prompt: string): DiagramSpec | null {
  const wantsGraph = /\b(graph|plot|parabola|curve|sketch|draw)\b/i.test(prompt);
  if (!wantsGraph) return null;
  const eqMatch = prompt.match(/(?:y|f\s*\(\s*x\s*\))\s*=\s*([A-Za-z0-9+\-*/^().\s²³π−–]{2,48})/);
  if (eqMatch?.[1]) {
    const cleaned = eqMatch[1].replace(/[,;?!]+$/, '').trim();
    if (/x/i.test(cleaned)) {
      return buildMathGraphDiagram(cleaned);
    }
  }
  const plotAfterVerb = prompt.match(/\b(?:plot|graph)\s+([A-Za-z0-9+\-*/^().\s²³]{2,40})/i);
  if (plotAfterVerb?.[1] && /x/i.test(plotAfterVerb[1]) && !/\b(the|a|an|function)\b/i.test(plotAfterVerb[1])) {
    return buildMathGraphDiagram(plotAfterVerb[1].trim());
  }
  return null;
}

/**
 * Returns true if a diagram is mostly generic rectangular boxes connected with lines/arrows
 * (the lazy "flowchart box" pattern) with no organic curves, geometry, or scientific shapes.
 */
export function isBoxyFlowchartDiagram(spec: DiagramSpec | null): boolean {
  if (!spec || spec.steps.length === 0) return false;
  let rectCount = 0;
  let linkCount = 0;
  let richShapeCount = 0;
  for (const s of spec.steps) {
    if (s.kind === 'rect') rectCount += 1;
    else if (s.kind === 'arrow' || s.kind === 'line') linkCount += 1;
    else if (s.kind !== 'text') richShapeCount += 1;
  }
  return rectCount >= 3 && richShapeCount === 0 && linkCount >= 2;
}

/**
 * Generates a structured visual Concept Synthesis / Orbital Ring Map when an arbitrary prompt
 * explicitly asks for a visual schematic and no custom vector diagram or preset matched.
 */
export function buildConceptSchematicDiagram(params: {
  title: string;
  subject: string;
  prompt?: string;
  keywords?: Array<{ term: string; definition?: string }>;
}): DiagramSpec {
  const cleanTitle = (params.title || params.subject || 'Concept Map').slice(0, 60);
  const terms = (params.keywords ?? [])
    .map((k) => k.term.trim())
    .filter((t) => t.length >= 2)
    .slice(0, 4);

  const fallbackNodes =
    terms.length >= 2
      ? terms
      : [
          'Core Principle',
          'Key Mechanism',
          'Formula / Rule',
          'Exam Check',
        ];

  const nodePositions = [
    { cx: 185, cy: 132, color: '#2563EB', fill: 'rgba(37, 99, 235, 0.12)' },
    { cx: 615, cy: 132, color: '#059669', fill: 'rgba(5, 150, 105, 0.12)' },
    { cx: 185, cy: 386, color: '#D97706', fill: 'rgba(217, 119, 6, 0.12)' },
    { cx: 615, cy: 386, color: '#7C3AED', fill: 'rgba(124, 58, 237, 0.12)' },
  ];

  const steps: DiagramStep[] = [
    {
      id: 'orbit-guide',
      kind: 'ellipse',
      cx: 400,
      cy: 260,
      rx: 252,
      ry: 148,
      color: '#CBD5E1',
      dashed: true,
      strokeWidth: 1.8,
    },
    {
      id: 'core-hub',
      kind: 'ellipse',
      cx: 400,
      cy: 260,
      rx: 120,
      ry: 50,
      color: '#171717',
      fill: 'rgba(23, 23, 23, 0.08)',
      strokeWidth: 3,
      label: cleanTitle.slice(0, 26),
    },
  ];

  fallbackNodes.forEach((nodeLabel, idx) => {
    const pos = nodePositions[idx % nodePositions.length];
    const hubX = pos.cx < 400 ? 302 : 498;
    const hubY = pos.cy < 260 ? 228 : 292;
    const endX = pos.cx < 400 ? pos.cx + 66 : pos.cx - 66;
    const endY = pos.cy < 260 ? pos.cy + 26 : pos.cy - 26;

    steps.push({
      id: `link-${idx}`,
      kind: 'arrow',
      x1: hubX,
      y1: hubY,
      x2: endX,
      y2: endY,
      color: pos.color,
      strokeWidth: 2.2,
    });
    steps.push({
      id: `node-${idx}`,
      kind: 'ellipse',
      cx: pos.cx,
      cy: pos.cy,
      rx: 88,
      ry: 34,
      color: pos.color,
      fill: pos.fill,
      strokeWidth: 2.5,
      label: nodeLabel.slice(0, 24),
    });
  });

  steps.push({
    id: 'subject-badge',
    kind: 'text',
    x1: 312,
    y1: 472,
    label: `${params.subject} Concept Overview`,
    color: '#2563EB',
  });

  return {
    title: cleanTitle,
    subject: params.subject || 'General',
    caption: `Visual overview connecting core pillars of ${cleanTitle}.`,
    steps,
  };
}

export function isRichDiagram(spec: DiagramSpec | null): boolean {
  if (!spec || spec.steps.length < 4) return false;
  const nonTextSteps = spec.steps.filter((s) => s.kind !== 'text');
  return nonTextSteps.length >= 3;
}
