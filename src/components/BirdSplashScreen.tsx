import { useEffect, useState } from 'react';

interface BirdSplashScreenProps {
  onDone: () => void;
}

/**
 * Fast (~1.25s) HUMMi launch splash screen:
 * A bright green parakeet flies rapidly upward from the bottom edge,
 * gripping and pulling the curved bottom edge of the dark splash curtain
 * upward with its feet until it flies off and reveals the Home screen.
 */
export function BirdSplashScreen({ onDone }: BirdSplashScreenProps) {
  const [stage, setStage] = useState<'enter' | 'lift' | 'exit'>('enter');

  useEffect(() => {
    const t1 = window.setTimeout(() => setStage('lift'), 120);
    const t2 = window.setTimeout(() => setStage('exit'), 980);
    const t3 = window.setTimeout(() => onDone(), 1260);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[120] pointer-events-none overflow-hidden transition-opacity duration-300 ${
        stage === 'exit' ? 'opacity-0' : 'opacity-100'
      }`}
      aria-hidden="true"
    >
      {/* Curtain pulled upward from bottom edge with subtle curved bend where the bird grips it */}
      <div
        className="absolute inset-0 transition-transform ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          transform: stage === 'enter' ? 'translateY(0%)' : 'translateY(-118%)',
          transitionDuration: '920ms',
        }}
      >
        <div className="relative w-full h-full bg-[#0B141A] flex flex-col items-center justify-center">
          <div className="flex flex-col items-center gap-3 -translate-y-4">
            <span className="text-4xl font-extrabold tracking-tight text-[#25D366] drop-shadow-[0_0_24px_rgba(37,211,102,0.35)]">
              HUMMi
            </span>
            <div className="h-1 w-14 rounded-full bg-[#00A884]/70" />
          </div>

          {/* Bent bottom edge pulled by the bird's feet */}
          <svg
            viewBox="0 0 1440 120"
            preserveAspectRatio="none"
            className="absolute -bottom-[86px] left-0 right-0 w-full h-[90px] block"
          >
            <path
              d="M0,0 L1440,0 L1440,18 Q1080,26 720,96 Q360,26 0,18 Z"
              fill="#0B141A"
            />
            <path
              d="M0,18 Q360,26 720,96 Q1080,26 1440,18"
              fill="none"
              stroke="rgba(37,211,102,0.35)"
              strokeWidth="3"
            />
          </svg>

          {/* Green bird gripping the bent edge with its feet and flapping fast */}
          <div
            className="absolute -bottom-[114px] left-1/2 -translate-x-1/2 flex flex-col items-center"
            style={{
              filter: 'drop-shadow(0 6px 14px rgba(37, 211, 102, 0.45))',
            }}
          >
            <svg width="78" height="72" viewBox="0 0 78 72" fill="none">
              {/* Claws gripping upward onto the curtain edge */}
              <path
                d="M32 22 L30 10 M34 11 L30 10 L27 12 M46 22 L48 10 M44 11 L48 10 L51 12"
                stroke="#FACC15"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Left flapping wing */}
              <g className="hummi-splash-wing-left" style={{ transformOrigin: '30px 36px' }}>
                <path
                  d="M30 34 C14 22 4 30 6 44 C15 44 24 42 32 40 Z"
                  fill="#16A34A"
                />
                <path d="M26 35 C16 28 9 32 10 40" stroke="#86EFAC" strokeWidth="1.8" strokeLinecap="round" />
              </g>
              {/* Right flapping wing */}
              <g className="hummi-splash-wing-right" style={{ transformOrigin: '48px 36px' }}>
                <path
                  d="M48 34 C64 22 74 30 72 44 C63 44 54 42 46 40 Z"
                  fill="#16A34A"
                />
                <path d="M52 35 C62 28 69 32 68 40" stroke="#86EFAC" strokeWidth="1.8" strokeLinecap="round" />
              </g>
              {/* Tail feathers */}
              <path d="M35 52 L30 68 L39 62 L48 68 L43 52 Z" fill="#15803D" />
              {/* Bird body */}
              <ellipse cx="39" cy="39" rx="13" ry="15" fill="#25D366" />
              <ellipse cx="39" cy="41" rx="8.5" ry="10.5" fill="#4ADE80" opacity="0.65" />
              {/* Head */}
              <circle cx="39" cy="24" r="9.5" fill="#25D366" />
              {/* Eyes */}
              <circle cx="35.5" cy="22.5" r="1.7" fill="#0B141A" />
              <circle cx="42.5" cy="22.5" r="1.7" fill="#0B141A" />
              <circle cx="35" cy="22" r="0.6" fill="#FFFFFF" />
              <circle cx="42" cy="22" r="0.6" fill="#FFFFFF" />
              {/* Beak */}
              <path d="M36 25.5 L39 29.5 L42 25.5 Z" fill="#FACC15" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
