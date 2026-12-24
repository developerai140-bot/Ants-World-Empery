import { useCallback, useEffect, useRef, useState } from 'react';
import { ChambersModal } from './components/ChambersModal';
import { HudOverlay } from './components/HudOverlay';
import { OrientationLock } from './components/OrientationLock';
import { SkillTreeModal } from './components/SkillTreeModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { AntWorldEngine } from './game/engine';
import { AntCaste, ChamberId, HudSnapshot } from './game/types';

type ActivePanel = 'none' | 'chambers' | 'skills';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AntWorldEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [activePanel, setActivePanel] = useState<ActivePanel>('none');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortrait, setIsPortrait] = useState(
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false,
  );

  // Mount isolated Three.js canvas once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new AntWorldEngine(el, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Track portrait orientation & fullscreen state
  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    const checkFs = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };

    checkOrientation();
    checkFs();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    document.addEventListener('fullscreenchange', checkFs);
    document.addEventListener('webkitfullscreenchange', checkFs);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      document.removeEventListener('fullscreenchange', checkFs);
      document.removeEventListener('webkitfullscreenchange', checkFs);
    };
  }, []);

  const requestFullscreenLandscape = useCallback(async () => {
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    } catch {
      // Browser/iframe may restrict fullscreen; continue gracefully
    }
    try {
      const orient = screen.orientation as ScreenOrientation & {
        lock?: (type: string) => Promise<void>;
      };
      if (orient?.lock) {
        await orient.lock('landscape');
      }
    } catch {
      // Orientation lock is only supported in certain fullscreen mobile contexts
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } catch {
        // ignore
      }
    } else {
      await requestFullscreenLandscape();
    }
  }, [requestFullscreenLandscape]);

  const handleStart = useCallback(() => {
    requestFullscreenLandscape();
    setActivePanel('none');
    engineRef.current?.startGame();
  }, [requestFullscreenLandscape]);

  const handleToggleView = useCallback(() => {
    const eng = engineRef.current;
    if (!eng || !hud) return;
    const next = hud.view === 'surface' ? 'chambers' : 'surface';
    eng.setView(next);
    setActivePanel(next === 'chambers' ? 'chambers' : 'none');
  }, [hud]);

  const handleOpenChambers = useCallback(() => {
    engineRef.current?.setView('chambers');
    setActivePanel('chambers');
  }, []);

  const handleCloseChambers = useCallback(() => {
    setActivePanel('none');
    engineRef.current?.setView('surface');
  }, []);

  const handleHatch = useCallback((caste: AntCaste) => {
    engineRef.current?.hatchAnt(caste);
  }, []);

  const handleUpgradeChamber = useCallback((id: ChamberId) => {
    engineRef.current?.upgradeChamber(id);
  }, []);

  const handleUnlockSkill = useCallback((skillId: string) => {
    engineRef.current?.unlockSkill(skillId);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#16100a]">
      {/* Isolated WebGL canvas host */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Title Screen */}
      {hud?.mode === 'title' && (
        <TitleOverlay onStart={handleStart} onFullscreen={toggleFullscreen} />
      )}

      {/* Active Playing HUD */}
      {hud && hud.mode === 'playing' && activePanel === 'none' && (
        <HudOverlay
          hud={hud}
          isFullscreen={isFullscreen}
          onToggleView={handleToggleView}
          onToggleFullscreen={toggleFullscreen}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onCycleFocus={() => engineRef.current?.cyclePheromoneFocus()}
          onCycleWeather={() => engineRef.current?.cycleWeatherAndTime()}
          onHatch={handleHatch}
          onBuildTurret={() => engineRef.current?.buildOrUpgradeTurret()}
          onOpenChambers={handleOpenChambers}
          onOpenSkills={() => setActivePanel('skills')}
        />
      )}

      {/* Compact top-bar stays visible when inspecting Chambers cutaway */}
      {hud && hud.mode === 'playing' && activePanel === 'chambers' && (
        <ChambersModal
          hud={hud}
          onUpgrade={handleUpgradeChamber}
          onClose={handleCloseChambers}
        />
      )}

      {/* 3-Branch Ant Caste Skill Tree */}
      {hud && hud.mode === 'playing' && activePanel === 'skills' && (
        <SkillTreeModal
          hud={hud}
          onUnlock={handleUnlockSkill}
          onClose={() => setActivePanel('none')}
        />
      )}

      {/* Pause / Victory / Game Over Modal */}
      {hud &&
        (hud.mode === 'paused' ||
          hud.mode === 'victory' ||
          hud.mode === 'gameover') && (
          <StatusModal
            hud={hud}
            onResume={() => engineRef.current?.togglePause()}
            onRestart={() => {
              setActivePanel('none');
              engineRef.current?.restartGame();
            }}
            onTitle={() => {
              setActivePanel('none');
              engineRef.current?.returnToTitle();
            }}
            onContinueEndless={() => engineRef.current?.continueEndless()}
          />
        )}

      {/* Strict Landscape-Only Lock Screen on Portrait Mobile Viewports */}
      {isPortrait && (
        <OrientationLock
          isFullscreen={isFullscreen}
          onRequestFullscreenLandscape={requestFullscreenLandscape}
        />
      )}
    </div>
  );
}
