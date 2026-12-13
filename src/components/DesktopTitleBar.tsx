import React, { useEffect, useRef, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { isNativeDesktop } from '../utils/api';

interface DesktopTitleBarProps {
  theme: 'light' | 'dark';
}

export const DesktopTitleBar: React.FC<DesktopTitleBarProps> = ({ theme }) => {
  const [desktopMode, setDesktopMode] = useState<boolean>(() => isNativeDesktop());
  const [maximized, setMaximized] = useState<boolean>(false);
  const dragOriginRef = useRef<{ x: number; y: number; triggered: boolean } | null>(null);

  useEffect(() => {
    const active = isNativeDesktop();
    setDesktopMode(active);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('epique-desktop-window', active);
    }
    const syncState = () => {
      if (typeof window !== 'undefined' && typeof window.EpiqueDesktop?.isMaximized === 'function') {
        try {
          setMaximized(Boolean(window.EpiqueDesktop.isMaximized()));
        } catch {
          // ignore
        }
      }
    };
    syncState();
    window.addEventListener('resize', syncState, { passive: true });

    const edgeHitMargin = 6;
    const resolveEdgeDir = (e: PointerEvent | MouseEvent) => {
      if (!active || Boolean(window.EpiqueDesktop?.isMaximized?.())) return '';
      const w = window.innerWidth;
      const h = window.innerHeight;
      const left = e.clientX <= edgeHitMargin;
      const right = e.clientX >= w - edgeHitMargin;
      const top = e.clientY <= edgeHitMargin;
      const bottom = e.clientY >= h - edgeHitMargin;
      if (top && left) return 'topleft';
      if (top && right) return 'topright';
      if (bottom && left) return 'bottomleft';
      if (bottom && right) return 'bottomright';
      if (left) return 'left';
      if (right) return 'right';
      if (top) return 'top';
      if (bottom) return 'bottom';
      return '';
    };
    const cursorForDir = (dir: string) => {
      if (dir === 'left' || dir === 'right') return 'ew-resize';
      if (dir === 'top' || dir === 'bottom') return 'ns-resize';
      if (dir === 'topleft' || dir === 'bottomright') return 'nwse-resize';
      if (dir === 'topright' || dir === 'bottomleft') return 'nesw-resize';
      return '';
    };
    const handleGlobalMove = (e: PointerEvent) => {
      const dir = resolveEdgeDir(e);
      document.documentElement.style.cursor = cursorForDir(dir);
    };
    const handleGlobalDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const dir = resolveEdgeDir(e);
      if (dir && typeof window.EpiqueDesktop?.startResize === 'function') {
        e.preventDefault();
        window.EpiqueDesktop.startResize(dir);
      }
    };

    if (active) {
      window.addEventListener('pointermove', handleGlobalMove, { passive: true });
      window.addEventListener('pointerdown', handleGlobalDown, true);
    }

    return () => {
      window.removeEventListener('resize', syncState);
      if (active) {
        window.removeEventListener('pointermove', handleGlobalMove);
        window.removeEventListener('pointerdown', handleGlobalDown, true);
        document.documentElement.style.cursor = '';
      }
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('epique-desktop-window');
      }
    };
  }, []);

  if (!desktopMode) return null;

  const isDark = theme === 'dark';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (e.clientY <= 6) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select')) return;
    dragOriginRef.current = { x: e.clientX, y: e.clientY, triggered: false };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.triggered) return;
    if ((e.buttons & 1) === 0) {
      dragOriginRef.current = null;
      return;
    }
    const dx = Math.abs(e.clientX - origin.x);
    const dy = Math.abs(e.clientY - origin.y);
    if (dx > 3 || dy > 3) {
      origin.triggered = true;
      dragOriginRef.current = null;
      window.EpiqueDesktop?.startDrag?.();
    }
  };

  const handlePointerUp = () => {
    dragOriginRef.current = null;
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select')) return;
    window.EpiqueDesktop?.toggleMaximize?.();
    setMaximized((v) => !v);
  };

  return (
    <>
      <div className="h-9 shrink-0" aria-hidden="true" />
      <div
        data-testid="desktop-titlebar"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        className={`fixed top-0 left-0 right-0 h-9 select-none flex items-center justify-between pl-3 pr-0 z-[120] transition-colors border-b ${
          isDark
            ? 'bg-[#0B0B0D]/95 text-neutral-100 border-white/[0.06]'
            : 'bg-[#F4F4F6]/95 text-neutral-900 border-black/[0.06]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 pointer-events-none">
          <BrandLogo className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[12px] font-semibold tracking-tight truncate">
            Epique Study Studio
          </span>
        </div>

        <div className="flex items-center h-full shrink-0">
          <button
            type="button"
            onClick={() => window.EpiqueDesktop?.minimize?.()}
            aria-label="Minimize window"
            title="Minimize"
            className={`no-press-scale w-11 h-full inline-flex items-center justify-center transition-colors ${
              isDark ? 'hover:bg-white/[0.09] text-neutral-300 hover:text-white' : 'hover:bg-black/[0.06] text-neutral-700 hover:text-neutral-950'
            }`}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              window.EpiqueDesktop?.toggleMaximize?.();
              setMaximized((v) => !v);
            }}
            aria-label={maximized ? 'Restore window' : 'Maximize window'}
            title={maximized ? 'Restore' : 'Maximize'}
            className={`no-press-scale w-11 h-full inline-flex items-center justify-center transition-colors ${
              isDark ? 'hover:bg-white/[0.09] text-neutral-300 hover:text-white' : 'hover:bg-black/[0.06] text-neutral-700 hover:text-neutral-950'
            }`}
          >
            {maximized ? (
              <Copy className="w-3 h-3 rotate-180" />
            ) : (
              <Square className="w-3 h-3" />
            )}
          </button>

          <button
            type="button"
            onClick={() => window.EpiqueDesktop?.close?.()}
            aria-label="Close window"
            title="Close"
            className={`no-press-scale w-11 h-full inline-flex items-center justify-center transition-colors hover:bg-red-600 hover:text-white ${
              isDark ? 'text-neutral-300' : 'text-neutral-700'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </>
  );
};
