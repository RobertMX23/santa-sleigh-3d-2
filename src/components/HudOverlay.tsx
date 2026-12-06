import type {
  GiftInstance,
  PlacementValidation,
  SleighSpec,
} from '../game/types';
import { MIN_GIFTS_TO_LAUNCH, getTotalCells, getValidationMessage } from '../game/rules';
import { GiftShapeIcon } from './GiftShapeIcon';

interface HudOverlayProps {
  routeNumber: number;
  cityName: string;
  spec: SleighSpec;
  usedCells: number;
  currentWeight: number;
  coins: number;
  spirit: number;
  tray: GiftInstance[];
  selectedSlot: number;
  placedCount: number;
  isFlying: boolean;
  soundEnabled: boolean;
  hoverValidation: PlacementValidation | null;
  toastMessage: string | null;
  onSelectSlot: (index: number) => void;
  onRotate: () => void;
  onUndo: () => void;
  onLaunch: () => void;
  onToggleCamera: () => void;
  onToggleSound: () => void;
  onPause: () => void;
}

export function HudOverlay({
  routeNumber,
  cityName,
  spec,
  usedCells,
  currentWeight,
  coins,
  spirit,
  tray,
  selectedSlot,
  placedCount,
  isFlying,
  soundEnabled,
  hoverValidation,
  toastMessage,
  onSelectSlot,
  onRotate,
  onUndo,
  onLaunch,
  onToggleCamera,
  onToggleSound,
  onPause,
}: HudOverlayProps) {
  const totalCells = getTotalCells(spec);
  const capPct = Math.min(100, (usedCells / totalCells) * 100);
  const weightPct = Math.min(100, (currentWeight / spec.maxWeight) * 100);
  const isWeightNearLimit = weightPct >= 90;
  const canLaunch = placedCount >= MIN_GIFTS_TO_LAUNCH && !isFlying;

  const statusLine =
    toastMessage ??
    (hoverValidation && !hoverValidation.valid
      ? getValidationMessage(hoverValidation.reason)
      : null);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5">
      {/* TOP WORLD-MATCHED WORKSHOP LEDGER HUD (solid rgba, zero backdrop-blur) */}
      <section
        aria-label="Estado del trineo"
        className="pointer-events-auto rounded-2xl border border-[#f6c453]/30 bg-[#0d1630]/92 px-3 py-2.5 shadow-[0_8px_24px_rgba(4,9,24,0.65)]"
      >
        {/* Row 1: Route destination + Economy counters + Compact utility icons */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-semibold tracking-wider text-[#f6c453] uppercase">
              Ruta {routeNumber} · Nv.{spec.level}
            </div>
            <div
              data-testid="hud-city"
              className="font-display truncate text-[16px] leading-tight font-bold text-[#fff8e7]"
            >
              {cityName}
            </div>
          </div>

          {/* Clean unboxed tabular economy figures */}
          <div className="flex shrink-0 items-center gap-3 text-right">
            <div>
              <div className="text-[9px] font-semibold tracking-wider text-[#94a3b8] uppercase">
                Monedas
              </div>
              <div
                data-testid="hud-coins"
                className="font-mono-num text-[14px] leading-tight font-bold text-[#fde047]"
              >
                ${Math.round(coins)}
              </div>
            </div>
            <div className="h-6 w-px bg-white/10" aria-hidden="true" />
            <div>
              <div className="text-[9px] font-semibold tracking-wider text-[#94a3b8] uppercase">
                Espíritu
              </div>
              <div
                data-testid="hud-spirit"
                className="font-mono-num text-[14px] leading-tight font-bold text-[#7dd3fc]"
              >
                {Math.round(spirit)}
              </div>
            </div>
          </div>

          {/* Utility Icon Strip (Camera, Sound, Pause) */}
          <div className="ml-1 flex shrink-0 items-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Cambiar ángulo de cámara"
              title="Cambiar ángulo (C)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleCamera();
              }}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-[#162348] text-[#e2e8f0] transition-colors hover:border-[#f6c453]/50 hover:text-[#fde68a]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              </svg>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
              title={soundEnabled ? 'Silenciar (M)' : 'Activar sonido (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleSound();
              }}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-[#162348] text-[#e2e8f0] transition-colors hover:border-[#f6c453]/50 hover:text-[#fde68a]"
            >
              {soundEnabled ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </svg>
              )}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pausar juego"
              title="Pausar (Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-[#162348] text-[#e2e8f0] transition-colors hover:border-[#f6c453]/50 hover:text-[#fde68a]"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>
          </div>
        </div>

        {/* Row 2: Capacity & Weight gauges */}
        <div className="mt-2 grid grid-cols-2 gap-3 border-t border-white/8 pt-2">
          <div>
            <div className="flex items-baseline justify-between text-[11px]">
              <span className="font-medium text-[#94a3b8]">Capacidad</span>
              <span
                data-testid="hud-capacity"
                className="font-mono-num font-bold text-[#f8fafc]"
              >
                {usedCells} / {totalCells} celdas
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#22c55e] transition-all duration-200"
                style={{ width: `${capPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between text-[11px]">
              <span className="font-medium text-[#94a3b8]">Peso</span>
              <span
                data-testid="hud-weight"
                className={`font-mono-num font-bold ${isWeightNearLimit ? 'text-[#fca5a5]' : 'text-[#f8fafc]'}`}
              >
                {currentWeight} / {spec.maxWeight} kg
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  isWeightNearLimit ? 'bg-[#ef4444]' : 'bg-[#f59e0b]'
                }`}
                style={{ width: `${weightPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* NON-INTRUSIVE CONTEXTUAL FEEDBACK LINE (only visible on validation warning or toast) */}
      <div className="flex justify-center px-3">
        {statusLine && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-[#f6c453]/40 bg-[#0d1630]/94 px-3 py-1.5 text-center text-[12px] font-semibold text-[#fef3c7] shadow-[0_6px_18px_rgba(0,0,0,0.5)]"
          >
            {statusLine}
          </div>
        )}
      </div>

      {/* UNIFIED BOTTOM LOADING DOCK */}
      <section
        aria-label="Controles de carga y bandeja de regalos"
        className="pointer-events-auto flex flex-col gap-2 rounded-2xl border border-[#f6c453]/25 bg-[#0d1630]/92 p-2.5 shadow-[0_-8px_28px_rgba(4,9,24,0.7)]"
      >
        {/* Row 1: Rotate + Undo controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isFlying}
            onClick={onRotate}
            className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f6c453]/45 bg-[#18264e] px-3 py-2 text-[13px] font-bold whitespace-nowrap text-[#fde68a] transition-colors hover:bg-[#1f3164] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
            <span>Rotar Pieza (90°)</span>
          </button>

          <button
            type="button"
            disabled={placedCount === 0 || isFlying}
            onClick={onUndo}
            className="flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/14 bg-[#142042] px-3.5 py-2 text-[12px] font-semibold whitespace-nowrap text-[#cbd5e1] transition-colors hover:border-white/30 hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 14 4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11" />
            </svg>
            <span>Deshacer</span>
          </button>
        </div>

        {/* Row 2: 3 Modular Gift Slots */}
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Bandeja de regalos">
          {tray.map((gift, idx) => {
            const isSelected = selectedSlot === idx;
            return (
              <button
                key={gift.instanceId}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${gift.name}, ${gift.weight} kg, $${gift.value}`}
                disabled={isFlying}
                onClick={() => onSelectSlot(idx)}
                className={`flex min-h-[82px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-1.5 transition-all duration-150 active:scale-[0.97] ${
                  isSelected
                    ? 'border-[#f6c453] bg-[#1d2e5e] shadow-[0_0_0_1px_rgba(246,196,83,0.4)]'
                    : 'border-white/10 bg-[#121e3e] hover:border-white/25'
                }`}
              >
                <GiftShapeIcon gift={gift} />
                <span className="max-w-full truncate text-[11px] font-bold text-[#f8fafc]">
                  {gift.name}
                </span>
                <span className="font-mono-num flex items-center gap-1.5 text-[10px] font-semibold">
                  <span className="text-[#cbd5e1]">{gift.weight}kg</span>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="text-[#fde047]">${gift.value}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 3: Primary Launch CTA */}
        <button
          type="button"
          data-testid="btn-launch"
          disabled={!canLaunch}
          onClick={onLaunch}
          className={`min-h-[48px] w-full rounded-xl px-4 py-3 text-[15px] font-extrabold tracking-wide whitespace-nowrap transition-transform duration-150 ${
            canLaunch
              ? 'cursor-pointer border border-[#fde68a]/70 bg-[#e6aa2e] text-[#1a0e05] shadow-[0_6px_20px_rgba(230,170,46,0.35)] hover:bg-[#f2ba42] active:scale-[0.98]'
              : 'cursor-not-allowed border border-white/10 bg-[#182444] text-[#94a3b8]'
          }`}
        >
          {isFlying
            ? 'Entregando regalos...'
            : placedCount >= MIN_GIFTS_TO_LAUNCH
              ? `¡Despegar y Entregar! (${placedCount} regalos)`
              : `¡Despegar y Entregar! (${placedCount}/${MIN_GIFTS_TO_LAUNCH} regalos)`}
        </button>
      </section>
    </div>
  );
}
