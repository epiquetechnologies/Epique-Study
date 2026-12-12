import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Circle,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  Eraser,
  FilePlus2,
  Grid,
  Highlighter,
  Layers,
  Minus,
  MousePointer,
  Pause,
  Pen,
  Play,
  Redo2,
  RotateCcw,
  Send,
  Sigma,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Triangle,
  Type as TypeIcon,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DiagramSpec, DiagramStep, ThemeMode } from '../types/study';
import {
  buildMathGraphDiagram,
  DIAGRAM_VIEWBOX_HEIGHT,
  DIAGRAM_VIEWBOX_WIDTH,
  normalizeDiagramSpec,
  PRESET_DIAGRAMS,
} from '../utils/diagramEngine';
import { saveFileCrossPlatform } from '../utils/mobileServices';

interface LiveWhiteboardProps {
  diagram: DiagramSpec | null;
  courseId: string;
  theme: ThemeMode;
  pinnedText?: string | null;
  onClearPinnedText?: () => void;
  onAskAiAboutBoard: (imageBase64: string, notePrompt: string) => void;
  initialUserSnapshot?: string | null;
  onSaveSnapshot?: (courseId: string, dataUrl: string) => void;
  onCloseBoard?: () => void;
  forceBlankNonce?: number;
}

type ToolMode =
  | 'select'
  | 'pen'
  | 'highlight'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'text'
  | 'eraser';

type GridStyle = 'dots' | 'squares' | 'lined' | 'none';

interface BoardPoint {
  x: number;
  y: number;
}

interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type BoardElement =
  | {
      id: string;
      type: 'stroke';
      points: BoardPoint[];
      color: string;
      width: number;
      highlight?: boolean;
    }
  | {
      id: string;
      type: 'line' | 'arrow';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      width: number;
    }
  | {
      id: string;
      type: 'rect';
      x1: number;
      y1: number;
      w: number;
      h: number;
      color: string;
      width: number;
      fill?: string;
    }
  | {
      id: string;
      type: 'circle';
      cx: number;
      cy: number;
      r: number;
      color: string;
      width: number;
      fill?: string;
    }
  | {
      id: string;
      type: 'triangle';
      points: [BoardPoint, BoardPoint, BoardPoint];
      color: string;
      width: number;
      fill?: string;
    }
  | {
      id: string;
      type: 'curve';
      points: BoardPoint[];
      color: string;
      width: number;
      label?: string;
      dashed?: boolean;
    }
  | {
      id: string;
      type: 'text';
      x: number;
      y: number;
      text: string;
      color: string;
      fontSize: number;
    };

interface BoardHistorySnapshot {
  elements: BoardElement[];
  hiddenStepKeys: string[];
  stepOffsets: Record<string, BoardPoint>;
  localStencil: DiagramSpec | null;
  dismissedPropKey: string | null;
  legacySnapshot: string | null;
}

interface SelectedTarget {
  kind: 'element' | 'step' | 'region';
  elementId?: string;
  stepKey?: string;
  stepIndex?: number;
  label: string;
  bounds: BoardRect;
}

const BOARD_COLORS = [
  '#111111',
  '#2563EB',
  '#059669',
  '#D97706',
  '#DC2626',
  '#7C3AED',
];

const STENCIL_GROUPS: Array<{
  category: string;
  items: Array<{ key: keyof typeof PRESET_DIAGRAMS; label: string }>;
}> = [
  {
    category: 'Mathematics',
    items: [
      { key: 'quadraticParabola', label: 'Quadratic Parabola' },
      { key: 'trigonometryTriangle', label: 'Right Triangle Trig' },
      { key: 'riemannIntegral', label: 'Calculus Integral' },
    ],
  },
  {
    category: 'Physics',
    items: [
      { key: 'projectileMotion', label: 'Projectile Vectors' },
      { key: 'newtonForceBox', label: 'Free-Body Forces' },
      { key: 'ohmsLawCircuit', label: "Ohm's Law Circuit" },
      { key: 'concaveLensOptics', label: 'Convex Lens Optics' },
      { key: 'transverseWave', label: 'Transverse Wave' },
    ],
  },
  {
    category: 'Biology & Chemistry',
    items: [
      { key: 'humanHeart', label: 'Human Heart' },
      { key: 'animalCell', label: 'Animal Cell' },
      { key: 'leafPhotosynthesis', label: 'Chloroplast Photosynthesis' },
      { key: 'enzymeLockKey', label: 'Enzyme Lock & Key' },
      { key: 'bohrAtom', label: 'Bohr Atom (Carbon)' },
      { key: 'titrationSetup', label: 'Acid-Base Titration' },
    ],
  },
  {
    category: 'CS & Economics',
    items: [
      { key: 'csBinarySearch', label: 'Binary Search' },
      { key: 'binaryTreeCs', label: 'Binary Search Tree' },
      { key: 'supplyDemand', label: 'Supply & Demand' },
    ],
  },
];

function getStepStableKey(step: DiagramStep, idx: number): string {
  return `${step.id || 's'}_${idx}`;
}

function getDiagramStepBounds(step: DiagramStep, offset?: BoardPoint): BoardRect | null {
  const dx = offset?.x ?? 0;
  const dy = offset?.y ?? 0;
  const pad = 14;
  if (
    (step.kind === 'line' || step.kind === 'arrow') &&
    step.x1 !== undefined &&
    step.y1 !== undefined &&
    step.x2 !== undefined &&
    step.y2 !== undefined
  ) {
    const x = Math.min(step.x1, step.x2) + dx - pad;
    const y = Math.min(step.y1, step.y2) + dy - pad;
    return {
      x: Math.max(4, x),
      y: Math.max(4, y),
      w: Math.max(36, Math.abs(step.x2 - step.x1) + pad * 2),
      h: Math.max(36, Math.abs(step.y2 - step.y1) + pad * 2),
    };
  }
  if (step.kind === 'circle' && step.cx !== undefined && step.cy !== undefined && step.r !== undefined) {
    const r = Math.max(12, step.r) + 10;
    return {
      x: Math.max(4, step.cx + dx - r),
      y: Math.max(4, step.cy + dy - r),
      w: r * 2,
      h: r * 2,
    };
  }
  if (
    step.kind === 'ellipse' &&
    step.cx !== undefined &&
    step.cy !== undefined &&
    step.rx !== undefined &&
    step.ry !== undefined
  ) {
    const rx = Math.max(14, step.rx) + 10;
    const ry = Math.max(14, step.ry) + 10;
    return {
      x: Math.max(4, step.cx + dx - rx),
      y: Math.max(4, step.cy + dy - ry),
      w: rx * 2,
      h: ry * 2,
    };
  }
  if (
    step.kind === 'rect' &&
    step.x1 !== undefined &&
    step.y1 !== undefined &&
    step.w !== undefined &&
    step.h !== undefined
  ) {
    return {
      x: Math.max(4, step.x1 + dx - 8),
      y: Math.max(4, step.y1 + dy - 8),
      w: Math.max(32, step.w + 16),
      h: Math.max(32, step.h + 16),
    };
  }
  if (step.kind === 'arc' && step.cx !== undefined && step.cy !== undefined && step.r !== undefined) {
    const r = Math.max(16, step.r) + 10;
    return {
      x: Math.max(4, step.cx + dx - r),
      y: Math.max(4, step.cy + dy - r),
      w: r * 2,
      h: r * 2,
    };
  }
  if ((step.kind === 'curve' || step.kind === 'polygon') && step.points && step.points.length >= 2) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of step.points) {
      minX = Math.min(minX, p.x + dx);
      minY = Math.min(minY, p.y + dy);
      maxX = Math.max(maxX, p.x + dx);
      maxY = Math.max(maxY, p.y + dy);
    }
    return {
      x: Math.max(4, minX - 12),
      y: Math.max(4, minY - 12),
      w: Math.max(36, maxX - minX + 24),
      h: Math.max(36, maxY - minY + 24),
    };
  }
  if (step.kind === 'text' && step.x1 !== undefined && step.y1 !== undefined) {
    const estW = Math.max(64, (step.label?.length || 6) * 8 + 18);
    return {
      x: Math.max(4, step.x1 + dx - 8),
      y: Math.max(4, step.y1 + dy - 20),
      w: estW,
      h: 34,
    };
  }
  if (step.kind === 'path' && step.d) {
    const nums = step.d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (Number.isFinite(nums[i]) && Number.isFinite(nums[i + 1])) {
        xs.push(nums[i] + dx);
        ys.push(nums[i + 1] + dy);
      }
    }
    if (xs.length > 0 && ys.length > 0) {
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      return {
        x: Math.max(4, minX - 12),
        y: Math.max(4, minY - 12),
        w: Math.max(40, maxX - minX + 24),
        h: Math.max(40, maxY - minY + 24),
      };
    }
  }
  return null;
}

function getElementBounds(el: BoardElement): BoardRect {
  if (el.type === 'stroke' || el.type === 'curve') {
    if (el.points.length === 0) return { x: 0, y: 0, w: 20, h: 20 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of el.points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const pad = Math.max(8, el.width + 4);
    return {
      x: minX - pad,
      y: minY - pad,
      w: Math.max(24, maxX - minX + pad * 2),
      h: Math.max(24, maxY - minY + pad * 2),
    };
  }
  if (el.type === 'line' || el.type === 'arrow') {
    const pad = 10;
    const x = Math.min(el.x1, el.x2) - pad;
    const y = Math.min(el.y1, el.y2) - pad;
    return {
      x,
      y,
      w: Math.max(24, Math.abs(el.x2 - el.x1) + pad * 2),
      h: Math.max(24, Math.abs(el.y2 - el.y1) + pad * 2),
    };
  }
  if (el.type === 'rect') {
    return {
      x: el.x1 - 6,
      y: el.y1 - 6,
      w: Math.max(20, el.w + 12),
      h: Math.max(20, el.h + 12),
    };
  }
  if (el.type === 'circle') {
    const r = Math.max(10, el.r) + 6;
    return {
      x: el.cx - r,
      y: el.cy - r,
      w: r * 2,
      h: r * 2,
    };
  }
  if (el.type === 'triangle') {
    const xs = el.points.map((p) => p.x);
    const ys = el.points.map((p) => p.y);
    const minX = Math.min(...xs) - 8;
    const minY = Math.min(...ys) - 8;
    return {
      x: minX,
      y: minY,
      w: Math.max(24, Math.max(...xs) - minX + 8),
      h: Math.max(24, Math.max(...ys) - minY + 8),
    };
  }
  if (el.type === 'text') {
    const estW = Math.max(64, el.text.length * (el.fontSize * 0.56) + 22);
    return {
      x: el.x - 6,
      y: el.y - el.fontSize - 4,
      w: Math.min(340, estW),
      h: el.fontSize + 18,
    };
  }
  return { x: 0, y: 0, w: 20, h: 20 };
}

function pointNearSegment(p: BoardPoint, a: BoardPoint, b: BoardPoint, threshold: number): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y) <= threshold;
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY) <= threshold;
}

