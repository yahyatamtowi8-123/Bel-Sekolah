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
      {/* Top-right atmospheric glow */}
      <div
        className="absolute -top-32 -right-24 h-[460px] w-[460px] rounded-full blur-3xl animate-gentle-drift"
        style={{
          background: 'radial-gradient(circle, var(--app-accent-glow) 0%, transparent 70%)',
        }}
      />

      {/* Bottom-left secondary glow */}
      <div
        className="absolute -bottom-36 -left-24 h-[420px] w-[420px] rounded-full blur-3xl animate-gentle-drift"
        style={{
          animationDelay: '-7s',
          background:
            'radial-gradient(circle, var(--app-accent-secondary) 0%, transparent 72%)',
        }}
      />

      {accent === 'acoustic_waves' && (
        <svg
          className={`absolute right-[-6%] top-[-4%] w-[580px] h-[580px] ${
            isDark ? 'text-sky-400/12' : 'text-blue-600/10'
          }`}
          viewBox="0 0 400 400"
          fill="none"
        >
          <circle
            cx="260"
            cy="140"
            r="70"
            stroke="currentColor"
            strokeWidth="1.2"
            className="animate-pulse-ring-slow"
            style={{ transformOrigin: '260px 140px' }}
          />
          <circle
            cx="260"
            cy="140"
            r="120"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
          <circle
            cx="260"
            cy="140"
            r="175"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <circle
            cx="260"
            cy="140"
            r="230"
            stroke="currentColor"
            strokeWidth="0.75"
            strokeDasharray="4 8"
          />
        </svg>
      )}

      {accent === 'geometric_grid' && (
        <div
          className="absolute inset-0"
          style={{
            opacity: isDark ? 0.14 : 0.28,
            backgroundImage: isDark
              ? 'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)'
              : 'radial-gradient(rgba(100, 116, 139, 0.28) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
            maskImage:
              'radial-gradient(ellipse 85% 75% at 70% 20%, #000 35%, transparent 90%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 85% 75% at 70% 20%, #000 35%, transparent 90%)',
          }}
        />
      )}
    </div>
  );
}
