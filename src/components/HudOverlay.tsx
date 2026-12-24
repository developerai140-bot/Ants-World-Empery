import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Compass,
  GitBranch,
  Home,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { computeModifiers, getHatchCost, getTurretCost } from '../game/rules';
import {
  AntCaste,
  FOCUS_LABELS,
  HudSnapshot,
  PHASE_LABELS,
  WEATHER_LABELS,
} from '../game/types';
import {
  AmberIcon,
  AntCasteIcon,
  CrownIcon,
  LeafIcon,
  TurretIcon,
  WoodIcon,
} from './Icons';

interface HudOverlayProps {
  hud: HudSnapshot;
  isFullscreen: boolean;
  onToggleView: () => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onCycleFocus: () => void;
  onCycleWeather: () => void;
  onHatch: (caste: AntCaste) => void;
  onBuildTurret: () => void;
  onOpenChambers: () => void;
  onOpenSkills: () => void;
}

export function HudOverlay({
  hud,
  isFullscreen,
  onToggleView,
  onToggleFullscreen,
  onToggleMute,
  onTogglePause,
  onCycleFocus,
  onCycleWeather,
  onHatch,
  onBuildTurret,
  onOpenChambers,
  onOpenSkills,
}: HudOverlayProps) {
  const [dockOpen, setDockOpen] = useState(true);
  const mods = computeModifiers(hud.chamberLevels, hud.unlockedSkills, hud.weather);
  const workerCost = getHatchCost('worker', mods.hatchCostMult);
  const soldierCost = getHatchCost('soldier', mods.hatchCostMult);
  const spitterCost = getHatchCost('spitter', mods.hatchCostMult);
  const nextTurretCost =
    hud.turretsBuilt < hud.turretMaxSlots
      ? getTurretCost(1)
      : getTurretCost(Math.min(3, hud.turretMinLevel + 1));

  const queenPct = Math.max(0, Math.min(100, (hud.queenHp / hud.queenMaxHp) * 100));

  const canHatch = (cost: { food: number; wood: number; amber: number }) =>
    hud.antCounts.total < hud.popCap &&
    hud.resources.food >= cost.food &&
    hud.resources.wood >= cost.wood &&
    hud.resources.amber >= cost.amber;

  const canTurret =
    (hud.turretsBuilt < hud.turretMaxSlots || hud.turretMinLevel < 3) &&
    hud.resources.wood >= nextTurretCost.wood &&
    hud.resources.amber >= nextTurretCost.amber;

  const phaseIcon =
    hud.dayPhase === 'dawn' ? (
      <Sunrise className="w-4 h-4 text-[#f5b462]" />
    ) : hud.dayPhase === 'day' ? (
      <Sun className="w-4 h-4 text-[#ffd75c]" />
    ) : hud.dayPhase === 'dusk' ? (
      <Sunset className="w-4 h-4 text-[#f08b4f]" />
    ) : (
      <Moon className="w-4 h-4 text-[#9cb8ff]" />
    );

  const weatherIcon =
    hud.weather === 'rain' ? (
      <CloudRain className="w-4 h-4 text-[#89ccff]" />
    ) : hud.weather === 'fog' ? (
      <CloudFog className="w-4 h-4 text-[#c8d8d6]" />
    ) : null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-3.5">
      {/* Top Row: Perimeter Clusters */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Resources + Queen Vitality */}
        <div className="flex flex-col gap-1.5 pointer-events-auto">
          <div className="hud-surface flex items-center gap-2.5 sm:gap-3.5 px-3 py-1.5 rounded-xl">
            <div className="flex items-center gap-1" title="Еда">
              <LeafIcon className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-sm sm:text-base font-bold tabular-nums text-[#d8f5c8]">
                {hud.resources.food}
              </span>
            </div>
            <div className="flex items-center gap-1" title="Дерево">
              <WoodIcon className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-sm sm:text-base font-bold tabular-nums text-[#e8c69b]">
                {hud.resources.wood}
              </span>
            </div>
            <div className="flex items-center gap-1" title="Янтарь">
              <AmberIcon className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="text-sm sm:text-base font-bold tabular-nums text-[#ffd56b]">
                {hud.resources.amber}
              </span>
            </div>
            <div className="h-4 w-px bg-[#d6a556]/30" />
            <div className="flex items-center gap-1" title="Популяция">
              <AntCasteIcon caste="worker" className="w-4 h-4" />
              <span className="text-xs sm:text-sm font-semibold tabular-nums text-[#f5e3be]">
                {hud.antCounts.total}/{hud.popCap}
              </span>
            </div>
          </div>

          {/* Queen HP Bar */}
          <div className="hud-surface flex items-center gap-2 px-2.5 py-1 rounded-lg w-fit">
            <CrownIcon className="w-3.5 h-3.5 shrink-0" />
            <div className="w-24 sm:w-32 h-2.5 rounded-full bg-[#1a0f08] border border-[#d6a556]/35 overflow-hidden">
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${queenPct}%`,
                  background: queenPct > 45 ? '#e8a238' : '#d94432',
                }}
              />
            </div>
            <span className="text-[11px] font-semibold tabular-nums text-[#f3dfb6]">
              {hud.queenHp}
            </span>
          </div>
        </div>

        {/* Top-Center: Day / Weather / Wave */}
        <div className="flex flex-col items-center gap-1 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleWeather();
            }}
            className="hud-btn flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#f6e4bf]"
            aria-label="Сменить погоду"
          >
            {phaseIcon}
            <span className="tabular-nums">День {hud.day}</span>
            <span className="text-[#d6a556]/60">·</span>
            <span>{PHASE_LABELS[hud.dayPhase]}</span>
            <span className="text-[#d6a556]/60">·</span>
            <span className="flex items-center gap-1">
              {weatherIcon}
              {WEATHER_LABELS[hud.weather]}
            </span>
          </button>

          {hud.bossHpPct !== null ? (
            <div className="hud-surface flex items-center gap-2 px-3 py-1 rounded-lg border-[#e84a36]/70">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#ff8670]">
                Жук-Олень
              </span>
              <div className="w-28 h-2 rounded-full bg-[#1c0c08] overflow-hidden">
                <div
                  className="h-full bg-[#e84530] transition-all duration-150"
                  style={{ width: `${hud.bossHpPct}%` }}
                />
              </div>
              <span className="text-[10px] tabular-nums font-bold text-[#ffd2c8]">
                {hud.bossHpPct}%
              </span>
            </div>
          ) : hud.waveActive ? (
            <div className="px-2.5 py-0.5 rounded-md bg-[#6e1f14]/90 border border-[#e86b4a]/60 text-[10px] font-semibold text-[#ffe0d4]">
              Волна {hud.waveNumber} · Врагов: {hud.enemyCount}
            </div>
          ) : (
            <div className="px-2.5 py-0.5 rounded-md bg-[#1f160f]/80 text-[10px] font-medium text-[#e6cf9f] tabular-nums">
              Волна через {hud.nextWaveIn}с
            </div>
          )}
        </div>

        {/* Top-Right: Utility Square Buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleView();
            }}
            className={`hud-btn w-9 h-9 rounded-lg flex items-center justify-center ${
              hud.view === 'chambers' ? 'border-[#ffd266] bg-[#5c3d1e]' : ''
            }`}
            title={hud.view === 'surface' ? 'В муравейник (V)' : 'На поверхность (V)'}
            aria-label={hud.view === 'surface' ? 'Переключить в муравейник' : 'Переключить на поверхность'}
          >
            <Home className="w-4 h-4 text-[#f5ca6e]" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            className="hud-btn w-9 h-9 rounded-lg flex items-center justify-center"
            title="Полный экран"
            aria-label="Полный экран"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-[#f5ca6e]" />
            ) : (
              <Maximize2 className="w-4 h-4 text-[#f5ca6e]" />
            )}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="hud-btn w-9 h-9 rounded-lg flex items-center justify-center"
            title="Звук (M)"
            aria-label={hud.muted ? 'Включить звук' : 'Выключить звук'}
          >
            {hud.muted ? (
              <VolumeX className="w-4 h-4 text-[#e09d80]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#f5ca6e]" />
            )}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="hud-btn w-9 h-9 rounded-lg flex items-center justify-center"
            title="Пауза (Esc)"
            aria-label="Пауза"
          >
            <Pause className="w-4 h-4 text-[#f5ca6e]" />
          </button>
        </div>
      </div>

      {/* Transient Status Banner */}
      {hud.statusBanner && (
        <div className="self-center px-4 py-1.5 rounded-lg hud-surface text-xs sm:text-sm font-medium text-[#fae7bd] hud-text-shadow">
          {hud.statusBanner}
        </div>
      )}

      {/* Collapsible Unified Bottom Colony Action Dock */}
      <div className="flex flex-col items-center pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setDockOpen((prev) => !prev);
          }}
          className="hud-btn flex items-center gap-1 px-3 py-0.5 rounded-t-lg border-b-0 text-[10px] font-semibold text-[#ebd6aa]"
          aria-label={dockOpen ? 'Скрыть панель' : 'Показать панель'}
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{dockOpen ? 'Скрыть' : 'Панель'}</span>
        </button>

        {dockOpen && (
          <div className="hud-surface flex items-center gap-1.5 sm:gap-2 px-2 py-1.5 rounded-xl max-w-[96vw] overflow-x-auto hud-scrollbar">
            {/* Hatch Worker */}
            <button
              type="button"
              tabIndex={-1}
              disabled={!canHatch(workerCost)}
              onClick={(e) => {
                e.currentTarget.blur();
                onHatch('worker');
              }}
              className="hud-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg shrink-0"
              aria-label="Вывести рабочего муравья"
            >
              <AntCasteIcon caste="worker" className="w-5 h-5" />
              <div className="flex flex-col items-start leading-tight">
                <span className="text-[11px] font-semibold text-[#fae7bf]">
                  Рабочий ({hud.antCounts.worker})
                </span>
                <span className="text-[9px] tabular-nums text-[#cbe6b3]">
                  {workerCost.food} ед · {workerCost.wood} др
                </span>
              </div>
            </button>

            {/* Hatch Soldier */}
            <button
              type="button"
              tabIndex={-1}
              disabled={!canHatch(soldierCost)}
              onClick={(e) => {
                e.currentTarget.blur();
                onHatch('soldier');
              }}
              className="hud-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg shrink-0"
              aria-label="Вывести солдата"
            >
              <AntCasteIcon caste="soldier" className="w-5 h-5" />
              <div className="flex flex-col items-start leading-tight">
                <span className="text-[11px] font-semibold text-[#fae7bf]">
                  Солдат ({hud.antCounts.soldier})
                </span>
                <span className="text-[9px] tabular-nums text-[#f2cfa0]">
                  {soldierCost.food} ед · {soldierCost.amber} янт
                </span>
              </div>
            </button>

            {/* Hatch Spitter */}
            <button
              type="button"
              tabIndex={-1}
              disabled={!canHatch(spitterCost)}
              onClick={(e) => {
                e.currentTarget.blur();
                onHatch('spitter');
              }}
              className="hud-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg shrink-0"
              aria-label="Вывести кислотника"
            >
              <AntCasteIcon caste="spitter" className="w-5 h-5" />
              <div className="flex flex-col items-start leading-tight">
                <span className="text-[11px] font-semibold text-[#fae7bf]">
                  Кислотник ({hud.antCounts.spitter})
                </span>
                <span className="text-[9px] tabular-nums text-[#b8f09c]">
                  {spitterCost.food} ед · {spitterCost.amber} янт
                </span>
              </div>
            </button>

            <div className="h-7 w-px bg-[#d6a556]/30 shrink-0" />

            {/* Build / Upgrade Turret */}
            <button
              type="button"
              tabIndex={-1}
              disabled={!canTurret}
              onClick={(e) => {
                e.currentTarget.blur();
                onBuildTurret();
              }}
              className="hud-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg shrink-0"
              aria-label="Построить или улучшить турель"
            >
              <TurretIcon className="w-5 h-5" />
              <div className="flex flex-col items-start leading-tight">
                <span className="text-[11px] font-semibold text-[#fae7bf]">
                  Турель ({hud.turretsBuilt}/{hud.turretMaxSlots})
                </span>
                <span className="text-[9px] tabular-nums text-[#ffd98a]">
                  {nextTurretCost.wood} др · {nextTurretCost.amber} янт
                </span>
              </div>
            </button>

            {/* Pheromone Focus */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleFocus();
              }}
              className="hud-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg shrink-0"
              aria-label="Сменить приоритет феромонов"
            >
              <Compass className="w-4 h-4 text-[#f7ca68]" />
              <div className="flex flex-col items-start leading-tight">
                <span className="text-[11px] font-semibold text-[#fae7bf]">Феромон</span>
                <span className="text-[9px] text-[#f5ca6e]">{FOCUS_LABELS[hud.pheromoneFocus]}</span>
              </div>
            </button>

            <div className="h-7 w-px bg-[#d6a556]/30 shrink-0" />

            {/* Chambers */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenChambers();
              }}
              className="hud-btn flex items-center gap-1.5 px-3 py-1.5 rounded-lg shrink-0"
              aria-label="Открыть комнаты муравейника"
            >
              <Home className="w-4 h-4 text-[#f0ba4f]" />
              <span className="text-[11px] font-semibold text-[#fae7bf]">Комнаты</span>
            </button>

            {/* Skill Tree */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSkills();
              }}
              className={`hud-btn flex items-center gap-1.5 px-3 py-1.5 rounded-lg shrink-0 ${
                hud.skillPoints > 0 ? 'border-[#ffd466]' : ''
              }`}
              aria-label="Открыть дерево навыков"
            >
              <GitBranch className="w-4 h-4 text-[#f0ba4f]" />
              <span className="text-[11px] font-semibold text-[#fae7bf]">Навыки</span>
              {hud.skillPoints > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-[#e8a238] text-[#1c1005] text-[10px] font-bold tabular-nums">
                  {hud.skillPoints}
                </span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
