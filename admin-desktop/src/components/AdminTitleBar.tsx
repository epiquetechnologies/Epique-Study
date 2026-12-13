import React, { useEffect, useRef, useState } from 'react';
import { Copy, Minus, Moon, Shield, Square, Sun, X } from 'lucide-react';
import { isNativeAdminDesktop } from '../adminApi';

interface AdminTitleBarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const AdminTitleBar: React.FC<AdminTitleBarProps> = ({ theme, onToggleTheme }) => {
  const [desktopMode, setDesktopMode] = useState<boolean>(() => isNativeAdminDesktop());
  const [maximized, setMaximized] = useState<boolean>(false);
  const dragOriginRef = useRef<{ x: number; y: number; triggered: boolean } | null>(null);

  useEffect(() => {
    const active = isNativeAdminDesktop();
    setDesktopMode(active);

    const syncState = () => {
      if (typeof window !== 'undefined' && typeof window.EpiqueAdminDesktop?.isMaximized === 'function') {
        try {
          setMaximized(Boolean(window.EpiqueAdminDesktop.isMaximized()));
        } catch {
          // ignore
        }
      }
    };
    syncState();
    window.addEventListener('resize', syncState, { passive: true });

    const edgeHitMargin = 6;
    const resolveEdgeDir = (e: PointerEvent | MouseEvent) => {
      if (!active || Boolean(window.EpiqueAdminDesktop?.isMaximized?.())) return '';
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
      if (dir && typeof window.EpiqueAdminDesktop?.startResize === 'function') {
        e.preventDefault();
        window.EpiqueAdminDesktop.startResize(dir);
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
    };
  }, []);

  const isDark = theme === 'dark';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!desktopMode || e.button !== 0 || e.clientY <= 6) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select')) return;
    dragOriginRef.current = { x: e.clientX, y: e.clientY, triggered: false };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!desktopMode || !origin || origin.triggered) return;
    if ((e.buttons & 1) === 0) {
      dragOriginRef.current = null;
      return;
    }
    if (Math.abs(e.clientX - origin.x) > 3 || Math.abs(e.clientY - origin.y) > 3) {
      origin.triggered = true;
      dragOriginRef.current = null;
      window.EpiqueAdminDesktop?.startDrag?.();
    }
  };

  const handlePointerUp = () => {
    dragOriginRef.current = null;
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!desktopMode) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select')) return;
    window.EpiqueAdminDesktop?.toggleMaximize?.();
    setMaximized((v) => !v);
  };

  return (
    <>
      <div className="h-9 shrink-0" aria-hidden="true" />
      <header
        data-testid="admin-titlebar"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        className={`fixed top-0 left-0 right-0 h-9 select-none flex items-center justify-between pl-3.5 pr-0 z-[120] border-b transition-colors ${
          isDark
            ? 'bg-[#0B0D11]/95 text-slate-100 border-slate-800/80'
            : 'bg-white/95 text-slate-900 border-slate-200/90'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 pointer-events-none">
          <div className="w-5 h-5 rounded-md bg-slate-900 text-white dark:bg-white dark:text-slate-950 flex items-center justify-center shrink-0">
            <Shield className="w-3 h-3" />
          </div>
          <span className="text-[12px] font-semibold tracking-tight truncate">
            Epique Admin Console
          </span>
        </div>

        <div className="flex items-center h-full shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light theme' : 'Dark theme'}
            className={`no-press-scale w-10 h-full inline-flex items-center justify-center transition-colors ${
              isDark
                ? 'hover:bg-white/10 text-slate-400 hover:text-white'
                : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
            }`}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {desktopMode && (
            <>
              <button
                type="button"
                onClick={() => window.EpiqueAdminDesktop?.minimize?.()}
                aria-label="Minimize window"
                title="Minimize"
                className={`no-press-scale w-11 h-full inline-flex items-center justify-center transition-colors ${
                  isDark
                    ? 'hover:bg-white/10 text-slate-300 hover:text-white'
                    : 'hover:bg-slate-100 text-slate-600 hover:text-slate-950'
                }`}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  window.EpiqueAdminDesktop?.toggleMaximize?.();
                  setMaximized((v) => !v);
                }}
                aria-label={maximized ? 'Restore window' : 'Maximize window'}
                title={maximized ? 'Restore' : 'Maximize'}
                className={`no-press-scale w-11 h-full inline-flex items-center justify-center transition-colors ${
                  isDark
                    ? 'hover:bg-white/10 text-slate-300 hover:text-white'
                    : 'hover:bg-slate-100 text-slate-600 hover:text-slate-950'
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
                onClick={() => window.EpiqueAdminDesktop?.close?.()}
                aria-label="Close window"
                title="Close"
                className={`no-press-scale w-11 h-full inline-flex items-center justify-center transition-colors hover:bg-red-600 hover:text-white ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </header>
    </>
  );
};
