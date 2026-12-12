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
    return () => {
      window.removeEventListener('resize', syncState);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('epique-desktop-window');
      }
    };
  }, []);

  if (!desktopMode) return null;

  const isDark = theme === 'dark';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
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
            ? 'bg-[#0B0B0D] text-neutral-100 border-white/[0.08]'
            : 'bg-[#F4F4F6] text-neutral-900 border-black/[0.08]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 pointer-events-none">
          <BrandLogo className="w-4 h-4 shrink-0" />
          <span className="text-[11px] font-semibold tracking-tight truncate">
            Epique Study Studio
          </span>
          <span
            className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
              isDark ? 'bg-white/[0.08] text-neutral-300' : 'bg-black/[0.06] text-neutral-600'
            }`}
          >
            Desktop
          </span>
        </div>

        <div className="flex items-center h-full shrink-0">
          <button
            type="button"
            onClick={() => window.EpiqueDesktop?.minimize?.()}
            aria-label="Minimize window"
            title="Minimize"
            className={`w-11 h-full inline-flex items-center justify-center transition-colors ${
              isDark ? 'hover:bg-white/10 text-neutral-200' : 'hover:bg-black/[0.07] text-neutral-700'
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
            className={`w-11 h-full inline-flex items-center justify-center transition-colors ${
              isDark ? 'hover:bg-white/10 text-neutral-200' : 'hover:bg-black/[0.07] text-neutral-700'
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
            className={`w-11 h-full inline-flex items-center justify-center transition-colors hover:bg-red-600 hover:text-white ${
              isDark ? 'text-neutral-200' : 'text-neutral-700'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </>
  );
};
