import type { DeliverySummary, SleighSpec } from '../game/types';
import { SLEIGH_LEVELS, canUpgradeSleigh, getTotalCells } from '../game/rules';

interface DeliveryModalProps {
  summary: DeliverySummary;
  coins: number;
  levelIndex: number;
  currentSpec: SleighSpec;
  onUpgrade: () => void;
  onNextCity: () => void;
}

export function DeliveryModal({
  summary,
  coins,
  levelIndex,
  currentSpec,
  onUpgrade,
  onNextCity,
}: DeliveryModalProps) {
  const nextSpec = SLEIGH_LEVELS[levelIndex + 1] ?? null;
  const upgradeAffordable = canUpgradeSleigh(coins, levelIndex);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delivery-modal-title"
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#060b1c]/82 p-4"
    >
      <div className="flex w-full max-w-[380px] flex-col gap-4 rounded-2xl border border-[#f6c453]/45 bg-[#101a38] p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div>
          <p className="text-[11px] font-bold tracking-widest text-[#86efac] uppercase">
            Ruta {summary.routeNumber} Completada
          </p>
          <h2
            id="delivery-modal-title"
            className="font-display mt-1 text-[23px] leading-tight font-bold text-[#fff8e7]"
          >
            ¡{summary.cityName} iluminada!
          </h2>
        </div>

        {/* 4 Tabular Mastery Metrics */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-[#162348] px-3 py-2.5">
            <div className="text-[11px] font-medium text-[#94a3b8]">Eficiencia</div>
            <div className="font-mono-num mt-0.5 text-[18px] font-bold text-[#fff8e7]">
              {summary.efficiencyPct}%
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#162348] px-3 py-2.5">
            <div className="text-[11px] font-medium text-[#94a3b8]">Regalos</div>
            <div className="font-mono-num mt-0.5 text-[18px] font-bold text-[#fff8e7]">
              {summary.giftsDelivered}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#162348] px-3 py-2.5">
            <div className="text-[11px] font-medium text-[#94a3b8]">Monedas</div>
            <div
              data-testid="modal-coins-earned"
              className="font-mono-num mt-0.5 text-[18px] font-bold text-[#fde047]"
            >
              +${summary.coinsEarned}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#162348] px-3 py-2.5">
            <div className="text-[11px] font-medium text-[#94a3b8]">Espíritu</div>
            <div
              data-testid="modal-spirit-earned"
              className="font-mono-num mt-0.5 text-[18px] font-bold text-[#7dd3fc]"
            >
              +{summary.spiritEarned}
            </div>
          </div>
        </div>

        {/* Sleigh Upgrade Workshop Section */}
        <div className="flex flex-col gap-2.5 rounded-xl border border-[#f6c453]/35 bg-[#192444] p-3.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-[#fde68a]">Taller del Polo Norte</span>
            <span className="font-mono-num font-bold text-[#fde047]">Saldo: ${coins}</span>
          </div>

          {nextSpec ? (
            <>
              <p className="text-left text-[12px] leading-snug text-[#cbd5e1]">
                Nivel {nextSpec.level} ({nextSpec.label}):{' '}
                <strong className="font-mono-num text-white">
                  {nextSpec.w}×{nextSpec.l}×{nextSpec.h}
                </strong>{' '}
                ({getTotalCells(nextSpec)} celdas · {nextSpec.maxWeight} kg)
              </p>
              <button
                type="button"
                data-testid="btn-upgrade"
                disabled={!upgradeAffordable}
                onClick={onUpgrade}
                className={`min-h-[44px] w-full rounded-xl px-4 py-2.5 text-[13px] font-extrabold whitespace-nowrap transition-transform duration-150 ${
                  upgradeAffordable
                    ? 'cursor-pointer border border-[#f6c453] bg-[#f6c453]/20 text-[#fde68a] hover:bg-[#f6c453]/30 active:scale-[0.98]'
                    : 'cursor-not-allowed border border-white/10 bg-[#121c38] text-[#94a3b8]'
                }`}
              >
                Mejorar Trineo (+Capacidad) — ${currentSpec.upgradeCost}
              </button>
            </>
          ) : (
            <p className="text-[12px] font-semibold text-[#86efac]">
              Trineo al Nivel Máximo ({currentSpec.w}×{currentSpec.l}×{currentSpec.h} ·{' '}
              {currentSpec.maxWeight} kg)
            </p>
          )}
        </div>

        {/* Next City Primary Action */}
        <button
          type="button"
          data-start="true"
          data-testid="btn-next-city"
          onClick={onNextCity}
          className="min-h-[48px] w-full cursor-pointer rounded-xl border border-[#86efac]/50 bg-[#15803d] px-4 py-3 text-[15px] font-extrabold whitespace-nowrap text-white shadow-[0_8px_22px_rgba(21,128,61,0.38)] transition-transform duration-150 hover:bg-[#16a34a] active:scale-[0.98]"
        >
          Siguiente Ruta: {summary.nextCityName} →
        </button>
      </div>
    </div>
  );
}
