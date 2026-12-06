interface PauseModalProps {
  cityName: string;
  routeNumber: number;
  onResume: () => void;
  onRestartRoute: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  cityName,
  routeNumber,
  onResume,
  onRestartRoute,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#060b1c]/82 p-5"
    >
      <div className="flex w-full max-w-[330px] flex-col gap-3 rounded-2xl border border-[#f6c453]/35 bg-[#101a38] p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div>
          <p className="text-[11px] font-bold tracking-widest text-[#f6c453] uppercase">
            Ruta {routeNumber} · {cityName}
          </p>
          <h2 id="pause-modal-title" className="font-display mt-1 text-[24px] font-bold text-[#fff8e7]">
            Juego en Pausa
          </h2>
        </div>

        <div className="mt-2 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[46px] w-full cursor-pointer rounded-xl border border-[#fde68a]/60 bg-[#e6aa2e] px-4 py-2.5 text-[14px] font-extrabold text-[#1a0e05] transition-colors hover:bg-[#f2ba42]"
          >
            Reanudar
          </button>
          <button
            type="button"
            onClick={onRestartRoute}
            className="min-h-[44px] w-full cursor-pointer rounded-xl border border-white/15 bg-[#162348] px-4 py-2.5 text-[14px] font-bold text-[#e2e8f0] transition-colors hover:border-[#f6c453]/50"
          >
            Vaciar Trineo
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="min-h-[44px] w-full cursor-pointer rounded-xl border border-white/10 bg-transparent px-4 py-2.5 text-[13px] font-semibold text-[#94a3b8] transition-colors hover:text-white"
          >
            Pantalla de Título
          </button>
        </div>
      </div>
    </div>
  );
}
