import React from 'react';
import { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onContinueEndless: () => void;
}

export function StatusModal({
  hud,
  onResume,
  onRestart,
  onTitle,
  onContinueEndless,
}: StatusModalProps) {
  const isPause = hud.mode === 'paused';
  const isVictory = hud.mode === 'victory';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ background: 'rgba(10, 7, 4, 0.72)' }}
      role="dialog"
      aria-label={isPause ? 'Пауза' : isVictory ? 'Победа' : 'Поражение'}
    >
      <div className="hud-surface w-full max-w-sm rounded-2xl p-5 sm:p-6 text-center">
        <h2 className="font-display text-2xl font-bold tracking-wider text-[#fae6b4]">
          {isPause ? 'ПАУЗА' : isVictory ? 'ПОБЕДА!' : 'КОЛОНИЯ ПАЛА'}
        </h2>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#1b120b] border border-[#d6a556]/25 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-[#c4ad86]">
              День
            </div>
            <div className="text-lg font-bold tabular-nums text-[#f7e1b2]">
              {hud.day}
            </div>
          </div>
          <div className="rounded-xl bg-[#1b120b] border border-[#d6a556]/25 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-[#c4ad86]">
              Счёт
            </div>
            <div className="text-lg font-bold tabular-nums text-[#ffd266]">
              {hud.score}
            </div>
          </div>
          <div className="rounded-xl bg-[#1b120b] border border-[#d6a556]/25 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-[#c4ad86]">
              Рекорд
            </div>
            <div className="text-lg font-bold tabular-nums text-[#96de78]">
              {hud.bestScore}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {isPause && (
            <button
              type="button"
              onClick={onResume}
              className="hud-btn-amber w-full py-2.5 rounded-xl font-semibold text-sm text-[#1b1005]"
            >
              Продолжить
            </button>
          )}
          {isVictory && (
            <button
              type="button"
              onClick={onContinueEndless}
              className="hud-btn-amber w-full py-2.5 rounded-xl font-semibold text-sm text-[#1b1005]"
            >
              Бесконечный режим
            </button>
          )}
          <button
            type="button"
            data-start={isPause ? undefined : 'true'}
            onClick={onRestart}
            className={`${
              isPause || isVictory ? 'hud-btn text-[#fae5b8]' : 'hud-btn-amber text-[#1b1005]'
            } w-full py-2.5 rounded-xl font-semibold text-sm`}
          >
            {isPause ? 'Начать заново' : 'Играть снова'}
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="hud-btn w-full py-2 rounded-xl font-medium text-xs text-[#e0cca6]"
          >
            Главное меню
          </button>
        </div>
      </div>
    </div>
  );
}
