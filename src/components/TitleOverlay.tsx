interface TitleOverlayProps {
  onStart: () => void;
}

export function TitleOverlay({ onStart }: TitleOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-5 pt-7 pb-6">
      {/* Upper Negative-Space Title Crest */}
      <div className="flex flex-col items-center text-center">
        {/* Bespoke North Pole Brass Sleigh & Compass Crest SVG */}
        <svg
          width="64"
          height="42"
          viewBox="0 0 64 42"
          fill="none"
          aria-hidden="true"
          className="mb-2 drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
        >
          {/* North Star */}
          <path
            d="M32 2L34.4 9.6L42 12L34.4 14.4L32 22L29.6 14.4L22 12L29.6 9.6L32 2Z"
            fill="#F6C453"
            stroke="#3B1D0A"
            strokeWidth="1"
          />
          {/* Winged Golden Sleigh Runner Flourish */}
          <path
            d="M8 31C14 35 22 36 32 36C42 36 50 35 56 31"
            stroke="#F6C453"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M56 31C59 29 60.5 25.5 58 23.5C56 22 53.5 23.5 54 26"
            stroke="#FDE68A"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M8 31C5 29 3.5 25.5 6 23.5C8 22 10.5 23.5 10 26"
            stroke="#FDE68A"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Decorative Pine Sprig Dots */}
          <circle cx="20" cy="12" r="1.4" fill="#FDE68A" fillOpacity="0.7" />
          <circle cx="44" cy="12" r="1.4" fill="#FDE68A" fillOpacity="0.7" />
        </svg>

        <h1 className="font-display hud-stroke text-balance text-[30px] leading-[1.08] font-bold tracking-tight text-[#fff8e7]">
          Santa&apos;s Sleigh
          <span className="block text-[#f6c453]">Logistics 3D</span>
        </h1>
        <p className="hud-stroke mt-2 max-w-[290px] text-[13px] leading-snug font-medium text-[#cbd5e1]">
          Empaca regalos modulares en 3D, equilibra el peso y reparte espíritu navideño por el mundo.
        </p>
      </div>

      {/* Lower Action Anchor leaving central 3D sleigh completely unobstructed */}
      <div className="pointer-events-auto flex flex-col items-center gap-3">
        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="min-h-[48px] w-full max-w-[320px] cursor-pointer rounded-xl border border-[#fde68a]/65 bg-[#e6aa2e] px-6 py-3 text-[15px] font-extrabold tracking-wide text-[#1a0e05] shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition-transform duration-150 hover:bg-[#f2ba42] active:scale-[0.98]"
        >
          Comenzar Ruta
        </button>

        <p className="hud-stroke text-center text-[11px] font-medium tracking-wide text-[#cbd5e1]/85">
          Toca o haz clic para cargar · R Rotar · Esc Pausa
        </p>
      </div>
    </div>
  );
}
