import React from 'react';
import { Check, Lock, X } from 'lucide-react';
import { canUnlockSkill } from '../game/rules';
import { HudSnapshot, SKILL_NODES, SkillBranch } from '../game/types';

interface SkillTreeModalProps {
  hud: HudSnapshot;
  onUnlock: (skillId: string) => void;
  onClose: () => void;
}

const BRANCH_META: { id: SkillBranch; label: string; accent: string }[] = [
  { id: 'worker', label: 'Рабочие', accent: '#76d65c' },
  { id: 'soldier', label: 'Солдаты', accent: '#eb684b' },
  { id: 'colony', label: 'Кислотники и Колония', accent: '#f0b848' },
];

export function SkillTreeModal({ hud, onUnlock, onClose }: SkillTreeModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5"
      style={{ background: 'rgba(12, 8, 5, 0.72)' }}
      role="dialog"
      aria-label="Дерево навыков"
    >
      <div className="hud-surface w-full max-w-4xl max-h-[90vh] rounded-2xl p-4 sm:p-5 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#fae6b4]">
              Дерево навыков
            </h2>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#3d2814] border border-[#f0ba4f]/60 text-xs font-bold tabular-nums text-[#ffd773]">
              Очков навыков: {hud.skillPoints}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hud-btn w-8 h-8 rounded-lg flex items-center justify-center"
            aria-label="Закрыть дерево навыков"
          >
            <X className="w-4 h-4 text-[#f2d49b]" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 overflow-y-auto hud-scrollbar pr-1">
          {BRANCH_META.map((branch) => {
            const nodes = SKILL_NODES.filter((s) => s.branch === branch.id);
            return (
              <div
                key={branch.id}
                className="flex flex-col gap-2 rounded-xl p-3 bg-[#1a110a]/90 border border-[#d6a556]/25"
              >
                <div
                  className="text-xs font-bold uppercase tracking-wider pb-1.5 border-b border-[#d6a556]/20"
                  style={{ color: branch.accent }}
                >
                  {branch.label}
                </div>
                {nodes.map((node) => {
                  const unlocked = hud.unlockedSkills.includes(node.id);
                  const available = canUnlockSkill(
                    node.id,
                    hud.unlockedSkills,
                    hud.skillPoints,
                  );

                  return (
                    <button
                      key={node.id}
                      type="button"
                      disabled={unlocked || !available}
                      onClick={() => onUnlock(node.id)}
                      className={`flex items-center justify-between gap-2 text-left rounded-lg p-2.5 border transition-colors ${
                        unlocked
                          ? 'bg-[#2a3b1f]/80 border-[#79d959]/65'
                          : available
                            ? 'bg-[#362415] border-[#f2bc52]/80 hover:bg-[#4a311c] cursor-pointer'
                            : 'bg-[#1f160f]/80 border-[#6e5232]/35 opacity-60 cursor-not-allowed'
                      }`}
                      aria-label={`Навык ${node.name}`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#fae6bb] truncate">
                          {node.name}
                        </div>
                        <div className="text-[10px] text-[#d6c29d] mt-0.5">
                          {node.effect}
                        </div>
                      </div>
                      <div className="shrink-0">
                        {unlocked ? (
                          <Check className="w-4 h-4 text-[#8ce868]" />
                        ) : available ? (
                          <span className="px-2 py-0.5 rounded bg-[#e8a238] text-[#1a0f05] text-[10px] font-bold tabular-nums">
                            {node.costSp} ОН
                          </span>
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-[#9c8260]" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