function hitTestElement(el: BoardElement, pt: BoardPoint): boolean {
  if (el.type === 'stroke' || el.type === 'curve') {
    const thresh = el.type === 'stroke' && el.highlight ? 18 : Math.max(12, el.width + 8);
    if (el.points.length === 1) {
      return Math.hypot(pt.x - el.points[0].x, pt.y - el.points[0].y) <= thresh;
    }
    for (let i = 0; i < el.points.length - 1; i++) {
      if (pointNearSegment(pt, el.points[i], el.points[i + 1], thresh)) return true;
    }
    return false;
  }
  if (el.type === 'line' || el.type === 'arrow') {
    return pointNearSegment(pt, { x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }, 13);
  }
  if (el.type === 'rect') {
    const pad = 10;
    return (
      pt.x >= el.x1 - pad &&
      pt.x <= el.x1 + el.w + pad &&
      pt.y >= el.y1 - pad &&
      pt.y <= el.y1 + el.h + pad
    );
  }
  if (el.type === 'circle') {
    const dist = Math.hypot(pt.x - el.cx, pt.y - el.cy);
    return el.fill && el.fill !== 'none'
      ? dist <= el.r + 10
      : Math.abs(dist - el.r) <= 13 || dist <= el.r + 6;
  }
  if (el.type === 'triangle') {
    const [a, b, c] = el.points;
    if (
      pointNearSegment(pt, a, b, 12) ||
      pointNearSegment(pt, b, c, 12) ||
      pointNearSegment(pt, c, a, 12)
    ) {
      return true;
    }
    const bounds = getElementBounds(el);
    return (
      pt.x >= bounds.x &&
      pt.x <= bounds.x + bounds.w &&
      pt.y >= bounds.y &&
      pt.y <= bounds.y + bounds.h
    );
  }
  const bounds = getElementBounds(el);
  return (
    pt.x >= bounds.x &&
    pt.x <= bounds.x + bounds.w &&
    pt.y >= bounds.y &&
    pt.y <= bounds.y + bounds.h
  );
}

function translateElement(el: BoardElement, dx: number, dy: number): BoardElement {
  const clampX = (n: number) => Math.max(4, Math.min(DIAGRAM_VIEWBOX_WIDTH - 4, n));
  const clampY = (n: number) => Math.max(4, Math.min(DIAGRAM_VIEWBOX_HEIGHT - 4, n));
  if (el.type === 'stroke' || el.type === 'curve') {
    return {
      ...el,
      points: el.points.map((p) => ({ x: clampX(p.x + dx), y: clampY(p.y + dy) })),
    };
  }
  if (el.type === 'line' || el.type === 'arrow') {
    return {
      ...el,
      x1: clampX(el.x1 + dx),
      y1: clampY(el.y1 + dy),
      x2: clampX(el.x2 + dx),
      y2: clampY(el.y2 + dy),
    };
  }
  if (el.type === 'rect') {
    return {
      ...el,
      x1: clampX(el.x1 + dx),
      y1: clampY(el.y1 + dy),
    };
  }
  if (el.type === 'circle') {
    return {
      ...el,
      cx: clampX(el.cx + dx),
      cy: clampY(el.cy + dy),
    };
  }
  if (el.type === 'triangle') {
    return {
      ...el,
      points: [
        { x: clampX(el.points[0].x + dx), y: clampY(el.points[0].y + dy) },
        { x: clampX(el.points[1].x + dx), y: clampY(el.points[1].y + dy) },
        { x: clampX(el.points[2].x + dx), y: clampY(el.points[2].y + dy) },
      ],
    };
  }
  if (el.type === 'text') {
    return {
      ...el,
      x: clampX(el.x + dx),
      y: Math.max(18, Math.min(DIAGRAM_VIEWBOX_HEIGHT - 8, el.y + dy)),
    };
  }
  return el;
}

function rectsOverlap(a: BoardRect, b: BoardRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function describeArcPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startDeg));
  const y1 = cy + r * Math.sin(rad(startDeg));
  const x2 = cx + r * Math.cos(rad(endDeg));
  const y2 = cy + r * Math.sin(rad(endDeg));
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

function smoothCurvePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i].x + points[i + 1].x) / 2;
    const yc = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x} ${points[i].y}, ${xc} ${yc}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

function strokeDisplayColor(rawColor: string, theme: ThemeMode): string {
  if (theme === 'dark' && (rawColor === '#111111' || rawColor === '#171717')) {
    return '#F5F5F5';
  }
  if (theme === 'light' && rawColor.toUpperCase() === '#FFFFFF') {
    return '#111111';
  }
  return rawColor;
}

