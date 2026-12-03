import type { BackgroundAccentId } from '../types/bell';

interface BackgroundAccentLayerProps {
  accent: BackgroundAccentId;
  isDark?: boolean;
}

export function BackgroundAccentLayer({
  accent,
  isDark = false,
}: BackgroundAccentLayerProps) {
  if (accent === 'clean_minimal') {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="background-accent-layer"
      data-accent={accent}
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {/* Primary drifting aurora glow */}
      <div
        className="absolute -top-36 -right-24 h-[520px] w-[520px] rounded-full blur-3xl animate-gentle-drift"
        style={{
          background:
            'radial-gradient(circle, var(--app-accent-glow) 0%, transparent 70%)',
        }}
      />

      {/* Counter-drifting secondary atmospheric glow */}
      <div
        className="absolute -bottom-40 -left-24 h-[480px] w-[480px] rounded-full blur-3xl animate-aurora-counter"
        style={{
          background:
            'radial-gradient(circle, var(--app-accent-secondary) 0%, transparent 72%)',
        }}
      />

      {/* Center subtle harmonic ribbon */}
      <div
        className="absolute top-[22%] left-[26%] h-[360px] w-[560px] rounded-full blur-3xl opacity-55 animate-gentle-drift"
        style={{
          animationDelay: '-9s',
          background: isDark
            ? 'radial-gradient(ellipse at center, rgba(56, 189, 248, 0.12) 0%, rgba(16, 185, 129, 0.05) 50%, transparent 75%)'
            : 'radial-gradient(ellipse at center, rgba(37, 99, 235, 0.08) 0%, rgba(16, 185, 129, 0.04) 52%, transparent 75%)',
        }}
      />

      {accent === 'mesh_aurora' && (
        <>
          {/* Flowing acoustic ribbon arcs + constellation sound beads */}
          <svg
            className={`absolute inset-0 w-full h-full ${
              isDark ? 'text-sky-400/18' : 'text-blue-600/12'
            }`}
            viewBox="0 0 1200 800"
            preserveAspectRatio="xMidYMid slice"
            fill="none"
          >
            <g className="animate-gentle-drift" style={{ transformOrigin: '600px 400px' }}>
              <path
                d="M-60 540 C 240 430, 480 650, 780 500 C 980 400, 1120 470, 1280 390"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeDasharray="6 8"
              />
              <path
                d="M-40 250 C 260 340, 520 150, 840 260 C 1020 320, 1140 210, 1260 240"
                stroke="currentColor"
                strokeWidth="1"
              />
            </g>
            <circle
              cx="190"
              cy="220"
              r="3.5"
              fill="currentColor"
              className="animate-constellation"
            />
            <circle
              cx="920"
              cy="185"
              r="4"
              fill="currentColor"
              className="animate-constellation"
              style={{ animationDelay: '-2.2s' }}
            />
            <circle
              cx="760"
              cy="610"
              r="3"
              fill="currentColor"
              className="animate-constellation"
              style={{ animationDelay: '-4.1s' }}
            />
            <circle
              cx="340"
              cy="650"
              r="4.5"
              fill="currentColor"
              className="animate-constellation"
              style={{ animationDelay: '-1.3s' }}
            />
          </svg>
        </>
      )}

      {accent === 'acoustic_waves' && (
        <>
          <svg
            className={`absolute right-[-5%] top-[-6%] w-[620px] h-[620px] ${
              isDark ? 'text-sky-400/18' : 'text-blue-600/13'
            }`}
            viewBox="0 0 400 400"
            fill="none"
          >
            <circle
              cx="260"
              cy="140"
              r="65"
              stroke="currentColor"
              strokeWidth="1.3"
              className="animate-pulse-ring-slow"
              style={{ transformOrigin: '260px 140px' }}
            />
            <circle
              cx="260"
              cy="140"
              r="95"
              stroke="currentColor"
              strokeWidth="1.1"
              className="animate-pulse-ring-slow"
              style={{ transformOrigin: '260px 140px', animationDelay: '-2.4s' }}
            />
            <g
              className="animate-harmonic-spin"
              style={{ transformOrigin: '260px 140px' }}
            >
              <circle
                cx="260"
                cy="140"
                r="130"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeDasharray="8 8"
              />
              <circle cx="390" cy="140" r="3.5" fill="currentColor" />
            </g>
            <g
              className="animate-harmonic-spin-reverse"
              style={{ transformOrigin: '260px 140px' }}
            >
              <circle
                cx="260"
                cy="140"
                r="185"
                stroke="currentColor"
                strokeWidth="0.95"
                strokeDasharray="3 9"
              />
              <circle cx="75" cy="140" r="3" fill="currentColor" />
            </g>
            <circle
              cx="260"
              cy="140"
              r="240"
              stroke="currentColor"
              strokeWidth="0.75"
              strokeDasharray="5 10"
            />
          </svg>

          {/* Subtle bottom-left counterpart chime arc */}
          <svg
            className={`absolute left-[-8%] bottom-[-10%] w-[420px] h-[420px] ${
              isDark ? 'text-emerald-400/14' : 'text-emerald-600/10'
            }`}
            viewBox="0 0 300 300"
            fill="none"
          >
            <circle
              cx="120"
              cy="180"
              r="85"
              stroke="currentColor"
              strokeWidth="1"
              className="animate-pulse-ring-slow"
              style={{ transformOrigin: '120px 180px', animationDelay: '-1.5s' }}
            />
            <circle
              cx="120"
              cy="180"
              r="135"
              stroke="currentColor"
              strokeWidth="0.9"
              strokeDasharray="6 6"
            />
          </svg>
        </>
      )}

      {accent === 'geometric_grid' && (
        <>
          <div
            className="absolute -inset-6 animate-grid-pan"
            style={{
              opacity: isDark ? 0.18 : 0.3,
              backgroundImage: isDark
                ? 'radial-gradient(rgba(148, 163, 184, 0.38) 1.2px, transparent 1.2px)'
                : 'radial-gradient(rgba(100, 116, 139, 0.3) 1.2px, transparent 1.2px)',
              backgroundSize: '28px 28px',
              maskImage:
                'radial-gradient(ellipse 90% 80% at 65% 25%, #000 40%, transparent 92%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 90% 80% at 65% 25%, #000 40%, transparent 92%)',
            }}
          />
          <svg
            className={`absolute right-8 bottom-8 w-[360px] h-[360px] ${
              isDark ? 'text-sky-400/15' : 'text-blue-600/10'
            }`}
            viewBox="0 0 240 240"
            fill="none"
          >
            <g
              className="animate-harmonic-spin"
              style={{ transformOrigin: '120px 120px' }}
            >
              <rect
                x="44"
                y="44"
                width="152"
                height="152"
                rx="22"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="6 6"
              />
              <rect
                x="76"
                y="76"
                width="88"
                height="88"
                rx="14"
                stroke="currentColor"
                strokeWidth="1"
              />
            </g>
          </svg>
        </>
      )}
    </div>
  );
}
