import React from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { RotatePhoneIcon } from './Icons';

interface OrientationLockProps {
  onRequestFullscreenLandscape: () => void;
  isFullscreen: boolean;
}

export function OrientationLock({
  onRequestFullscreenLandscape,
  isFullscreen,
}: OrientationLockProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center"
      style={{ background: '#17100a' }}
      role="dialog"
      aria-label="Горизонтальный режим"
    >
      <div className="animate-rotate-device mb-5">
        <RotatePhoneIcon className="w-24 h-24" />
      </div>
      <h1 className="font-display text-2xl font-bold tracking-wider text-[#f7dfb0]">
        ANT WORLD EMPERY
      </h1>
      <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#e6d1ab]">
        Поверните устройство горизонтально. Игра работает только в альбомной ориентации.
      </p>
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          onRequestFullscreenLandscape();
        }}
        className="hud-btn-amber mt-6 flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-[#1a1005]"
      >
        {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        <span>{isFullscreen ? 'Повернуть экран' : 'Полный экран и поворот'}</span>
      </button>
    </div>
  );
}
