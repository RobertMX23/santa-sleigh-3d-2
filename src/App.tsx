import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SleighScene } from './game/SleighScene';
import { sleighAudio } from './game/audio';
import {
  MIN_GIFTS_TO_LAUNCH,
  applySleighUpgrade,
  buildOccupancySet,
  calculateDeliveryRewards,
  createStarterTray,
  getCityForRoute,
  getCurrentWeight,
  getSleighSpec,
  getValidationMessage,
  pickReplacementGift,
  rotateGiftInstance,
  validatePlacement,
} from './game/rules';
import type {
  DeliverySummary,
  GameScreenState,
  GiftInstance,
  GridCoord,
  PlacedGiftRecord,
  PlacementValidation,
} from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { HudOverlay } from './components/HudOverlay';
import { DeliveryModal } from './components/DeliveryModal';
import { PauseModal } from './components/PauseModal';

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export default function App() {
  const [screenState, setScreenState] = useState<GameScreenState>(() =>
    shouldAutostart() ? 'playing' : 'title'
  );
  const [routeIndex, setRouteIndex] = useState(0);
  const [levelIndex, setLevelIndex] = useState(0);
  const [coins, setCoins] = useState(0);
  const [spirit, setSpirit] = useState(0);
  const [tray, setTray] = useState<GiftInstance[]>(() => createStarterTray());
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [placedGifts, setPlacedGifts] = useState<PlacedGiftRecord[]>([]);
  const [isFlying, setIsFlying] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hoverValidation, setHoverValidation] = useState<PlacementValidation | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [deliverySummary, setDeliverySummary] = useState<DeliverySummary | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SleighScene | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const spec = useMemo(() => getSleighSpec(levelIndex), [levelIndex]);
  const city = useMemo(() => getCityForRoute(routeIndex), [routeIndex]);
  const occupancy = useMemo(() => buildOccupancySet(placedGifts), [placedGifts]);
  const currentWeight = useMemo(() => getCurrentWeight(placedGifts), [placedGifts]);
  const selectedGift = tray[selectedSlot] ?? null;

  // Keep mutable refs for stable Three.js callbacks (never tear down WebGL canvas on React updates)
  const latestStateRef = useRef({
    screenState,
    spec,
    levelIndex,
    routeIndex,
    tray,
    selectedSlot,
    placedGifts,
    occupancy,
    currentWeight,
    isFlying,
  });
  latestStateRef.current = {
    screenState,
    spec,
    levelIndex,
    routeIndex,
    tray,
    selectedSlot,
    placedGifts,
    occupancy,
    currentWeight,
    isFlying,
  };

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  }, []);

  // Mirror game state to document.body.dataset.state for shell consistency & testability
  useEffect(() => {
    const bodyState = screenState === 'delivery' ? 'gameover' : screenState;
    document.body.dataset.state = bodyState;
  }, [screenState]);

  const handleAttemptPlace = useCallback(
    (anchor: GridCoord) => {
      const cur = latestStateRef.current;
      if (cur.screenState !== 'playing' || cur.isFlying) return;

      const gift = cur.tray[cur.selectedSlot];
      if (!gift) return;

      const check = validatePlacement(
        gift,
        anchor,
        cur.spec,
        cur.occupancy,
        cur.currentWeight
      );

      if (!check.valid) {
        sleighAudio.playError();
        showToast(getValidationMessage(check.reason));
        return;
      }

      const absoluteCells = gift.cells.map(
        ([dx, dy, dz]) => [anchor.gx + dx, anchor.gy + dy, anchor.gz + dz] as [number, number, number]
      );

      const newRecord: PlacedGiftRecord = {
        instanceId: gift.instanceId,
        templateId: gift.id,
        name: gift.name,
        weight: gift.weight,
        value: gift.value,
        color: gift.color,
        ribbon: gift.ribbon,
        anchor,
        cells: absoluteCells,
      };

      setPlacedGifts((prev) => [...prev, newRecord]);
      setTray((prev) => {
        const next = [...prev];
        next[cur.selectedSlot] = pickReplacementGift();
        return next;
      });
      setHoverValidation(null);
      sleighAudio.playPlace(anchor.gy);
    },
    [showToast]
  );

  const handleTakeoffComplete = useCallback(() => {
    const cur = latestStateRef.current;
    const summary = calculateDeliveryRewards(cur.placedGifts, cur.spec, cur.routeIndex);
    setCoins((prev) => prev + summary.coinsEarned);
    setSpirit((prev) => prev + summary.spiritEarned);
    setDeliverySummary(summary);
    setScreenState('delivery');
  }, []);

  const handleLandingComplete = useCallback(() => {
    setIsFlying(false);
  }, []);

  // Mount Three.js scene ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let engine: SleighScene | null = null;
    try {
      const cur = latestStateRef.current;
      engine = new SleighScene(
        mount,
        {
          screenState: cur.screenState,
          spec: cur.spec,
          levelIndex: cur.levelIndex,
          selectedGift: cur.tray[cur.selectedSlot] ?? null,
          placedGifts: cur.placedGifts,
          occupancy: cur.occupancy,
          currentWeight: cur.currentWeight,
          skyTint: getCityForRoute(cur.routeIndex).skyTint,
        },
        {
          onHoverChange: (_coord, validation) => {
            setHoverValidation(validation);
          },
          onAttemptPlace: (coord) => {
            handleAttemptPlace(coord);
          },
          onTakeoffComplete: () => {
            handleTakeoffComplete();
          },
          onLandingComplete: () => {
            handleLandingComplete();
          },
          onWebGLFallback: () => {
            setWebglUnavailable(true);
          },
        }
      );
      sceneRef.current = engine;
    } catch {
      setWebglUnavailable(true);
    }

    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      engine?.dispose();
      sceneRef.current = null;
    };
  }, [handleAttemptPlace, handleTakeoffComplete, handleLandingComplete]);

  // Push discrete state snapshots to the running Three.js engine
  useEffect(() => {
    sceneRef.current?.syncState({
      screenState,
      spec,
      levelIndex,
      selectedGift,
      placedGifts,
      occupancy,
      currentWeight,
      skyTint: city.skyTint,
    });
  }, [screenState, spec, levelIndex, selectedGift, placedGifts, occupancy, currentWeight, city.skyTint]);

  // UI Handlers
  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setScreenState('playing');
    showToast('Toca la cuadrícula del trineo para cargar');
  }, [showToast]);

  const handleRotate = useCallback(() => {
    if (screenState !== 'playing' || isFlying) return;
    setTray((prev) =>
      prev.map((item, idx) => (idx === selectedSlot ? rotateGiftInstance(item) : item))
    );
    sleighAudio.playRotate();
  }, [screenState, isFlying, selectedSlot]);

  const handleUndo = useCallback(() => {
    if (screenState !== 'playing' || isFlying || placedGifts.length === 0) return;
    setPlacedGifts((prev) => prev.slice(0, -1));
    sleighAudio.playUndo();
  }, [screenState, isFlying, placedGifts.length]);

  const handleSelectSlot = useCallback(
    (idx: number) => {
      if (isFlying) return;
      setSelectedSlot(idx);
      sleighAudio.playRotate();
    },
    [isFlying]
  );

  const handleLaunch = useCallback(() => {
    if (screenState !== 'playing' || isFlying || placedGifts.length < MIN_GIFTS_TO_LAUNCH) return;
    setIsFlying(true);
    setHoverValidation(null);
    setToastMessage(null);
    sleighAudio.playTakeoff();
    sceneRef.current?.startTakeoff();
  }, [screenState, isFlying, placedGifts.length]);

  const handleUpgrade = useCallback(() => {
    const result = applySleighUpgrade(coins, levelIndex);
    if (!result.upgraded) return;
    setCoins(result.coins);
    setLevelIndex(result.levelIndex);
    sleighAudio.playUpgrade();
    showToast('¡Trineo mejorado con mayor capacidad!');
  }, [coins, levelIndex, showToast]);

  const handleNextCity = useCallback(() => {
    setDeliverySummary(null);
    setPlacedGifts([]);
    setTray(createStarterTray());
    setSelectedSlot(0);
    setRouteIndex((prev) => prev + 1);
    setScreenState('playing');
    setIsFlying(true);
    sceneRef.current?.startLanding();
    const nextName = getCityForRoute(routeIndex + 1).name;
    showToast(`Preparando carga para ${nextName}`);
  }, [routeIndex, showToast]);

  const handleToggleCamera = useCallback(() => {
    sceneRef.current?.cycleCameraAngle();
    sleighAudio.playRotate();
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      sleighAudio.enabled = next;
      return next;
    });
  }, []);

  const handleRestartRoute = useCallback(() => {
    setPlacedGifts([]);
    setTray(createStarterTray());
    setSelectedSlot(0);
    setIsFlying(false);
    sceneRef.current?.resetToDocked();
    setScreenState('playing');
    showToast('Trineo vaciado');
  }, [showToast]);

  const handleReturnTitle = useCallback(() => {
    setIsFlying(false);
    sceneRef.current?.resetToDocked();
    setScreenState('title');
  }, []);

  // Global keyboard shortcuts (Title Enter/Space, Playing R/Z/C/M/Arrows/Space/Esc, Pause Esc/P)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (screenState === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (screenState === 'paused') {
        if (e.key === 'Escape' || key === 'p') {
          e.preventDefault();
          setScreenState('playing');
        }
        return;
      }

      if (screenState === 'delivery') {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleNextCity();
        }
        return;
      }

      // Playing state controls
      if (e.key === 'Escape' || key === 'p') {
        e.preventDefault();
        if (!isFlying) setScreenState('paused');
      } else if (key === 'r') {
        e.preventDefault();
        handleRotate();
      } else if (key === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (key === 'c') {
        e.preventDefault();
        handleToggleCamera();
      } else if (key === 'm') {
        e.preventDefault();
        handleToggleSound();
      } else if (key === '1' || key === '2' || key === '3') {
        handleSelectSlot(Number(key) - 1);
      } else if (e.key === 'ArrowLeft' || key === 'a') {
        sceneRef.current?.nudgeCursor(-1, 0);
      } else if (e.key === 'ArrowRight' || key === 'd') {
        sceneRef.current?.nudgeCursor(1, 0);
      } else if (e.key === 'ArrowUp' || key === 'w') {
        sceneRef.current?.nudgeCursor(0, -1);
      } else if (e.key === 'ArrowDown' || key === 's') {
        sceneRef.current?.nudgeCursor(0, 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        sceneRef.current?.placeAtCurrentCursor();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screenState,
    isFlying,
    handleStart,
    handleNextCity,
    handleRotate,
    handleUndo,
    handleToggleCamera,
    handleToggleSound,
    handleSelectSlot,
  ]);

  return (
    <main className="relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-[#0b132b] bg-[radial-gradient(ellipse_at_top,_rgba(30,52,102,0.48)_0%,_#0b132b_70%)]">
      {/* Centered Mobile-First 9:16 Stage (max-width: 430px; height: 100vh) */}
      <div
        data-testid="mobile-stage"
        className="relative h-dvh w-full max-w-[430px] overflow-hidden bg-[#0b132b] shadow-[0_0_70px_rgba(0,0,0,0.85),0_0_0_1px_rgba(246,196,83,0.14)]"
      >
        {/* Dedicated isolated WebGL mount node */}
        <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

        {/* Graceful WebGL fallback if graphics context is unavailable */}
        {webglUnavailable && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0b132b] p-6 text-center">
            <h2 className="font-display text-xl font-bold text-[#fde68a]">
              Vista 3D no disponible
            </h2>
            <p className="mt-2 text-sm text-[#cbd5e1]">
              Tu navegador suspendió el contexto WebGL. Recarga la página para restaurar el trineo en 3D.
            </p>
          </div>
        )}

        {screenState === 'title' && <TitleOverlay onStart={handleStart} />}

        {screenState !== 'title' && (
          <HudOverlay
            routeNumber={routeIndex + 1}
            cityName={city.name}
            spec={spec}
            usedCells={occupancy.size}
            currentWeight={currentWeight}
            coins={coins}
            spirit={spirit}
            tray={tray}
            selectedSlot={selectedSlot}
            placedCount={placedGifts.length}
            isFlying={isFlying}
            soundEnabled={soundEnabled}
            hoverValidation={hoverValidation}
            toastMessage={toastMessage}
            onSelectSlot={handleSelectSlot}
            onRotate={handleRotate}
            onUndo={handleUndo}
            onLaunch={handleLaunch}
            onToggleCamera={handleToggleCamera}
            onToggleSound={handleToggleSound}
            onPause={() => {
              if (!isFlying) setScreenState('paused');
            }}
          />
        )}

        {screenState === 'paused' && (
          <PauseModal
            cityName={city.name}
            routeNumber={routeIndex + 1}
            onResume={() => setScreenState('playing')}
            onRestartRoute={handleRestartRoute}
            onReturnTitle={handleReturnTitle}
          />
        )}

        {screenState === 'delivery' && deliverySummary && (
          <DeliveryModal
            summary={deliverySummary}
            coins={coins}
            levelIndex={levelIndex}
            currentSpec={spec}
            onUpgrade={handleUpgrade}
            onNextCity={handleNextCity}
          />
        )}
      </div>
    </main>
  );
}
