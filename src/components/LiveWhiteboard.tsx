import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  Circle,
  ClipboardPaste,
  Download,
  Eraser,
  Grid,
  Highlighter,
  MousePointer,
  Pause,
  Pen,
  Play,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Type as TypeIcon,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DiagramSpec, DiagramStep, ThemeMode } from '../types/study';
import {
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
}

type ToolMode = 'select' | 'pen' | 'highlight' | 'arrow' | 'rect' | 'circle' | 'eraser' | 'text';

interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BoardSelection {
  label: string;
  bounds: BoardRect;
  stepIndex?: number;
}

interface UserNote {
  id: string;
  x: number;
  y: number;
  text: string;
}

function getDiagramStepBounds(step: DiagramStep): BoardRect | null {
  const pad = 16;
  if (
    (step.kind === 'line' || step.kind === 'arrow') &&
    step.x1 !== undefined &&
    step.y1 !== undefined &&
    step.x2 !== undefined &&
    step.y2 !== undefined
  ) {
    const x = Math.min(step.x1, step.x2) - pad;
    const y = Math.min(step.y1, step.y2) - pad;
    return {
      x: Math.max(4, x),
      y: Math.max(4, y),
      w: Math.max(36, Math.abs(step.x2 - step.x1) + pad * 2),
      h: Math.max(36, Math.abs(step.y2 - step.y1) + pad * 2),
    };
  }
  if (
    step.kind === 'circle' &&
    step.cx !== undefined &&
    step.cy !== undefined &&
    step.r !== undefined
  ) {
    const r = Math.max(12, step.r) + 10;
    return {
      x: Math.max(4, step.cx - r),
      y: Math.max(4, step.cy - r),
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
      x: Math.max(4, step.cx - rx),
      y: Math.max(4, step.cy - ry),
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
      x: Math.max(4, step.x1 - 8),
      y: Math.max(4, step.y1 - 8),
      w: Math.max(32, step.w + 16),
      h: Math.max(32, step.h + 16),
    };
  }
  if (
    step.kind === 'arc' &&
    step.cx !== undefined &&
    step.cy !== undefined &&
    step.r !== undefined
  ) {
    const r = Math.max(16, step.r) + 10;
    return {
      x: Math.max(4, step.cx - r),
      y: Math.max(4, step.cy - r),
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
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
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
      x: Math.max(4, step.x1 - 8),
      y: Math.max(4, step.y1 - 20),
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
        xs.push(nums[i]);
        ys.push(nums[i + 1]);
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
                <text x={step.cx} y={step.cy + 4} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={step.fill === '#171717' ? '#FFFFFF' : stroke}>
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
}) => {
  const [tool, setTool] = useState<ToolMode>('pen');
  const [inkColor, setInkColor] = useState<string>(theme === 'dark' ? '#FFFFFF' : '#111111');
  const [strokeSize, setStrokeSize] = useState<2 | 4 | 7>(2);
  const [zoom, setZoom] = useState<number>(1);
  const [localStencil, setLocalStencil] = useState<DiagramSpec | null>(null);
  const [visibleSteps, setVisibleSteps] = useState<number>(0);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [replayNonce, setReplayNonce] = useState<number>(0);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [notes, setNotes] = useState<UserNote[]>([]);
  const [noteInput, setNoteInput] = useState<string>('');
  const [pendingNotePos, setPendingNotePos] = useState<{ x: number; y: number } | null>(null);
  const [historyStack, setHistoryStack] = useState<ImageData[]>([]);
  const [hasUserInk, setHasUserInk] = useState(false);
  const [boardSelection, setBoardSelection] = useState<BoardSelection | null>(null);
  const [dragSelectRect, setDragSelectRect] = useState<BoardRect | null>(null);
  const [selectionQuestion, setSelectionQuestion] = useState<string>('');
  const [askingSelection, setAskingSelection] = useState<boolean>(false);

  const boardId = React.useId().replace(/:/g, '');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drawingRef = useRef(false);
  const shapeStartRef = useRef<{ x: number; y: number } | null>(null);
  const selectStartRef = useRef<{ x: number; y: number } | null>(null);
  const snapshotBeforeShapeRef = useRef<ImageData | null>(null);

  const safePropDiagram = React.useMemo(
    () => (diagram ? normalizeDiagramSpec(diagram) ?? diagram : null),
    [diagram],
  );
  const activeDiagram = safePropDiagram ?? localStencil;
  const totalSteps = activeDiagram?.steps.length ?? 0;
  const diagramFingerprint = activeDiagram
    ? `${activeDiagram.title}|${activeDiagram.steps.length}|${activeDiagram.steps[0]?.id ?? ''}`
    : 'none';

  useEffect(() => {
    setLocalStencil(null);
    setBoardSelection(null);
    setDragSelectRect(null);
    setSelectionQuestion('');
  }, [courseId, safePropDiagram]);

  useEffect(() => {
    setInkColor((prev) => {
      if (theme === 'dark' && prev === '#111111') return '#FFFFFF';
      if (theme === 'light' && prev === '#FFFFFF') return '#111111';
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

    setVisibleSteps(replayNonce > 0 ? 1 : Math.min(3, totalSteps));
    setIsAnimating(true);
  }, [diagramFingerprint, replayNonce, totalSteps]);

  useEffect(() => {
    if (!isAnimating || !activeDiagram || totalSteps === 0) return;
    const stepMs = speedMultiplier === 2 ? 25 : 45;
    const interval = window.setInterval(() => {
      setVisibleSteps((curr) => {
        if (curr >= totalSteps) {
          setIsAnimating(false);
          window.clearInterval(interval);
          return totalSteps;
        }
        const next = Math.min(totalSteps, curr + 1);
        if (next >= totalSteps) {
          setIsAnimating(false);
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(interval);
  }, [isAnimating, diagramFingerprint, totalSteps, speedMultiplier, replayNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHistoryStack([]);
    setNotes([]);
    setHasUserInk(false);

    if (initialUserSnapshot) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setHasUserInk(true);
      };
      img.src = initialUserSnapshot;
    }
  }, [courseId, initialUserSnapshot]);

  useEffect(() => {
    if (!pinnedText) return;
    setNotes((prev) => [
      ...prev,
      {
        id: `note_${Date.now()}`,
        x: 68 + (prev.length % 3) * 150,
        y: 72 + (prev.length % 4) * 60,
        text: pinnedText.slice(0, 140),
      },
    ]);
    onClearPinnedText?.();
  }, [pinnedText, onClearPinnedText]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const pushHistory = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistoryStack((prev) => [...prev.slice(-14), snap]);
  };

  const persistBoard = () => {
    const canvas = canvasRef.current;
    if (!canvas || !onSaveSnapshot) return;
    onSaveSnapshot(courseId, canvas.toDataURL('image/png'));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (tool === 'select') {
      e.currentTarget.setPointerCapture(e.pointerId);
      selectStartRef.current = pt;
      setDragSelectRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
      return;
    }
    if (tool === 'text') {
      setPendingNotePos(pt);
      return;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pushHistory();
    drawingRef.current = true;
    setHasUserInk(true);

    if (tool === 'arrow' || tool === 'rect' || tool === 'circle') {
      shapeStartRef.current = pt;
      snapshotBeforeShapeRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return;
    }

    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.lineWidth = 22;
    } else if (tool === 'highlight') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = inkColor === '#FFFFFF' || inkColor === '#111111' ? '#F59E0B' : inkColor;
      ctx.lineWidth = 14 + strokeSize * 2;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = strokeSize;
    }
  };

  const drawShapePreview = (
    ctx: CanvasRenderingContext2D,
    start: { x: number; y: number },
    end: { x: number; y: number },
  ) => {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.strokeStyle = inkColor;
    ctx.fillStyle = inkColor;
    ctx.lineWidth = Math.max(2, strokeSize);
    ctx.lineCap = 'round';

    if (tool === 'arrow') {
      const headLen = 13;
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x - headLen * Math.cos(angle - Math.PI / 6),
        end.y - headLen * Math.sin(angle - Math.PI / 6),
      );
      ctx.lineTo(
        end.x - headLen * Math.cos(angle + Math.PI / 6),
        end.y - headLen * Math.sin(angle + Math.PI / 6),
      );
      ctx.closePath();
      ctx.fill();
    } else if (tool === 'rect') {
      ctx.strokeRect(
        Math.min(start.x, end.x),
        Math.min(start.y, end.y),
        Math.abs(end.x - start.x),
        Math.abs(end.y - start.y),
      );
    } else if (tool === 'circle') {
      const r = Math.hypot(end.x - start.x, end.y - start.y);
      ctx.beginPath();
      ctx.arc(start.x, start.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'select' && selectStartRef.current) {
      const pt = getCanvasPoint(e);
      const start = selectStartRef.current;
      const x = Math.min(start.x, pt.x);
      const y = Math.min(start.y, pt.y);
      const w = Math.abs(pt.x - start.x);
      const h = Math.abs(pt.y - start.y);
      setDragSelectRect({ x, y, w, h });
      return;
    }

    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);

    if (
      (tool === 'arrow' || tool === 'rect' || tool === 'circle') &&
      shapeStartRef.current &&
      snapshotBeforeShapeRef.current
    ) {
      ctx.putImageData(snapshotBeforeShapeRef.current, 0, 0);
      drawShapePreview(ctx, shapeStartRef.current, pt);
      return;
    }

    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'select' && selectStartRef.current) {
      const endPt = getCanvasPoint(e);
      const startPt = selectStartRef.current;
      selectStartRef.current = null;
      setDragSelectRect(null);

      const dx = Math.abs(endPt.x - startPt.x);
      const dy = Math.abs(endPt.y - startPt.y);

      if (dx >= 14 || dy >= 14) {
        const bounds: BoardRect = {
          x: Math.max(4, Math.min(startPt.x, endPt.x)),
          y: Math.max(4, Math.min(startPt.y, endPt.y)),
          w: Math.max(24, dx),
          h: Math.max(24, dy),
        };
        const overlappingSteps = (activeDiagram?.steps ?? [])
          .slice(0, Math.max(visibleSteps, 0))
          .map((s) => ({ step: s, rect: getDiagramStepBounds(s) }))
          .filter(
            (item): item is { step: DiagramStep; rect: BoardRect } =>
              Boolean(item.rect) &&
              item.rect!.x < bounds.x + bounds.w &&
              item.rect!.x + item.rect!.w > bounds.x &&
              item.rect!.y < bounds.y + bounds.h &&
              item.rect!.y + item.rect!.h > bounds.y,
          )
          .map((item) => item.step.label)
          .filter((l): l is string => Boolean(l && l.trim()));

        const areaSummary =
          overlappingSteps.length > 0
            ? `Region: ${overlappingSteps.slice(0, 3).join(', ')}`
            : `Selected board area (${Math.round(bounds.w)}×${Math.round(bounds.h)})`;
        setBoardSelection({ label: areaSummary, bounds });
      } else {
        // Point tap hit-test against visible diagram steps (topmost/smallest first)
        const shownSteps = activeDiagram?.steps.slice(0, Math.max(visibleSteps, 0)) ?? [];
        const candidates: Array<{ idx: number; step: DiagramStep; rect: BoardRect; area: number }> = [];
        for (let i = 0; i < shownSteps.length; i++) {
          const rect = getDiagramStepBounds(shownSteps[i]);
          if (!rect) continue;
          const padHit = 12;
          if (
            endPt.x >= rect.x - padHit &&
            endPt.x <= rect.x + rect.w + padHit &&
            endPt.y >= rect.y - padHit &&
            endPt.y <= rect.y + rect.h + padHit
          ) {
            candidates.push({ idx: i, step: shownSteps[i], rect, area: rect.w * rect.h });
          }
        }
        candidates.sort((a, b) => a.area - b.area);
        if (candidates.length > 0) {
          const best = candidates[0];
          const label = best.step.label?.trim()
            ? `${best.step.label.trim()} (Step ${best.idx + 1})`
            : `Diagram ${best.step.kind} (Step ${best.idx + 1})`;
          setBoardSelection({ label, bounds: best.rect, stepIndex: best.idx });
        } else {
          const half = 48;
          const bounds: BoardRect = {
            x: Math.max(4, Math.min(DIAGRAM_VIEWBOX_WIDTH - half * 2 - 4, endPt.x - half)),
            y: Math.max(4, Math.min(DIAGRAM_VIEWBOX_HEIGHT - half * 2 - 4, endPt.y - half)),
            w: half * 2,
            h: half * 2,
          };
          setBoardSelection({
            label: `Point near (${Math.round(endPt.x)}, ${Math.round(endPt.y)})`,
            bounds,
          });
        }
      }
      return;
    }

    if (!drawingRef.current) return;
    drawingRef.current = false;
    shapeStartRef.current = null;
    snapshotBeforeShapeRef.current = null;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    persistBoard();
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || historyStack.length === 0) return;
    const last = historyStack[historyStack.length - 1];
    ctx.putImageData(last, 0, 0);
    setHistoryStack((prev) => prev.slice(0, -1));
    persistBoard();
  };

  const handleClearUserInk = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushHistory();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setNotes([]);
    setHasUserInk(false);
    persistBoard();
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setNotes((prev) => [
          ...prev,
          {
            id: `paste_${Date.now()}`,
            x: 88 + (prev.length % 3) * 130,
            y: 88 + (prev.length % 3) * 54,
            text: text.trim().slice(0, 140),
          },
        ]);
      }
    } catch {
      // Clipboard read denied
    }
  };

  const exportCombinedPng = async (highlightRect?: BoardRect): Promise<string> => {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = DIAGRAM_VIEWBOX_WIDTH;
    exportCanvas.height = DIAGRAM_VIEWBOX_HEIGHT;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = theme === 'dark' ? '#121215' : '#FFFFFF';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    if (svgRef.current) {
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svgRef.current);
      const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, exportCanvas.width, exportCanvas.height);
          URL.revokeObjectURL(url);
          resolve();
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        img.src = url;
      });
    }

    if (canvasRef.current) {
      ctx.drawImage(canvasRef.current, 0, 0, exportCanvas.width, exportCanvas.height);
    }

    ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
    for (const n of notes) {
      ctx.fillStyle = theme === 'dark' ? '#FFFFFF' : '#111111';
      ctx.fillText(n.text, n.x, n.y);
    }

    if (highlightRect) {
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
    const dataUrl = await exportCombinedPng(boardSelection?.bounds);
    if (!dataUrl) return;
    if (boardSelection) {
      onAskAiAboutBoard(
        dataUrl,
        `[Board Selection: ${boardSelection.label}] Please explain this highlighted part of the whiteboard clearly.`,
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
    if (!boardSelection || askingSelection) return;
    const q = selectionQuestion.trim() || `Explain "${boardSelection.label}" on the board step-by-step.`;
    setAskingSelection(true);
    try {
      const dataUrl = await exportCombinedPng(boardSelection.bounds);
      onAskAiAboutBoard(
        dataUrl,
        `[Board Selection: ${boardSelection.label}] ${q}`,
      );
      setSelectionQuestion('');
      setBoardSelection(null);
    } finally {
      setAskingSelection(false);
    }
  };

  const defaultStroke = theme === 'dark' ? '#F5F5F5' : '#171717';
  const labelHalo = theme === 'dark' ? '#121215' : '#FFFFFF';

  const renderStep = (step: DiagramStep, idx: number) => {
    const stroke =
      step.color === '#171717' && theme === 'dark'
        ? '#F5F5F5'
        : step.color || defaultStroke;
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

    const wrapMotion = (node: React.ReactNode) => (
      <g key={`${step.id || idx}-${idx}`}>{node}</g>
    );

    if (
      step.kind === 'line' &&
      step.x1 !== undefined &&
      step.y1 !== undefined &&
      step.x2 !== undefined &&
      step.y2 !== undefined
    ) {
      const mx = (step.x1 + step.x2) / 2;
      const my = (step.y1 + step.y2) / 2;
      return wrapMotion(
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
            <text x={mx + 10} y={my + 12} {...textLabelProps}>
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
      return wrapMotion(
        <>
          <defs>
            <marker
              id={markerId}
              markerWidth="10"
              markerHeight="10"
              refX="8"
              refY="3.5"
              orient="auto"
            >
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

    if (
      step.kind === 'circle' &&
      step.cx !== undefined &&
      step.cy !== undefined &&
      step.r !== undefined
    ) {
      return wrapMotion(
        <>
          <circle
            cx={step.cx}
            cy={step.cy}
            r={step.r}
            stroke={stroke}
            strokeWidth={width}
            fill={step.fill || 'none'}
          />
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

    if (
      step.kind === 'rect' &&
      step.x1 !== undefined &&
      step.y1 !== undefined &&
      step.w !== undefined &&
      step.h !== undefined
    ) {
      return wrapMotion(
        <>
          <rect
            x={step.x1}
            y={step.y1}
            width={step.w}
            height={step.h}
            rx={6}
            stroke={stroke}
            strokeWidth={width}
            fill={step.fill || 'none'}
          />
          {step.label && (
            <text x={step.x1 + 10} y={step.y1 + 20} {...textLabelProps} fontSize={12}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (
      step.kind === 'arc' &&
      step.cx !== undefined &&
      step.cy !== undefined &&
      step.r !== undefined
    ) {
      const d = describeArcPath(
        step.cx,
        step.cy,
        step.r,
        step.startAngle ?? 0,
        step.endAngle ?? 90,
      );
      return wrapMotion(
        <>
          <path d={d} stroke={stroke} strokeWidth={width} fill="none" strokeLinecap="round" />
          {step.label && (
            <text
              x={step.cx + step.r * 0.72}
              y={step.cy - 10}
              {...textLabelProps}
            >
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'curve' && step.points && step.points.length >= 2) {
      const d = smoothCurvePath(step.points);
      const last = step.points[step.points.length - 1];
      return wrapMotion(
        <>
          <path
            d={d}
            stroke={stroke}
            strokeWidth={width}
            strokeDasharray={dash}
            fill="none"
            strokeLinecap="round"
          />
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
      return wrapMotion(
        <>
          <polygon
            points={pts}
            stroke={stroke}
            strokeWidth={width}
            fill={step.fill || 'rgba(37, 99, 235, 0.08)'}
            strokeLinejoin="round"
          />
          {step.label && (
            <text x={cx} y={cy} textAnchor="middle" {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (
      step.kind === 'ellipse' &&
      step.cx !== undefined &&
      step.cy !== undefined &&
      step.rx !== undefined &&
      step.ry !== undefined
    ) {
      const transform = step.rotation
        ? `rotate(${step.rotation} ${step.cx} ${step.cy})`
        : undefined;
      return wrapMotion(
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
      return wrapMotion(
        <>
          <path
            d={step.d}
            stroke={stroke}
            strokeWidth={width}
            strokeDasharray={dash}
            fill={step.fill || 'none'}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {step.label && step.x1 !== undefined && step.y1 !== undefined && (
            <text x={step.x1} y={step.y1} {...textLabelProps}>
              {step.label}
            </text>
          )}
        </>,
      );
    }

    if (step.kind === 'text' && step.x1 !== undefined && step.y1 !== undefined && step.label) {
      return wrapMotion(
        <text x={step.x1} y={step.y1} {...textLabelProps} fontSize={13.5}>
          {step.label}
        </text>,
      );
    }

    return null;
  };

  return (
    <div className="flex flex-col h-full rounded-[24px] bg-white dark:bg-[#16161A] overflow-hidden shadow-[0_2px_18px_rgba(0,0,0,0.045)]">
      {/* Borderless Studio Header & Diagram Playback */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#F8F8FA] dark:bg-[#1C1C22]">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white truncate">
            {activeDiagram ? activeDiagram.title : 'Interactive Study Whiteboard'}
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate font-tabular">
            {activeDiagram
              ? `${activeDiagram.subject} · Step ${Math.min(visibleSteps, totalSteps)}/${totalSteps}`
              : 'Precision dot-grid & sketch canvas'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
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
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 shadow-xs hover:opacity-80 transition-opacity"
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
                title="Replay diagram from step 1"
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 shadow-xs hover:opacity-80 transition-opacity"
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
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 shadow-xs hover:opacity-80 transition-opacity"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
                aria-label="Toggle animation speed"
                className="inline-flex items-center justify-center h-8 px-2.5 rounded-full bg-white dark:bg-[#26262E] text-[11px] font-tabular font-semibold text-neutral-700 dark:text-neutral-200 shadow-xs"
              >
                {speedMultiplier}x
              </button>
            </>
          )}
          {onCloseBoard && (
            <button
              type="button"
              onClick={onCloseBoard}
              aria-label="Close whiteboard"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#26262E] text-neutral-800 dark:text-neutral-100 shadow-xs hover:opacity-80 transition-opacity"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleAskAi}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ask AI
          </button>
        </div>
      </div>

      {/* Dot-Matrix Zoomable Stage */}
      <div
        data-testid="whiteboard-stage"
        className="relative flex-1 min-h-[260px] lg:min-h-[300px] bg-white dark:bg-[#121215] overflow-hidden select-none"
        style={{
          backgroundImage: showGrid
            ? theme === 'dark'
              ? 'radial-gradient(rgba(255,255,255,0.14) 1px, transparent 1px)'
              : 'radial-gradient(rgba(0,0,0,0.13) 1px, transparent 1px)'
            : undefined,
          backgroundSize: '20px 20px',
        }}
      >
        <div
          className="absolute inset-0 origin-center transition-transform duration-150"
          style={{ transform: `scale(${zoom})` }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${DIAGRAM_VIEWBOX_WIDTH} ${DIAGRAM_VIEWBOX_HEIGHT}`}
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="xMidYMid meet"
          >
            {activeDiagram?.steps.slice(0, Math.max(visibleSteps, activeDiagram.steps.length > 0 ? 1 : 0)).map((step, i) => renderStep(step, i))}
          </svg>

          <canvas
            ref={canvasRef}
            data-testid="whiteboard-canvas"
            width={DIAGRAM_VIEWBOX_WIDTH}
            height={DIAGRAM_VIEWBOX_HEIGHT}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`absolute inset-0 w-full h-full touch-none ${
              tool === 'select' ? 'cursor-pointer' : 'cursor-crosshair'
            }`}
          />

          {(dragSelectRect || boardSelection) && (
            <svg
              viewBox={`0 0 ${DIAGRAM_VIEWBOX_WIDTH} ${DIAGRAM_VIEWBOX_HEIGHT}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {(() => {
                const box = dragSelectRect ?? boardSelection?.bounds;
                if (!box || (box.w < 2 && box.h < 2)) return null;
                return (
                  <rect
                    x={box.x}
                    y={box.y}
                    width={box.w}
                    height={box.h}
                    rx={8}
                    fill="rgba(37, 99, 235, 0.12)"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                  />
                );
              })()}
            </svg>
          )}

          {notes.map((n) => (
            <div
              key={n.id}
              style={{
                left: `${(n.x / DIAGRAM_VIEWBOX_WIDTH) * 100}%`,
                top: `${(n.y / DIAGRAM_VIEWBOX_HEIGHT) * 100}%`,
              }}
              className="absolute max-w-[200px] rounded-2xl bg-white/95 dark:bg-[#1E1E24]/95 px-3 py-1.5 text-xs font-medium text-neutral-900 dark:text-neutral-100 shadow-md pointer-events-auto"
            >
              {n.text}
            </div>
          ))}
        </div>

        {boardSelection && !pendingNotePos && (
          <form
            data-testid="board-selection-ask-bar"
            onSubmit={handleAskAboutSelectedRegion}
            className="absolute bottom-3 left-3 right-3 flex flex-col gap-1.5 rounded-[20px] bg-white/95 dark:bg-[#1E1E24]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md z-20"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-blue-700 dark:text-blue-300 truncate">
                Selected: {boardSelection.label}
              </span>
              <button
                type="button"
                onClick={() => {
                  setBoardSelection(null);
                  setSelectionQuestion('');
                }}
                aria-label="Clear board selection"
                className="w-5 h-5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center justify-center text-neutral-500"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                autoFocus
                value={selectionQuestion}
                onChange={(e) => setSelectionQuestion(e.target.value)}
                placeholder={`Ask tutor about ${boardSelection.label}...`}
                className="flex-1 min-w-0 rounded-full bg-[#F4F4F6] dark:bg-[#141418] px-3 py-1.5 text-xs text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={askingSelection}
                className="inline-flex items-center gap-1 rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-40 shrink-0"
              >
                <Send className="w-3 h-3" />
                Ask
              </button>
            </div>
          </form>
        )}

        {pendingNotePos && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (noteInput.trim()) {
                setNotes((prev) => [
                  ...prev,
                  {
                    id: `txt_${Date.now()}`,
                    x: pendingNotePos.x,
                    y: pendingNotePos.y,
                    text: noteInput.trim().slice(0, 140),
                  },
                ]);
              }
              setNoteInput('');
              setPendingNotePos(null);
            }}
            className="absolute bottom-3 left-3 right-3 flex items-center gap-2 rounded-full bg-white dark:bg-[#1E1E24] px-3.5 py-1.5 shadow-xl z-10"
          >
            <input
              type="text"
              autoFocus
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Type note or formula label..."
              className="flex-1 bg-transparent text-xs text-neutral-950 dark:text-white focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-full bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] px-3 py-1 text-xs font-semibold"
            >
              Place
            </button>
            <button
              type="button"
              onClick={() => setPendingNotePos(null)}
              className="rounded-full px-2 py-1 text-xs text-neutral-500"
            >
              Cancel
            </button>
          </form>
        )}

        {!activeDiagram && !hasUserInk && notes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6">
            <p className="text-xs text-neutral-500 dark:text-neutral-400 text-center max-w-xs">
              Draw freely, ask the tutor for a live illustration, or load a starter stencil:
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setLocalStencil(PRESET_DIAGRAMS.humanHeart)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-80"
              >
                Human Heart
              </button>
              <button
                type="button"
                onClick={() => setLocalStencil(PRESET_DIAGRAMS.quadraticParabola)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-80"
              >
                Quadratic Parabola
              </button>
              <button
                type="button"
                onClick={() => setLocalStencil(PRESET_DIAGRAMS.projectileMotion)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-80"
              >
                Projectile Vectors
              </button>
              <button
                type="button"
                onClick={() => setLocalStencil(PRESET_DIAGRAMS.riemannIntegral)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-80"
              >
                Calculus Integral
              </button>
              <button
                type="button"
                onClick={() => setLocalStencil(PRESET_DIAGRAMS.csBinarySearch)}
                className="rounded-full bg-[#F4F4F6] dark:bg-[#222227] px-3 py-1.5 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:opacity-80"
              >
                Binary Search
              </button>
            </div>
          </div>
        )}
      </div>

      {activeDiagram?.caption && (
        <div className="px-4 py-2 text-xs text-neutral-600 dark:text-neutral-400 bg-[#F8F8FA] dark:bg-[#1C1C22]">
          {activeDiagram.caption}
        </div>
      )}

      {/* Borderless Pro Drawing Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 bg-[#F8F8FA] dark:bg-[#16161A]">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'select', icon: MousePointer, label: 'Select part of board & ask AI' },
              { id: 'pen', icon: Pen, label: 'Freehand pen' },
              { id: 'highlight', icon: Highlighter, label: 'Highlighter marker' },
              { id: 'arrow', icon: ArrowUpRight, label: 'Vector arrow' },
              { id: 'rect', icon: Square, label: 'Rectangle shape' },
              { id: 'circle', icon: Circle, label: 'Circle shape' },
              { id: 'text', icon: TypeIcon, label: 'Add label note' },
              { id: 'eraser', icon: Eraser, label: 'Eraser' },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTool(id);
                if (id !== 'select') {
                  setBoardSelection(null);
                  setDragSelectRect(null);
                }
              }}
              aria-label={label}
              title={label}
              className={`inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors ${
                tool === id
                  ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0B0B0D]'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}

          {/* Stroke Thickness Dots */}
          <div className="flex items-center gap-1 mx-0.5 px-1.5 py-1 rounded-full bg-white dark:bg-[#222227]">
            {([2, 4, 7] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setStrokeSize(sz)}
                aria-label={`Stroke size ${sz}px`}
                className={`w-5 h-5 rounded-full flex items-center justify-center ${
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

          {[
            theme === 'dark' ? '#FFFFFF' : '#111111',
            '#2563EB',
            '#059669',
            '#DC2626',
          ].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setInkColor(c);
                if (tool === 'eraser') setTool('pen');
              }}
              aria-label={`Select ink color ${c}`}
              className={`inline-block w-5 h-5 rounded-full transition-transform ${
                inkColor === c
                  ? 'scale-110 ring-2 ring-neutral-950 dark:ring-white ring-offset-1 dark:ring-offset-[#16161A]'
                  : 'opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.15).toFixed(2)))}
            aria-label="Zoom out whiteboard"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227] transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-tabular font-semibold text-neutral-500 dark:text-neutral-400 px-1">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
            aria-label="Zoom in whiteboard"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227] transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            aria-label="Toggle dot grid"
            className={`hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors ${
              showGrid
                ? 'bg-white dark:bg-[#222227] text-neutral-950 dark:text-white'
                : 'text-neutral-500 hover:bg-white dark:hover:bg-[#222227]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handlePasteFromClipboard}
            aria-label="Paste clipboard text onto board"
            className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227] transition-colors"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyStack.length === 0}
            aria-label="Undo last stroke"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227] disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClearUserInk}
            aria-label="Clear user ink"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownloadBoard}
            aria-label="Export whiteboard PNG"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-white dark:hover:bg-[#222227] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
