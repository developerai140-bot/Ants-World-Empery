import React from 'react';
import { ArrowUpCircle, X } from 'lucide-react';
import { canAfford, getChamberUpgradeCost } from '../game/rules';
import { CHAMBER_CONFIGS, ChamberId, HudSnapshot } from '../game/types';

interface ChambersModalProps {
  hud: HudSnapshot;
  onUpgrade: (id: ChamberId) => void;
  onClose: () => void;
}

export function ChambersModal({ hud, onUpgrade, onClose }: ChambersModalProps) {
  return (
    <div className="fixed inset-x-0 bottom-2 z-30 flex justify-center px-3 pointer-events-none">
      <div
        className="hud-surface pointer-events-auto w-full max-w-4xl rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5"
        role="dialog"
        aria-label="Комнаты муравейника"
      >
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="font-display text-sm sm:text-base font-bold text-[#fae6b4]">
            Комнаты муравейника
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="hud-btn w-7 h-7 rounded-lg flex items-center justify-center"
            aria-label="Закрыть комнаты"
          >
            <X className="w-3.5 h-3.5 text-[#f2d49b]" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {CHAMBER_CONFIGS.map((cfg) => {
            const level = hud.chamberLevels[cfg.id];
            const cost = getChamberUpgradeCost(cfg.id, level);
            const affordable = cost ? canAfford(hud.resources, cost) : false;

            return (
              <div
                key={cfg.id}
                className="flex flex-col justify-between rounded-xl p-2.5 bg-[#1c130c]/90 border border-[#d6a556]/30"
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#f7e2b8] truncate">
                      {cfg.name}
                    </span>
                    <span
                      className="text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded bg-[#2d1e12]"
                      style={{ color: cfg.color }}
                    >
                      Ур.{level}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-[#d6c29d]">
                    {cfg.shortDesc}
                  </p>
                </div>

                <div className="mt-2.5">
                  {cost ? (
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => onUpgrade(cfg.id)}
                      className="hud-btn w-full flex flex-col items-center py-1.5 px-2 rounded-lg text-[10px]"
                      aria-label={`Улучшить ${cfg.name}`}
                    >
                      <span className="flex items-center gap-1 font-semibold text-[#fae3af]">
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        Улучшить
                      </span>
                      <span className="mt-0.5 tabular-nums text-[#d8c49e]">
                        {cost.food}е · {cost.wood}д · {cost.amber}я
                      </span>
                    </button>
                  ) : (
                    <div className="text-center py-1.5 text-[10px] font-semibold text-[#8ed97e]">
                      Макс. уровень
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
