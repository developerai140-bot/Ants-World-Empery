import React from 'react';
import { Maximize2 } from 'lucide-react';
import { AntTitleLockup } from './Icons';

interface TitleOverlayProps {
  onStart: () => void;
  onFullscreen: () => void;
}

export function TitleOverlay({ onStart, onFullscreen }: TitleOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(16,11,7,0.72) 0%, rgba(16,11,7,0.34) 44%, rgba(16,11,7,0.06) 100%)',
      }}
    >
      {/* Top right fullscreen utility button */}
      <div className="flex justify-end pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onFullscreen();
          }}
          className="hud-btn flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#f5e3be]"
          aria-label="Полный экран"
        >
          <Maximize2 className="w-4 h-4 text-[#f0ba4f]" />
          <span className="hidden sm:inline">Полный экран</span>
        </button>
      </div>

      {/* Left negative-space lockup over calm side of orbiting 3D anthill */}
      <div className="flex flex-col items-start max-w-md pointer-events-auto">
        <AntTitleLockup />

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="hud-btn-amber px-10 py-3.5 rounded-xl font-display text-lg font-bold tracking-widest text-[#1c1106] transition-transform active:scale-95 cursor-pointer"
          >
            ИГРАТЬ
          </button>
        </div>
      </div>

      {/* Single flat borderless control hint line */}
      <div className="text-[11px] sm:text-xs tracking-wide text-[#ead8b4]/85 hud-text-shadow">
        Перетаскивание / WASD — камера · Тап по земле — маяк феромонов · V — камеры · Esc — пауза
      </div>
    </div>
  );
}