export const DiagramPreviewSvg: React.FC<{
  diagram: DiagramSpec;
  theme: ThemeMode;
  className?: string;
}> = ({ diagram, theme, className = 'w-full h-auto block' }) => {
  const safeDiagram = React.useMemo(() => normalizeDiagramSpec(diagram) ?? diagram, [diagram]);
  const previewId = React.useId().replace(/:/g, '');
  const defaultStroke = theme === 'dark' ? '#F5F5F5' : '#171717';
  const labelHalo = theme === 'dark' ? '#121215' : '#FFFFFF';

  return (
    <svg
      viewBox={`0 0 ${DIAGRAM_VIEWBOX_WIDTH} ${DIAGRAM_VIEWBOX_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      className={className}
      aria-label={`Whiteboard diagram preview: ${safeDiagram.title}`}
    >
      {safeDiagram.steps.map((step, idx) => {
        const stroke =
          step.color === '#171717' && theme === 'dark'
            ? '#F5F5F5'
            : step.color || defaultStroke;
        const width = step.strokeWidth ?? 2.5;
        const dash = step.dashed ? '6 5' : undefined;
        const textProps = {
          fill: stroke,
          fontSize: 13,
          fontWeight: 600,
          stroke: labelHalo,
          strokeWidth: 4,
          paintOrder: 'stroke' as const,
          strokeLinejoin: 'round' as const,
        };
        const key = `${step.id || idx}-${idx}`;

        if (
          step.kind === 'line' &&
          step.x1 !== undefined &&
          step.y1 !== undefined &&
          step.x2 !== undefined &&
          step.y2 !== undefined
        ) {
          return (
            <g key={key}>
              <line
                x1={step.x1}
                y1={step.y1}
                x2={step.x2}
                y2={step.y2}
                stroke={stroke}
                strokeWidth={width}
                strokeDasharray={dash}
                strokeLinecap="round"
              />
              {step.label && (
                <text x={(step.x1 + step.x2) / 2 + 8} y={(step.y1 + step.y2) / 2 + 12} {...textProps}>
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (
          step.kind === 'arrow' &&
          step.x1 !== undefined &&
          step.y1 !== undefined &&
          step.x2 !== undefined &&
          step.y2 !== undefined
        ) {
          const markerId = `${previewId}-arr-${idx}`;
          return (
            <g key={key}>
              <defs>
                <marker id={markerId} markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
                  <polygon points="0 0, 9 3.5, 0 7" fill={stroke} />
                </marker>
              </defs>
              <line
                x1={step.x1}
                y1={step.y1}
                x2={step.x2}
                y2={step.y2}
                stroke={stroke}
                strokeWidth={width}
                strokeDasharray={dash}
                strokeLinecap="round"
                markerEnd={`url(#${markerId})`}
              />
              {step.label && (
                <text x={(step.x1 + step.x2) / 2 + 6} y={(step.y1 + step.y2) / 2 - 10} {...textProps}>
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (step.kind === 'circle' && step.cx !== undefined && step.cy !== undefined && step.r !== undefined) {
          return (
            <g key={key}>
              <circle cx={step.cx} cy={step.cy} r={step.r} stroke={stroke} strokeWidth={width} fill={step.fill || 'none'} />
              {step.label && (
                <text
                  x={step.cx}
                  y={step.cy + 4}
                  textAnchor="middle"
                  fontSize={12.5}
                  fontWeight={700}
                  fill={step.fill === '#171717' ? '#FFFFFF' : stroke}
                >
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (step.kind === 'rect' && step.x1 !== undefined && step.y1 !== undefined && step.w !== undefined && step.h !== undefined) {
          return (
            <g key={key}>
              <rect x={step.x1} y={step.y1} width={step.w} height={step.h} rx={6} stroke={stroke} strokeWidth={width} fill={step.fill || 'none'} />
              {step.label && (
                <text x={step.x1 + 10} y={step.y1 + 20} {...textProps} fontSize={12}>
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (step.kind === 'arc' && step.cx !== undefined && step.cy !== undefined && step.r !== undefined) {
          const d = describeArcPath(step.cx, step.cy, step.r, step.startAngle ?? 0, step.endAngle ?? 90);
          return (
            <g key={key}>
              <path d={d} stroke={stroke} strokeWidth={width} fill="none" strokeLinecap="round" />
              {step.label && (
                <text x={step.cx + step.r * 0.7} y={step.cy - 10} {...textProps}>
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (step.kind === 'curve' && step.points && step.points.length >= 2) {
          const last = step.points[step.points.length - 1];
          return (
            <g key={key}>
              <path d={smoothCurvePath(step.points)} stroke={stroke} strokeWidth={width} strokeDasharray={dash} fill="none" strokeLinecap="round" />
              {step.label && (
                <text x={last.x - 42} y={last.y - 12} {...textProps}>
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (step.kind === 'polygon' && step.points && step.points.length >= 3) {
          const pts = step.points.map((p) => `${p.x},${p.y}`).join(' ');
          const cx = step.points.reduce((a, p) => a + p.x, 0) / step.points.length;
          const cy = step.points.reduce((a, p) => a + p.y, 0) / step.points.length;
          return (
            <g key={key}>
              <polygon points={pts} stroke={stroke} strokeWidth={width} fill={step.fill || 'rgba(37, 99, 235, 0.08)'} strokeLinejoin="round" />
              {step.label && (
                <text x={cx} y={cy} textAnchor="middle" {...textProps}>
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (step.kind === 'ellipse' && step.cx !== undefined && step.cy !== undefined && step.rx !== undefined && step.ry !== undefined) {
          return (
            <g key={key}>
              <ellipse
                cx={step.cx}
                cy={step.cy}
                rx={step.rx}
                ry={step.ry}
                transform={step.rotation ? `rotate(${step.rotation} ${step.cx} ${step.cy})` : undefined}
                stroke={stroke}
                strokeWidth={width}
                strokeDasharray={dash}
                fill={step.fill || 'none'}
              />
              {step.label && (
                <text x={step.cx} y={step.cy + 4} textAnchor="middle" {...textProps}>
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (step.kind === 'path' && step.d) {
          return (
            <g key={key}>
              <path d={step.d} stroke={stroke} strokeWidth={width} strokeDasharray={dash} fill={step.fill || 'none'} strokeLinecap="round" strokeLinejoin="round" />
              {step.label && step.x1 !== undefined && step.y1 !== undefined && (
                <text x={step.x1} y={step.y1} {...textProps}>
                  {step.label}
                </text>
              )}
            </g>
          );
        }
        if (step.kind === 'text' && step.x1 !== undefined && step.y1 !== undefined && step.label) {
          return (
            <text key={key} x={step.x1} y={step.y1} {...textProps} fontSize={13.5}>
              {step.label}
            </text>
          );
        }
        return null;
      })}
    </svg>
  );
};

export const LiveWhiteboard: React.FC<LiveWhiteboardProps> = ({
  diagram,
  courseId,
  theme,
  pinnedText,
  onClearPinnedText,
  onAskAiAboutBoard,
  initialUserSnapshot,
  onSaveSnapshot,
  onCloseBoard,
  forceBlankNonce = 0,
}) => {
  const [tool, setTool] = useState<ToolMode>('pen');
  const [inkColor, setInkColor] = useState<string>(theme === 'dark' ? '#FFFFFF' : '#111111');
  const [strokeSize, setStrokeSize] = useState<2 | 4 | 7>(2);
  const [zoom, setZoom] = useState<number>(1);
  const [gridStyle, setGridStyle] = useState<GridStyle>('dots');

  // Vector elements + editable AI diagram layer state
  const [elements, setElements] = useState<BoardElement[]>([]);
  const [draftElement, setDraftElement] = useState<BoardElement | null>(null);
  const [localStencil, setLocalStencil] = useState<DiagramSpec | null>(null);
  const [dismissedPropKey, setDismissedPropKey] = useState<string | null>(null);
  const [hiddenStepKeys, setHiddenStepKeys] = useState<string[]>([]);
  const [stepOffsets, setStepOffsets] = useState<Record<string, BoardPoint>>({});
  const [legacySnapshot, setLegacySnapshot] = useState<string | null>(initialUserSnapshot ?? null);

  const [undoStack, setUndoStack] = useState<BoardHistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<BoardHistorySnapshot[]>([]);

  // Animation playback state
  const [visibleSteps, setVisibleSteps] = useState<number>(0);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [replayNonce, setReplayNonce] = useState<number>(0);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);

  // Selection / editing state
  const [selectedTarget, setSelectedTarget] = useState<SelectedTarget | null>(null);
  const [dragSelectRect, setDragSelectRect] = useState<BoardRect | null>(null);
  const [selectionQuestion, setSelectionQuestion] = useState<string>('');
  const [askingSelection, setAskingSelection] = useState<boolean>(false);

  // Popovers & Text Editor
  const [pendingNotePos, setPendingNotePos] = useState<BoardPoint | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState<string>('');
  const [stencilsOpen, setStencilsOpen] = useState(false);
  const [grapherOpen, setGrapherOpen] = useState(false);
  const [graphExpr, setGraphExpr] = useState('x^2 - 4');
  const [graphRange, setGraphRange] = useState<number>(6);
  const [graphError, setGraphError] = useState<string | null>(null);

  const boardId = React.useId().replace(/:/g, '');
  const stageInteractionRef = useRef<HTMLDivElement>(null);
  const diagramSvgRef = useRef<SVGSVGElement>(null);
  const vectorSvgRef = useRef<SVGSVGElement>(null);
  const legacyCanvasRef = useRef<HTMLCanvasElement>(null);

  const dragModeRef = useRef<
    | null
    | { kind: 'draw-stroke'; points: BoardPoint[]; color: string; width: number; highlight: boolean }
    | { kind: 'draw-shape'; shape: 'line' | 'arrow' | 'rect' | 'circle' | 'triangle'; start: BoardPoint }
    | { kind: 'erase'; erasedIds: Set<string>; erasedSteps: Set<string>; snapshotTaken: boolean }
    | { kind: 'move-element'; elementId: string; lastPt: BoardPoint; moved: boolean }
    | { kind: 'move-step'; stepKey: string; stepIndex: number; label: string; lastPt: BoardPoint; moved: boolean }
    | { kind: 'marquee'; start: BoardPoint }
  >(null);

  const safePropDiagram = useMemo(
    () => (diagram ? normalizeDiagramSpec(diagram) ?? diagram : null),
    [diagram],
  );
  const propKey = safePropDiagram
    ? `${safePropDiagram.title}|${safePropDiagram.steps.length}|${safePropDiagram.steps[0]?.id ?? ''}`
    : null;

  const activeDiagram =
    localStencil ?? (propKey && dismissedPropKey !== propKey ? safePropDiagram : null);

  const totalSteps = activeDiagram?.steps.length ?? 0;
  const diagramFingerprint = activeDiagram
    ? `${activeDiagram.title}|${activeDiagram.steps.length}|${activeDiagram.steps[0]?.id ?? ''}`
    : 'none';

  const makeSnapshot = (): BoardHistorySnapshot => ({
    elements: elements.map((el) =>
      'points' in el
        ? { ...el, points: el.points.map((p) => ({ ...p })) } as BoardElement
        : { ...el },
    ),
    hiddenStepKeys: [...hiddenStepKeys],
    stepOffsets: Object.fromEntries(
      Object.entries(stepOffsets).map(([k, v]) => [k, { ...v }]),
    ),
    localStencil,
    dismissedPropKey,
    legacySnapshot,
  });

  const applySnapshot = (snap: BoardHistorySnapshot) => {
    setElements(snap.elements);
    setHiddenStepKeys(snap.hiddenStepKeys);
    setStepOffsets(snap.stepOffsets);
    setLocalStencil(snap.localStencil);
    setDismissedPropKey(snap.dismissedPropKey);
    setLegacySnapshot(snap.legacySnapshot);
    setSelectedTarget(null);
  };

  const pushUndoSnapshot = (customSnap?: BoardHistorySnapshot) => {
    const snap = customSnap ?? makeSnapshot();
    setUndoStack((prev) => [...prev.slice(-24), snap]);
    setRedoStack([]);
  };

  // Load legacy snapshot + vector elements when course changes
  useEffect(() => {
    setLocalStencil(null);
    setDismissedPropKey(null);
    setHiddenStepKeys([]);
    setStepOffsets({});
    setSelectedTarget(null);
    setDragSelectRect(null);
    setSelectionQuestion('');
    setUndoStack([]);
    setRedoStack([]);
    setLegacySnapshot(initialUserSnapshot ?? null);

    try {
      const savedVec = window.localStorage.getItem(`epique_board_vec_${courseId}`);
      if (savedVec) {
        const parsed = JSON.parse(savedVec) as BoardElement[];
        if (Array.isArray(parsed)) {
          setElements(parsed);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setElements([]);
  }, [courseId]);

  // Draw legacy raster snapshot onto background canvas if present
  useEffect(() => {
    const canvas = legacyCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!legacySnapshot) return;
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = legacySnapshot;
  }, [legacySnapshot]);

  // Reset dismissed override if a genuinely new prop diagram arrives
  useEffect(() => {
    if (propKey && dismissedPropKey && propKey !== dismissedPropKey) {
      setDismissedPropKey(null);
      setHiddenStepKeys([]);
      setStepOffsets({});
    }
    if (safePropDiagram) {
      setLocalStencil(null);
    }
  }, [propKey]);

  // External forced Blank Board trigger from Studio
  const prevForceBlankRef = useRef(forceBlankNonce);
  useEffect(() => {
    if (forceBlankNonce !== prevForceBlankRef.current) {
      prevForceBlankRef.current = forceBlankNonce;
      handleStartBlankBoard();
    }
  }, [forceBlankNonce]);

  useEffect(() => {
    setInkColor((prev) => {
      if (theme === 'dark' && prev === '#111111') return '#FFFFFF';
      if (theme === 'light' && prev.toUpperCase() === '#FFFFFF') return '#111111';
      return prev;
    });
  }, [theme]);

  useEffect(() => {
    if (!activeDiagram || totalSteps === 0) {
      setVisibleSteps(0);
      setIsAnimating(false);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || totalSteps <= 4) {
      setVisibleSteps(totalSteps);
      setIsAnimating(false);
      return;
    }

    setVisibleSteps(replayNonce > 0 ? 1 : Math.min(4, totalSteps));
    setIsAnimating(true);
  }, [diagramFingerprint, replayNonce, totalSteps]);

  useEffect(() => {
    if (!isAnimating || !activeDiagram || totalSteps === 0) return;
    const stepMs = speedMultiplier === 2 ? 22 : 42;
    const interval = window.setInterval(() => {
      setVisibleSteps((curr) => {
        if (curr >= totalSteps) {
          setIsAnimating(false);
          window.clearInterval(interval);
          return totalSteps;
        }
        const next = Math.min(totalSteps, curr + 1);
        if (next >= totalSteps) setIsAnimating(false);
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(interval);
  }, [isAnimating, diagramFingerprint, totalSteps, speedMultiplier, replayNonce]);

  // Convert pinned chat snippet into an editable vector text element
  useEffect(() => {
    if (!pinnedText) return;
    pushUndoSnapshot();
    const newEl: BoardElement = {
      id: `txt_${Date.now()}`,
      type: 'text',
      x: 72 + (elements.length % 3) * 165,
      y: 78 + (elements.length % 4) * 56,
      text: pinnedText.slice(0, 140),
      color: theme === 'dark' ? '#F5F5F5' : '#111111',
      fontSize: 15,
    };
    setElements((prev) => [...prev, newEl]);
    onClearPinnedText?.();
  }, [pinnedText, onClearPinnedText]);

  // Persist vector elements + raster snapshot preview safely after vector SVG renders
  const saveSnapshotTimerRef = useRef<number | null>(null);
  const persistElements = (nextElements: BoardElement[]) => {
    try {
      window.localStorage.setItem(`epique_board_vec_${courseId}`, JSON.stringify(nextElements));
    } catch {
      // ignore storage quota
    }
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(`epique_board_vec_${courseId}`, JSON.stringify(elements));
    } catch {
      // ignore
    }
    if (!onSaveSnapshot) return;
    if (saveSnapshotTimerRef.current) window.clearTimeout(saveSnapshotTimerRef.current);
    saveSnapshotTimerRef.current = window.setTimeout(() => {
      if (elements.length === 0 && !legacySnapshot) {
        onSaveSnapshot(courseId, '');
        return;
      }
      void exportCombinedPng(undefined, true).then((url) => {
        if (url) onSaveSnapshot(courseId, url);
      });
    }, 180);
    return () => {
      if (saveSnapshotTimerRef.current) window.clearTimeout(saveSnapshotTimerRef.current);
    };
  }, [elements, legacySnapshot, courseId]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const target = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [...prev.slice(-24), makeSnapshot()]);
    setUndoStack((prev) => prev.slice(0, -1));
    applySnapshot(target);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const target = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [...prev.slice(-24), makeSnapshot()]);
    setRedoStack((prev) => prev.slice(0, -1));
    applySnapshot(target);
  };

  const handleStartBlankBoard = () => {
    const hasAnything =
      elements.length > 0 ||
      Boolean(activeDiagram) ||
      Boolean(legacySnapshot) ||
      hiddenStepKeys.length > 0;
    if (hasAnything) {
      pushUndoSnapshot();
    }
    setElements([]);
    setLocalStencil(null);
    setDismissedPropKey(propKey ?? '__blank__');
    setHiddenStepKeys([]);
    setStepOffsets({});
    setLegacySnapshot(null);
    setSelectedTarget(null);
    setDragSelectRect(null);
    setPendingNotePos(null);
    setEditingTextId(null);
    setStencilsOpen(false);
    setGrapherOpen(false);
    try {
      window.localStorage.removeItem(`epique_board_vec_${courseId}`);
    } catch {
      // ignore
    }
    if (onSaveSnapshot) onSaveSnapshot(courseId, '');
  };

  const handleDeleteSelected = () => {
    if (!selectedTarget) return;
    if (selectedTarget.kind === 'element' && selectedTarget.elementId) {
      pushUndoSnapshot();
      const next = elements.filter((el) => el.id !== selectedTarget.elementId);
      setElements(next);
      setSelectedTarget(null);
      persistElements(next);
    } else if (selectedTarget.kind === 'step' && selectedTarget.stepKey) {
      pushUndoSnapshot();
      setHiddenStepKeys((prev) => [...prev, selectedTarget.stepKey!]);
      setSelectedTarget(null);
    } else if (selectedTarget.kind === 'region') {
      const bounds = selectedTarget.bounds;
      const toRemove = elements.filter((el) => rectsOverlap(getElementBounds(el), bounds));
      if (toRemove.length > 0) {
        pushUndoSnapshot();
        const ids = new Set(toRemove.map((r) => r.id));
        const next = elements.filter((el) => !ids.has(el.id));
        setElements(next);
        setSelectedTarget(null);
        persistElements(next);
      }
    }
  };

  const handleDuplicateSelected = () => {
    if (!selectedTarget || selectedTarget.kind !== 'element' || !selectedTarget.elementId) return;
    const orig = elements.find((el) => el.id === selectedTarget.elementId);
    if (!orig) return;
    pushUndoSnapshot();
    const copy = translateElement(
      { ...orig, id: `${orig.type}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` },
      24,
      24,
    );
    const next = [...elements, copy];
    setElements(next);
    setSelectedTarget({
      kind: 'element',
      elementId: copy.id,
      label: copy.type === 'text' ? copy.text : `${copy.type} copy`,
      bounds: getElementBounds(copy),
    });
    persistElements(next);
  };

  const handleRecolorSelected = (color: string) => {
    if (!selectedTarget || selectedTarget.kind !== 'element' || !selectedTarget.elementId) return;
    pushUndoSnapshot();
    const next = elements.map((el) =>
      el.id === selectedTarget.elementId ? { ...el, color } : el,
    );
    setElements(next);
    persistElements(next);
  };

  // Keyboard shortcuts: Delete, Undo, Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedTarget) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const getBoardPoint = (e: React.PointerEvent<HTMLElement>): BoardPoint => {
    const el = stageInteractionRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(DIAGRAM_VIEWBOX_WIDTH, ((e.clientX - rect.left) / rect.width) * DIAGRAM_VIEWBOX_WIDTH)),
      y: Math.max(0, Math.min(DIAGRAM_VIEWBOX_HEIGHT, ((e.clientY - rect.top) / rect.height) * DIAGRAM_VIEWBOX_HEIGHT)),
    };
  };

  const findVisibleStepHit = (pt: BoardPoint) => {
    const shownSteps = activeDiagram?.steps.slice(0, Math.max(visibleSteps, 0)) ?? [];
    const candidates: Array<{
      idx: number;
      step: DiagramStep;
      stepKey: string;
      rect: BoardRect;
      area: number;
    }> = [];
    for (let i = 0; i < shownSteps.length; i++) {
      const step = shownSteps[i];
      const stepKey = getStepStableKey(step, i);
      if (hiddenStepKeys.includes(stepKey)) continue;
      const rect = getDiagramStepBounds(step, stepOffsets[stepKey]);
      if (!rect) continue;
      const pad = 10;
      if (
        pt.x >= rect.x - pad &&
        pt.x <= rect.x + rect.w + pad &&
        pt.y >= rect.y - pad &&
        pt.y <= rect.y + rect.h + pad
      ) {
        candidates.push({ idx: i, step, stepKey, rect, area: rect.w * rect.h });
      }
    }
    candidates.sort((a, b) => a.area - b.area);
    return candidates[0] ?? null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getBoardPoint(e);

    if (tool === 'text') {
      setEditingTextId(null);
      setNoteInput('');
      setPendingNotePos(pt);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'select') {
      // 1. Check user vector elements (topmost first)
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (hitTestElement(el, pt)) {
          setSelectedTarget({
            kind: 'element',
            elementId: el.id,
            label: el.type === 'text' ? el.text : `${el.type} item`,
            bounds: getElementBounds(el),
          });
          dragModeRef.current = {
            kind: 'move-element',
            elementId: el.id,
            lastPt: pt,
            moved: false,
          };
          return;
        }
      }

      // 2. Check visible AI diagram steps
      const stepHit = findVisibleStepHit(pt);
      if (stepHit) {
        const label = stepHit.step.label?.trim()
          ? `${stepHit.step.label.trim()} (Step ${stepHit.idx + 1})`
          : `Diagram ${stepHit.step.kind} (Step ${stepHit.idx + 1})`;
        setSelectedTarget({
          kind: 'step',
          stepKey: stepHit.stepKey,
          stepIndex: stepHit.idx,
          label,
          bounds: stepHit.rect,
        });
        dragModeRef.current = {
          kind: 'move-step',
          stepKey: stepHit.stepKey,
          stepIndex: stepHit.idx,
          label,
          lastPt: pt,
          moved: false,
        };
        return;
      }

      // 3. Otherwise start marquee selection box
      setSelectedTarget(null);
      dragModeRef.current = { kind: 'marquee', start: pt };
      setDragSelectRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
      return;
    }

    if (tool === 'eraser') {
      const eraseDrag = {
        kind: 'erase' as const,
        erasedIds: new Set<string>(),
        erasedSteps: new Set<string>(),
        snapshotTaken: false,
      };
      // Hit test immediately at tap point
      for (let i = elements.length - 1; i >= 0; i--) {
        if (hitTestElement(elements[i], pt)) {
          pushUndoSnapshot();
          eraseDrag.snapshotTaken = true;
          eraseDrag.erasedIds.add(elements[i].id);
          setElements((prev) => prev.filter((item) => item.id !== elements[i].id));
          break;
        }
      }
      if (!eraseDrag.snapshotTaken) {
        const stepHit = findVisibleStepHit(pt);
        if (stepHit) {
          pushUndoSnapshot();
          eraseDrag.snapshotTaken = true;
          eraseDrag.erasedSteps.add(stepHit.stepKey);
          setHiddenStepKeys((prev) => [...prev, stepHit.stepKey]);
        }
      }
      dragModeRef.current = eraseDrag;
      return;
    }

    if (tool === 'pen' || tool === 'highlight') {
      const isHighlight = tool === 'highlight';
      const strokeColor =
        isHighlight && (inkColor === '#FFFFFF' || inkColor === '#111111')
          ? '#F59E0B'
          : inkColor;
      const strokeW = isHighlight ? 14 + strokeSize * 2 : strokeSize;
      dragModeRef.current = {
        kind: 'draw-stroke',
        points: [pt],
        color: strokeColor,
        width: strokeW,
        highlight: isHighlight,
      };
      setDraftElement({
        id: 'draft',
        type: 'stroke',
        points: [pt],
        color: strokeColor,
        width: strokeW,
        highlight: isHighlight,
      });
      return;
    }

    if (
      tool === 'line' ||
      tool === 'arrow' ||
      tool === 'rect' ||
      tool === 'circle' ||
      tool === 'triangle'
    ) {
      dragModeRef.current = { kind: 'draw-shape', shape: tool, start: pt };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragModeRef.current;
    if (!drag) return;
    const pt = getBoardPoint(e);

    if (drag.kind === 'draw-stroke') {
      const last = drag.points[drag.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.2) {
        drag.points.push(pt);
        setDraftElement({
          id: 'draft',
          type: 'stroke',
          points: [...drag.points],
          color: drag.color,
          width: drag.width,
          highlight: drag.highlight,
        });
      }
      return;
    }

    if (drag.kind === 'draw-shape') {
      const s = drag.start;
      const w = Math.max(2, strokeSize);
      if (drag.shape === 'line' || drag.shape === 'arrow') {
        setDraftElement({
          id: 'draft',
          type: drag.shape,
          x1: s.x,
          y1: s.y,
          x2: pt.x,
          y2: pt.y,
          color: inkColor,
          width: w,
        });
      } else if (drag.shape === 'rect') {
        setDraftElement({
          id: 'draft',
          type: 'rect',
          x1: Math.min(s.x, pt.x),
          y1: Math.min(s.y, pt.y),
          w: Math.abs(pt.x - s.x),
          h: Math.abs(pt.y - s.y),
          color: inkColor,
          width: w,
        });
      } else if (drag.shape === 'circle') {
        setDraftElement({
          id: 'draft',
          type: 'circle',
          cx: s.x,
          cy: s.y,
          r: Math.max(4, Math.hypot(pt.x - s.x, pt.y - s.y)),
          color: inkColor,
          width: w,
        });
      } else if (drag.shape === 'triangle') {
        const minX = Math.min(s.x, pt.x);
        const maxX = Math.max(s.x, pt.x);
        const minY = Math.min(s.y, pt.y);
        const maxY = Math.max(s.y, pt.y);
        setDraftElement({
          id: 'draft',
          type: 'triangle',
          points: [
            { x: (minX + maxX) / 2, y: minY },
            { x: maxX, y: maxY },
            { x: minX, y: maxY },
          ],
          color: inkColor,
          width: w,
        });
      }
      return;
    }

    if (drag.kind === 'erase') {
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (!drag.erasedIds.has(el.id) && hitTestElement(el, pt)) {
          if (!drag.snapshotTaken) {
            pushUndoSnapshot();
            drag.snapshotTaken = true;
          }
          drag.erasedIds.add(el.id);
          setElements((prev) => prev.filter((item) => item.id !== el.id));
        }
      }
      const stepHit = findVisibleStepHit(pt);
      if (stepHit && !drag.erasedSteps.has(stepHit.stepKey)) {
        if (!drag.snapshotTaken) {
          pushUndoSnapshot();
          drag.snapshotTaken = true;
        }
        drag.erasedSteps.add(stepHit.stepKey);
        setHiddenStepKeys((prev) => [...prev, stepHit.stepKey]);
      }
      return;
    }

    if (drag.kind === 'move-element') {
      const dx = pt.x - drag.lastPt.x;
      const dy = pt.y - drag.lastPt.y;
      if (!drag.moved && Math.hypot(dx, dy) < 2) return;
      if (!drag.moved) {
        pushUndoSnapshot();
        drag.moved = true;
      }
      drag.lastPt = pt;
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== drag.elementId) return el;
          const updated = translateElement(el, dx, dy);
          setSelectedTarget((sel) =>
            sel && sel.elementId === el.id ? { ...sel, bounds: getElementBounds(updated) } : sel,
          );
          return updated;
        }),
      );
      return;
    }

    if (drag.kind === 'move-step') {
      const dx = pt.x - drag.lastPt.x;
      const dy = pt.y - drag.lastPt.y;
      if (!drag.moved && Math.hypot(dx, dy) < 2) return;
      if (!drag.moved) {
        pushUndoSnapshot();
        drag.moved = true;
      }
      drag.lastPt = pt;
      setStepOffsets((prev) => {
        const curr = prev[drag.stepKey] ?? { x: 0, y: 0 };
        const nextOff = { x: curr.x + dx, y: curr.y + dy };
        const step = activeDiagram?.steps[drag.stepIndex];
        if (step) {
          const nextRect = getDiagramStepBounds(step, nextOff);
          if (nextRect) {
            setSelectedTarget((sel) =>
              sel && sel.stepKey === drag.stepKey ? { ...sel, bounds: nextRect } : sel,
            );
          }
        }
        return { ...prev, [drag.stepKey]: nextOff };
      });
      return;
    }

    if (drag.kind === 'marquee') {
      setDragSelectRect({
        x: Math.min(drag.start.x, pt.x),
        y: Math.min(drag.start.y, pt.y),
        w: Math.abs(pt.x - drag.start.x),
        h: Math.abs(pt.y - drag.start.y),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragModeRef.current;
    dragModeRef.current = null;
    if (!drag) return;

    const endPt = getBoardPoint(e);

    if (drag.kind === 'draw-stroke') {
      setDraftElement(null);
      if (drag.points.length >= 1) {
        pushUndoSnapshot();
        const committed: BoardElement = {
          id: `str_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'stroke',
          points: drag.points,
          color: drag.color,
          width: drag.width,
          highlight: drag.highlight,
        };
        const next = [...elements, committed];
        setElements(next);
        persistElements(next);
      }
      return;
    }

    if (drag.kind === 'draw-shape') {
      setDraftElement(null);
      const dist = Math.hypot(endPt.x - drag.start.x, endPt.y - drag.start.y);
      if (dist >= 6 && draftElement) {
        pushUndoSnapshot();
        const committed: BoardElement = {
          ...draftElement,
          id: `${draftElement.type}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        } as BoardElement;
        const next = [...elements, committed];
        setElements(next);
        persistElements(next);
      }
      return;
    }

    if (drag.kind === 'move-element') {
      if (drag.moved) persistElements(elements);
      return;
    }

    if (drag.kind === 'marquee') {
      setDragSelectRect(null);
      const dx = Math.abs(endPt.x - drag.start.x);
      const dy = Math.abs(endPt.y - drag.start.y);
      if (dx >= 14 || dy >= 14) {
        const bounds: BoardRect = {
          x: Math.max(4, Math.min(drag.start.x, endPt.x)),
          y: Math.max(4, Math.min(drag.start.y, endPt.y)),
          w: Math.max(24, dx),
          h: Math.max(24, dy),
        };
        const overlappingSteps = (activeDiagram?.steps ?? [])
          .slice(0, Math.max(visibleSteps, 0))
          .map((s, idx) => ({
            step: s,
            rect: hiddenStepKeys.includes(getStepStableKey(s, idx))
              ? null
              : getDiagramStepBounds(s, stepOffsets[getStepStableKey(s, idx)]),
          }))
          .filter((item) => item.rect && rectsOverlap(item.rect, bounds))
          .map((item) => item.step.label)
          .filter((l): l is string => Boolean(l && l.trim()));

        const summary =
          overlappingSteps.length > 0
            ? `Region: ${overlappingSteps.slice(0, 3).join(', ')}`
            : `Selected area (${Math.round(bounds.w)}×${Math.round(bounds.h)})`;
        setSelectedTarget({ kind: 'region', label: summary, bounds });
      } else {
        const half = 48;
        const bounds: BoardRect = {
          x: Math.max(4, Math.min(DIAGRAM_VIEWBOX_WIDTH - half * 2 - 4, endPt.x - half)),
          y: Math.max(4, Math.min(DIAGRAM_VIEWBOX_HEIGHT - half * 2 - 4, endPt.y - half)),
          w: half * 2,
          h: half * 2,
        };
        setSelectedTarget({
          kind: 'region',
          label: `Point near (${Math.round(endPt.x)}, ${Math.round(endPt.y)})`,
          bounds,
        });
      }
      return;
    }

    if (drag.kind === 'erase' && drag.snapshotTaken) {
      persistElements(elements);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        pushUndoSnapshot();
        const el: BoardElement = {
          id: `paste_${Date.now()}`,
          type: 'text',
          x: 84 + (elements.length % 3) * 140,
          y: 92 + (elements.length % 4) * 52,
          text: text.trim().slice(0, 140),
          color: inkColor,
          fontSize: 15,
        };
        const next = [...elements, el];
        setElements(next);
        persistElements(next);
      }
    } catch {
      // Clipboard denied
    }
  };

  const handlePlotFunction = (e: React.FormEvent) => {
    e.preventDefault();
    setGraphError(null);
    const plotted = buildMathGraphDiagram(graphExpr, {
      xMin: -graphRange,
      xMax: graphRange,
    });
    if (!plotted) {
      setGraphError('Could not parse formula. Try x^2 - 4, sin(x), 2x + 1, or exp(-x^2).');
      return;
    }

    pushUndoSnapshot();
    const newEls: BoardElement[] = [];
    const hasAxesAlready = elements.some(
      (el) => el.type === 'arrow' && Math.abs(el.x2 - el.x1) > 400,
    );
    const curveColor =
      inkColor === '#111111' || inkColor === '#FFFFFF' ? '#2563EB' : inkColor;

    for (const st of plotted.steps) {
      if (st.kind === 'curve' && st.points && st.points.length >= 2) {
        newEls.push({
          id: `plot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'curve',
          points: st.points,
          color: curveColor,
          width: 3,
          label: st.label,
        });
      } else if (!hasAxesAlready && (st.kind === 'arrow' || st.kind === 'line') && !st.dashed) {
        if (st.x1 !== undefined && st.y1 !== undefined && st.x2 !== undefined && st.y2 !== undefined) {
          newEls.push({
            id: `axis_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            type: st.kind,
            x1: st.x1,
            y1: st.y1,
            x2: st.x2,
            y2: st.y2,
            color: theme === 'dark' ? '#94A3B8' : '#334155',
            width: 2,
          });
        }
      } else if (st.kind === 'text' && st.x1 !== undefined && st.y1 !== undefined && st.label && !hasAxesAlready) {
        newEls.push({
          id: `plbl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'text',
          x: st.x1,
          y: st.y1,
          text: st.label,
          color: theme === 'dark' ? '#CBD5E1' : '#334155',
          fontSize: 12,
        });
      }
    }

    if (newEls.length === 0) {
      setGraphError('No plottable points in this domain.');
      return;
    }

    const next = [...elements, ...newEls];
    setElements(next);
    persistElements(next);
    setGrapherOpen(false);
    setTool('select');
  };

  const renderSvgDocToCanvas = async (svgEl: SVGSVGElement | null, ctx: CanvasRenderingContext2D) => {
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, DIAGRAM_VIEWBOX_WIDTH, DIAGRAM_VIEWBOX_HEIGHT);
        URL.revokeObjectURL(url);
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      img.src = url;
    });
  };

  const exportCombinedPng = async (
    highlightRect?: BoardRect,
    userElementsOnly = false,
  ): Promise<string> => {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = DIAGRAM_VIEWBOX_WIDTH;
    exportCanvas.height = DIAGRAM_VIEWBOX_HEIGHT;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return '';

    if (!userElementsOnly) {
      ctx.fillStyle = theme === 'dark' ? '#121215' : '#FFFFFF';
      ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
      await renderSvgDocToCanvas(diagramSvgRef.current, ctx);
    }

    if (legacyCanvasRef.current && legacySnapshot) {
      ctx.drawImage(legacyCanvasRef.current, 0, 0, exportCanvas.width, exportCanvas.height);
    }

    await renderSvgDocToCanvas(vectorSvgRef.current, ctx);

    if (highlightRect && !userElementsOnly) {
      ctx.save();
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
      ctx.fillRect(highlightRect.x, highlightRect.y, highlightRect.w, highlightRect.h);
      ctx.strokeRect(highlightRect.x, highlightRect.y, highlightRect.w, highlightRect.h);
      ctx.restore();
    }

    return exportCanvas.toDataURL('image/png');
  };

  const handleDownloadBoard = async () => {
    const dataUrl = await exportCombinedPng();
    if (!dataUrl) return;
    const fileName = `${(activeDiagram?.title || 'whiteboard').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.png`;
    saveFileCrossPlatform({
      fileName,
      mimeType: 'image/png',
      dataUrlOrBase64: dataUrl,
    });
  };

  const handleAskAi = async () => {
    const dataUrl = await exportCombinedPng(selectedTarget?.bounds);
    if (!dataUrl) return;
    if (selectedTarget) {
      onAskAiAboutBoard(
        dataUrl,
        `[Board Selection: ${selectedTarget.label}] Please explain this highlighted part of the whiteboard clearly.`,
      );
      return;
    }
    onAskAiAboutBoard(
      dataUrl,
      'Inspect my whiteboard sketch and annotations. Point out what is accurate, correct any misconceptions, and suggest the next visual step.',
    );
  };

  const handleAskAboutSelectedRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTarget || askingSelection) return;
    const q = selectionQuestion.trim() || `Explain "${selectedTarget.label}" on the board step-by-step.`;
    setAskingSelection(true);
    try {
      const dataUrl = await exportCombinedPng(selectedTarget.bounds);
      onAskAiAboutBoard(dataUrl, `[Board Selection: ${selectedTarget.label}] ${q}`);
      setSelectionQuestion('');
      setSelectedTarget(null);
    } finally {
      setAskingSelection(false);
    }
  };

  const defaultStroke = theme === 'dark' ? '#F5F5F5' : '#171717';
  const labelHalo = theme === 'dark' ? '#121215' : '#FFFFFF';

  const renderStep = (step: DiagramStep, idx: number) => {
    const stepKey = getStepStableKey(step, idx);
    if (hiddenStepKeys.includes(stepKey)) return null;

    const offset = stepOffsets[stepKey];
    const tx = offset?.x ?? 0;
    const ty = offset?.y ?? 0;
    const stroke =
      step.color === '#171717' && theme === 'dark' ? '#F5F5F5' : step.color || defaultStroke;
    const width = step.strokeWidth ?? 2.5;
    const dash = step.dashed ? '6 5' : undefined;

    const textLabelProps = {
      fill: stroke,
      fontSize: 13,
      fontWeight: 600,
      stroke: labelHalo,
      strokeWidth: 4.5,
      paintOrder: 'stroke' as const,
      strokeLinejoin: 'round' as const,
    };

    const wrap = (node: React.ReactNode) => (
      <g key={stepKey} transform={tx || ty ? `translate(${tx} ${ty})` : undefined}>
        {node}
      </g>
    );

    if (
      step.kind === 'line' &&
      step.x1 !== undefined &&
      step.y1 !== undefined &&
      step.x2 !== undefined &&
      step.y2 !== undefined
    ) {
      return wrap(
        <>
          <line
            x1={step.x1}
            y1={step.y1}
            x2={step.x2}
            y2={step.y2}
            stroke={stroke}
            strokeWidth={width}
            strokeDasharray={dash}
            strokeLinecap="round"
          />
          {step.label && (
            <text x={(step.x1 + step.x2) / 2 + 10} y={(step.y1 + step.y2) / 2 + 12} {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (
      step.kind === 'arrow' &&
      step.x1 !== undefined &&
      step.y1 !== undefined &&
      step.x2 !== undefined &&
      step.y2 !== undefined
    ) {
      const markerId = `${boardId}-arrow-${idx}`;
      const isVertical = Math.abs(step.x2 - step.x1) < 12;
      const labelX = isVertical ? step.x2 + 12 : (step.x1 + step.x2) / 2 + 6;
      const labelY = isVertical
        ? step.y2 < step.y1
          ? step.y2 + 6
          : (step.y1 + step.y2) / 2 + 4
        : (step.y1 + step.y2) / 2 - 12;
      return wrap(
        <>
          <defs>
            <marker id={markerId} markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
              <polygon points="0 0, 9 3.5, 0 7" fill={stroke} />
            </marker>
          </defs>
          <line
            x1={step.x1}
            y1={step.y1}
            x2={step.x2}
            y2={step.y2}
            stroke={stroke}
            strokeWidth={width}
            strokeDasharray={dash}
            strokeLinecap="round"
            markerEnd={`url(#${markerId})`}
          />
          {step.label && (
            <text x={labelX} y={labelY} {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'circle' && step.cx !== undefined && step.cy !== undefined && step.r !== undefined) {
      return wrap(
        <>
          <circle cx={step.cx} cy={step.cy} r={step.r} stroke={stroke} strokeWidth={width} fill={step.fill || 'none'} />
          {step.label && (
            <text
              x={step.cx}
              y={step.cy + 4}
              textAnchor="middle"
              fill={step.fill === '#171717' ? '#FFFFFF' : stroke}
              fontSize="13"
              fontWeight="700"
            >
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'rect' && step.x1 !== undefined && step.y1 !== undefined && step.w !== undefined && step.h !== undefined) {
      return wrap(
        <>
          <rect x={step.x1} y={step.y1} width={step.w} height={step.h} rx={6} stroke={stroke} strokeWidth={width} fill={step.fill || 'none'} />
          {step.label && (
            <text x={step.x1 + 10} y={step.y1 + 20} {...textLabelProps} fontSize={12}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'arc' && step.cx !== undefined && step.cy !== undefined && step.r !== undefined) {
      const d = describeArcPath(step.cx, step.cy, step.r, step.startAngle ?? 0, step.endAngle ?? 90);
      return wrap(
        <>
          <path d={d} stroke={stroke} strokeWidth={width} fill="none" strokeLinecap="round" />
          {step.label && (
            <text x={step.cx + step.r * 0.72} y={step.cy - 10} {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'curve' && step.points && step.points.length >= 2) {
      const d = smoothCurvePath(step.points);
      const last = step.points[step.points.length - 1];
      return wrap(
        <>
          <path d={d} stroke={stroke} strokeWidth={width} strokeDasharray={dash} fill="none" strokeLinecap="round" />
          {step.label && (
            <text x={last.x - 42} y={last.y - 12} {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'polygon' && step.points && step.points.length >= 3) {
      const pts = step.points.map((p) => `${p.x},${p.y}`).join(' ');
      const cx = step.points.reduce((a, p) => a + p.x, 0) / step.points.length;
      const cy = step.points.reduce((a, p) => a + p.y, 0) / step.points.length;
      return wrap(
        <>
          <polygon points={pts} stroke={stroke} strokeWidth={width} fill={step.fill || 'rgba(37, 99, 235, 0.08)'} strokeLinejoin="round" />
          {step.label && (
            <text x={cx} y={cy} textAnchor="middle" {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'ellipse' && step.cx !== undefined && step.cy !== undefined && step.rx !== undefined && step.ry !== undefined) {
      const transform = step.rotation ? `rotate(${step.rotation} ${step.cx} ${step.cy})` : undefined;
      return wrap(
        <>
          <ellipse
            cx={step.cx}
            cy={step.cy}
            rx={step.rx}
            ry={step.ry}
            transform={transform}
            stroke={stroke}
            strokeWidth={width}
            strokeDasharray={dash}
            fill={step.fill || 'none'}
          />
          {step.label && (
            <text x={step.cx} y={step.cy + 4} textAnchor="middle" {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'path' && step.d) {
      return wrap(
        <>
          <path d={step.d} stroke={stroke} strokeWidth={width} strokeDasharray={dash} fill={step.fill || 'none'} strokeLinecap="round" strokeLinejoin="round" />
          {step.label && step.x1 !== undefined && step.y1 !== undefined && (
            <text x={step.x1} y={step.y1} {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'text' && step.x1 !== undefined && step.y1 !== undefined && step.label) {
      return wrap(
        <text x={step.x1} y={step.y1} {...textLabelProps} fontSize={13.5}>
          {step.label}
        </text>,
      );
    }

    return null;
  };

  const renderVectorElement = (el: BoardElement, idx: number) => {
    const color = strokeDisplayColor(el.color, theme);
    if (el.type === 'stroke') {
      const d =
        el.points.length === 1
          ? `M ${el.points[0].x} ${el.points[0].y} L ${el.points[0].x + 0.1} ${el.points[0].y + 0.1}`
          : smoothCurvePath(el.points);
      return (
        <path
          key={el.id}
          d={d}
          stroke={color}
          strokeWidth={el.width}
          strokeOpacity={el.highlight ? 0.3 : 1}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    }
    if (el.type === 'line') {
      return (
        <line
          key={el.id}
          x1={el.x1}
          y1={el.y1}
          x2={el.x2}
          y2={el.y2}
          stroke={color}
          strokeWidth={el.width}
          strokeLinecap="round"
        />
      );
    }
    if (el.type === 'arrow') {
      const markerId = `${boardId}-usr-arr-${idx}-${el.id}`;
      return (
        <g key={el.id}>
          <defs>
            <marker id={markerId} markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
              <polygon points="0 0, 9 3.5, 0 7" fill={color} />
            </marker>
          </defs>
          <line
            x1={el.x1}
            y1={el.y1}
            x2={el.x2}
            y2={el.y2}
            stroke={color}
            strokeWidth={el.width}
            strokeLinecap="round"
            markerEnd={`url(#${markerId})`}
          />
        </g>
      );
    }
    if (el.type === 'rect') {
      return (
        <rect
          key={el.id}
          x={el.x1}
          y={el.y1}
          width={el.w}
          height={el.h}
          rx={6}
          stroke={color}
          strokeWidth={el.width}
          fill={el.fill || 'none'}
        />
      );
    }
    if (el.type === 'circle') {
      return (
        <circle
          key={el.id}
          cx={el.cx}
          cy={el.cy}
          r={el.r}
          stroke={color}
          strokeWidth={el.width}
          fill={el.fill || 'none'}
        />
      );
    }
    if (el.type === 'triangle') {
      const pts = el.points.map((p) => `${p.x},${p.y}`).join(' ');
      return (
        <polygon
          key={el.id}
          points={pts}
          stroke={color}
          strokeWidth={el.width}
          fill={el.fill || 'none'}
          strokeLinejoin="round"
        />
      );
    }
    if (el.type === 'curve') {
      const last = el.points[el.points.length - 1];
      return (
        <g key={el.id}>
          <path
            d={smoothCurvePath(el.points)}
            stroke={color}
            strokeWidth={el.width}
            strokeDasharray={el.dashed ? '6 5' : undefined}
            fill="none"
            strokeLinecap="round"
          />
          {el.label && last && (
            <text
              x={Math.min(DIAGRAM_VIEWBOX_WIDTH - 90, Math.max(24, last.x - 45))}
              y={Math.max(24, last.y - 12)}
              fill={color}
              fontSize={13}
              fontWeight={700}
              stroke={labelHalo}
              strokeWidth={4}
              paintOrder="stroke"
            >
              {el.label}
            </text>
          )}
        </g>
      );
    }
    if (el.type === 'text') {
      return (
        <text
          key={el.id}
          x={el.x}
          y={el.y}
          fill={color}
          fontSize={el.fontSize}
          fontWeight={600}
          stroke={labelHalo}
          strokeWidth={4}
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          {el.text}
        </text>
      );
    }
    return null;
  };

  const gridCss = (() => {
    const lineColor = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
    const dotColor = theme === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.13)';
    if (gridStyle === 'dots') {
      return {
        backgroundImage: `radial-gradient(${dotColor} 1px, transparent 1px)`,
        backgroundSize: '20px 20px',
      };
    }
    if (gridStyle === 'squares') {
      return {
        backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
        backgroundSize: '24px 24px',
      };
    }
    if (gridStyle === 'lined') {
      return {
        backgroundImage: `linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
        backgroundSize: '100% 28px',
      };
    }
    return {};
  })();

  const isBoardEmpty =
    !activeDiagram && elements.length === 0 && !legacySnapshot && !draftElement;

  const selectedElementObj =
    selectedTarget?.kind === 'element' && selectedTarget.elementId
      ? elements.find((el) => el.id === selectedTarget.elementId) ?? null
      : null;

  return (
    <div className="flex flex-col h-full rounded-[24px] bg-white dark:bg-[#16161A] overflow-hidden shadow-[0_2px_18px_rgba(0,0,0,0.045)]">
      {/* Clean Studio Header & Board Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 bg-[#F8F8FA] dark:bg-[#1C1C22]">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white truncate">
            {activeDiagram ? activeDiagram.title : 'Blank Study Whiteboard'}
          </h3>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate font-tabular">
            {activeDiagram
              ? `${activeDiagram.subject} · Step ${Math.min(visibleSteps, totalSteps)}/${totalSteps}`
              : `${elements.length} object${elements.length === 1 ? '' : 's'} · Vector edit, shape & math plotter`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {activeDiagram && totalSteps > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (visibleSteps >= totalSteps) {
                    setReplayNonce((n) => n + 1);
                  } else {
                    setIsAnimating((p) => !p);
                  }
                }}
                aria-label={isAnimating ? 'Pause live diagram drawing' : 'Play live diagram drawing'}
                title={isAnimating ? 'Pause animation' : 'Play animation'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 shadow-xs hover:opacity-80"
              >
                {isAnimating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVisibleSteps(1);
                  setIsAnimating(true);
                  setReplayNonce((n) => n + 1);
                }}
                aria-label="Replay diagram animation from step 1"
                title="Replay diagram"
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 shadow-xs hover:opacity-80"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setVisibleSteps(totalSteps);
                  setIsAnimating(false);
                }}
                aria-label="Show full diagram immediately"
                title="Show full diagram"
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 shadow-xs hover:opacity-80"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
                aria-label="Toggle animation speed"
                className="inline-flex items-center justify-center h-8 px-2 rounded-full bg-white dark:bg-[#26262E] text-[11px] font-tabular font-semibold text-neutral-700 dark:text-neutral-200 shadow-xs"
              >
                {speedMultiplier}x
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleStartBlankBoard}
            data-testid="whiteboard-blank-btn"
            title="Start a completely blank whiteboard from scratch"
            className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 px-2.5 h-8 text-[11px] font-semibold shadow-xs hover:opacity-85 whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Blank</span>
          </button>

          {onCloseBoard && (
            <button
              type="button"
              onClick={onCloseBoard}
              aria-label="Close whiteboard"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 shadow-xs hover:opacity-80"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleAskAi}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 h-8 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ask AI
          </button>
        </div>
      </div>

      {/* Stage Area */}
      <div
        data-testid="whiteboard-stage"
        className="relative flex-1 min-h-[260px] lg:min-h-[300px] bg-white dark:bg-[#121215] overflow-hidden select-none"
        style={gridCss}
      >
        <div
          ref={stageInteractionRef}
          data-testid="whiteboard-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`absolute inset-0 origin-center transition-transform duration-150 touch-none ${
            tool === 'select'
              ? 'cursor-default'
              : tool === 'eraser'
                ? 'cursor-cell'
                : tool === 'text'
                  ? 'cursor-text'
                  : 'cursor-crosshair'
          }`}
          style={{ transform: `scale(${zoom})` }}
        >
          {/* Optional legacy saved raster PNG */}
          <canvas
            ref={legacyCanvasRef}
            width={DIAGRAM_VIEWBOX_WIDTH}
            height={DIAGRAM_VIEWBOX_HEIGHT}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* AI or Stencil Diagram Layer */}
          <svg
            ref={diagramSvgRef}
            viewBox={`0 0 ${DIAGRAM_VIEWBOX_WIDTH} ${DIAGRAM_VIEWBOX_HEIGHT}`}
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="xMidYMid meet"
          >
            {activeDiagram?.steps
              .slice(0, Math.max(visibleSteps, activeDiagram.steps.length > 0 ? 1 : 0))
              .map((step, i) => renderStep(step, i))}
          </svg>

          {/* User Vector Elements Layer */}
          <svg
            ref={vectorSvgRef}
            viewBox={`0 0 ${DIAGRAM_VIEWBOX_WIDTH} ${DIAGRAM_VIEWBOX_HEIGHT}`}
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="xMidYMid meet"
          >
            {elements.map((el, idx) => renderVectorElement(el, idx))}
            {draftElement && renderVectorElement(draftElement, elements.length)}
          </svg>

          {/* Selection / Marquee Highlight Box */}
          {(dragSelectRect || selectedTarget) && (
            <svg
              viewBox={`0 0 ${DIAGRAM_VIEWBOX_WIDTH} ${DIAGRAM_VIEWBOX_HEIGHT}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {(() => {
                const box = dragSelectRect ?? selectedTarget?.bounds;
                if (!box || (box.w < 2 && box.h < 2)) return null;
                return (
                  <rect
                    x={box.x}
                    y={box.y}
                    width={box.w}
                    height={box.h}
                    rx={8}
                    fill="rgba(37, 99, 235, 0.10)"
                    stroke="#2563EB"
                    strokeWidth={2.2}
                    strokeDasharray="6 4"
                  />
                );
              })()}
            </svg>
          )}
        </div>

        {/* Selected Element / Step Action & Ask AI Bar */}
        {selectedTarget && !pendingNotePos && (
          <div
            data-testid="board-selection-ask-bar"
            className="absolute bottom-3 left-3 right-3 flex flex-col gap-2 rounded-[20px] bg-white/95 dark:bg-[#1E1E24]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md z-20"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                Selected: {selectedTarget.label}
              </span>
              <div className="flex items-center gap-1">
                {selectedElementObj?.type === 'text' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTextId(selectedElementObj.id);
                      setNoteInput(selectedElementObj.text);
                      setPendingNotePos({ x: selectedElementObj.x, y: selectedElementObj.y });
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#2A2A34] px-2.5 py-1 font-semibold text-neutral-800 dark:text-neutral-100 hover:opacity-85"
                  >
                    <Edit3 className="w-3 h-3" />
                    Edit
                  </button>
                )}

                {selectedElementObj && (
                  <>
                    <div className="hidden sm:flex items-center gap-1 px-1">
                      {BOARD_COLORS.slice(0, 5).map((c) => {
                        const swatch = theme === 'dark' && c === '#111111' ? '#FFFFFF' : c;
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => handleRecolorSelected(swatch)}
                            aria-label={`Recolor item ${c}`}
                            className="w-4 h-4 rounded-full border border-black/15 dark:border-white/20"
                            style={{ backgroundColor: swatch }}
                          />
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={handleDuplicateSelected}
                      title="Duplicate selected item"
                      className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F6] dark:bg-[#2A2A34] px-2.5 py-1 font-semibold text-neutral-800 dark:text-neutral-100 hover:opacity-85"
                    >
                      <Copy className="w-3 h-3" />
                      Duplicate
                    </button>
                  </>
                )}

                {(selectedTarget.kind === 'element' || selectedTarget.kind === 'step') && (
                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    className="inline-flex items-center gap-1 rounded-full bg-red-600 text-white px-2.5 py-1 font-semibold hover:opacity-90"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                )}

                {selectedTarget.kind === 'region' &&
                  elements.some((el) => rectsOverlap(getElementBounds(el), selectedTarget.bounds)) && (
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="inline-flex items-center gap-1 rounded-full bg-red-600 text-white px-2.5 py-1 font-semibold hover:opacity-90"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete Items
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedTarget(null);
                    setSelectionQuestion('');
                  }}
                  aria-label="Clear board selection"
                  className="w-6 h-6 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center justify-center text-neutral-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleAskAboutSelectedRegion} className="flex items-center gap-2">
              <input
                type="text"
                value={selectionQuestion}
                onChange={(e) => setSelectionQuestion(e.target.value)}
                placeholder={`Ask tutor about ${selectedTarget.label}...`}
                className="flex-1 min-w-0 rounded-full bg-[#F4F4F6] dark:bg-[#141418] px-3 py-1.5 text-xs text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              />
              <button
                type="submit"
                disabled={askingSelection}
                className="inline-flex items-center gap-1 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-40 shrink-0"
              >
                <Send className="w-3 h-3" />
                Ask
              </button>
            </form>
          </div>
        )}

        {/* Place or Edit Vector Text Label */}
        {pendingNotePos && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = noteInput.trim().slice(0, 140);
              if (clean) {
                pushUndoSnapshot();
                if (editingTextId) {
                  const next = elements.map((el) =>
                    el.id === editingTextId && el.type === 'text' ? { ...el, text: clean } : el,
                  );
                  setElements(next);
                  persistElements(next);
                } else {
                  const newEl: BoardElement = {
                    id: `txt_${Date.now()}`,
                    type: 'text',
                    x: pendingNotePos.x,
                    y: pendingNotePos.y,
                    text: clean,
                    color: inkColor,
                    fontSize: strokeSize === 7 ? 20 : strokeSize === 4 ? 17 : 15,
                  };
                  const next = [...elements, newEl];
                  setElements(next);
                  persistElements(next);
                }
              }
              setNoteInput('');
              setPendingNotePos(null);
              setEditingTextId(null);
            }}
            className="absolute bottom-3 left-3 right-3 flex items-center gap-2 rounded-full bg-white dark:bg-[#1E1E24] px-3.5 py-1.5 shadow-xl z-20"
          >
            <input
              type="text"
              autoFocus
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Type text note or equation..."
              className="flex-1 bg-transparent text-xs text-neutral-950 dark:text-white focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1 text-xs font-semibold"
            >
              {editingTextId ? 'Update' : 'Place'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingNotePos(null);
                setEditingTextId(null);
                setNoteInput('');
              }}
              className="rounded-full px-2 py-1 text-xs text-neutral-500"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Built-in Math f(x) Plotter Popover */}
        {grapherOpen && (
          <form
            onSubmit={handlePlotFunction}
            className="absolute top-3 right-3 left-3 sm:left-auto sm:w-80 rounded-[22px] bg-white/95 dark:bg-[#1C1C22]/95 p-3.5 shadow-2xl backdrop-blur-md z-30 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-950 dark:text-white">
                Plot Equation f(x)
              </span>
              <button
                type="button"
                onClick={() => setGrapherOpen(false)}
                className="w-6 h-6 rounded-full bg-[#F4F4F6] dark:bg-[#26262E] inline-flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1.5">
              <input
                type="text"
                autoFocus
                value={graphExpr}
                onChange={(e) => setGraphExpr(e.target.value)}
                placeholder="e.g. x^2 - 4, sin(x)*2, 2x + 1"
                className="w-full rounded-xl bg-[#F4F4F6] dark:bg-[#121216] px-3 py-2 text-xs text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              />
              <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500">
                <span>Domain: [{-graphRange}, {graphRange}]</span>
                <div className="flex items-center gap-1">
                  {[4, 6, 10].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setGraphRange(r)}
                      className={`rounded-lg px-2 py-0.5 font-semibold ${
                        graphRange === r
                          ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                          : 'bg-[#F4F4F6] dark:bg-[#26262E] text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      ±{r}
                    </button>
                  ))}
                </div>
              </div>
              {graphError && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{graphError}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {['x^2 - 4', 'sin(x)*3', '2x + 1', 'x^3 - 3x'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGraphExpr(preset)}
                  className="rounded-lg bg-[#F4F4F6] dark:bg-[#26262E] px-2 py-1 text-[10px] font-medium text-neutral-700 dark:text-neutral-300"
                >
                  {preset}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] py-1.5 text-xs font-semibold hover:opacity-90"
            >
              Plot Editable Curve
            </button>
          </form>
        )}

        {/* Stencils Picker Drawer */}
        {stencilsOpen && (
          <div className="absolute inset-x-3 top-3 max-h-[75%] overflow-y-auto no-scrollbar rounded-[22px] bg-white/95 dark:bg-[#1C1C22]/95 p-3.5 shadow-2xl backdrop-blur-md z-30 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-950 dark:text-white">
                Educational Stencils & Reference Diagrams
              </span>
              <div className="flex items-center gap-1.5">
                {activeDiagram && (
                  <button
                    type="button"
                    onClick={() => {
                      pushUndoSnapshot();
                      setLocalStencil(null);
                      setDismissedPropKey(propKey ?? '__blank__');
                      setStencilsOpen(false);
                    }}
                    className="rounded-full bg-[#F4F4F6] dark:bg-[#26262E] px-2.5 py-1 text-[10px] font-semibold text-neutral-700 dark:text-neutral-200"
                  >
                    Remove Diagram
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStencilsOpen(false)}
                  className="w-6 h-6 rounded-full bg-[#F4F4F6] dark:bg-[#26262E] inline-flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STENCIL_GROUPS.map((grp) => (
                <div key={grp.category} className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                    {grp.category}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {grp.items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          pushUndoSnapshot();
                          setHiddenStepKeys([]);
                          setStepOffsets({});
                          setLocalStencil(PRESET_DIAGRAMS[item.key]);
                          setStencilsOpen(false);
                        }}
                        className="rounded-xl bg-[#F4F4F6] dark:bg-[#26262E] px-2.5 py-1 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 hover:opacity-80"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Helpful Empty Canvas Prompt — Non-blocking pointer-events */}
        {isBoardEmpty && !stencilsOpen && !grapherOpen && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
            <p className="text-xs font-medium text-neutral-400 dark:text-neutral-500 max-w-xs">
              Blank canvas ready — draw anywhere, plot an f(x) curve, or load a study stencil.
            </p>
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setGrapherOpen(true)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-80"
              >
                Plot f(x) Graph
              </button>
              <button
                type="button"
                onClick={() => setStencilsOpen(true)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-80"
              >
                Browse 16 Stencils
              </button>
            </div>
          </div>
        )}
      </div>

      {activeDiagram?.caption && (
        <div className="px-4 py-1.5 text-[11px] text-neutral-600 dark:text-neutral-400 bg-[#F8F8FA] dark:bg-[#1C1C22]">
          {activeDiagram.caption}
        </div>
      )}

      {/* Full Editable Vector Drawing Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 sm:px-3 py-2 bg-[#F8F8FA] dark:bg-[#16161A]">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'select', icon: MousePointer, label: 'Select, move, edit or delete items' },
              { id: 'pen', icon: Pen, label: 'Freehand pen' },
              { id: 'highlight', icon: Highlighter, label: 'Highlighter' },
              { id: 'line', icon: Minus, label: 'Straight line' },
              { id: 'arrow', icon: ArrowUpRight, label: 'Vector arrow' },
              { id: 'rect', icon: Square, label: 'Rectangle' },
              { id: 'circle', icon: Circle, label: 'Circle' },
              { id: 'triangle', icon: Triangle, label: 'Triangle' },
              { id: 'text', icon: TypeIcon, label: 'Text note' },
              { id: 'eraser', icon: Eraser, label: 'Tap or drag to erase individual objects' },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTool(id);
                if (id !== 'select') {
                  setSelectedTarget(null);
                  setDragSelectRect(null);
                }
              }}
              aria-label={label}
              title={label}
              className={`inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full transition-colors ${
                tool === id
                  ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}

          {/* Stroke Width */}
          <div className="flex items-center gap-0.5 mx-0.5 px-1.5 py-1 rounded-full bg-white dark:bg-[#222227]">
            {([2, 4, 7] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setStrokeSize(sz)}
                aria-label={`Stroke size ${sz}px`}
                className={`w-4 h-4 rounded-full flex items-center justify-center ${
                  strokeSize === sz ? 'bg-[#141416]/10 dark:bg-white/20' : ''
                }`}
              >
                <span
                  className="rounded-full bg-neutral-800 dark:bg-neutral-200 block"
                  style={{ width: sz + 2, height: sz + 2 }}
                />
              </button>
            ))}
          </div>

          {/* Color Palette */}
          {BOARD_COLORS.map((baseC) => {
            const c = theme === 'dark' && baseC === '#111111' ? '#FFFFFF' : baseC;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setInkColor(c);
                  if (tool === 'eraser') setTool('pen');
                }}
                aria-label={`Select ink color ${c}`}
                className={`inline-block w-4 h-4 sm:w-5 sm:h-5 rounded-full transition-transform ${
                  inkColor === c
                    ? 'scale-110 ring-2 ring-neutral-950 dark:ring-white ring-offset-1 dark:ring-offset-[#16161A]'
                    : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: c }}
              />
            );
          })}
        </div>

        {/* Right Controls: Plotter, Stencils, Grid, Zoom, Undo, Redo, Paste, Download */}
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setStencilsOpen(false);
              setGrapherOpen((v) => !v);
            }}
            aria-label="Plot math function f(x)"
            title="Plot math function f(x)"
            className={`inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full transition-colors ${
              grapherOpen
                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]'
            }`}
          >
            <Sigma className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setGrapherOpen(false);
              setStencilsOpen((v) => !v);
            }}
            aria-label="Browse educational stencils"
            title="Educational stencils"
            className={`inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full transition-colors ${
              stencilsOpen
                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              const order: GridStyle[] = ['dots', 'squares', 'lined', 'none'];
              setGridStyle((g) => order[(order.indexOf(g) + 1) % order.length]);
            }}
            aria-label={`Grid mode: ${gridStyle}`}
            title={`Grid mode: ${gridStyle} (click to cycle)`}
            className={`inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full transition-colors ${
              gridStyle !== 'none'
                ? 'bg-white dark:bg-[#222227] text-neutral-950 dark:text-white'
                : 'text-neutral-500 hover:bg-white dark:hover:bg-[#222227]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
            aria-label="Zoom out whiteboard"
            className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="hidden sm:inline text-[11px] font-tabular font-semibold text-neutral-500 dark:text-neutral-400 px-0.5">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
            aria-label="Zoom in whiteboard"
            className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handlePasteFromClipboard}
            aria-label="Paste clipboard text onto board"
            title="Paste clipboard text"
            className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227] disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
            className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227] disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (elements.length > 0 || legacySnapshot) {
                pushUndoSnapshot();
                setElements([]);
                setLegacySnapshot(null);
                setSelectedTarget(null);
                persistElements([]);
              }
            }}
            aria-label="Clear drawings"
            title="Clear drawings only"
            className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleDownloadBoard}
            aria-label="Export whiteboard PNG"
            title="Export PNG"
            className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
