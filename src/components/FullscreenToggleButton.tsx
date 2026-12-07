import { Maximize2, Minimize2 } from 'lucide-react';

interface FullscreenToggleButtonProps {
  isFullscreen: boolean;
  onToggle: () => void;
  variant?: 'default' | 'compact';
  className?: string;
}

export function FullscreenToggleButton({
  isFullscreen,
  onToggle,
  variant = 'default',
  className = '',
}: FullscreenToggleButtonProps) {
  return (
    <button
      type="button"
      data-testid="global-fullscreen-btn"
      aria-pressed={isFullscreen}
      aria-label={isFullscreen ? 'Keluar dari Mode Layar Penuh' : 'Masuk ke Mode Layar Penuh'}
      title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
      onClick={onToggle}
      className={`inline-flex items-center gap-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        isFullscreen
          ? 'border-blue-600 bg-blue-50 dark:border-sky-500 dark:bg-sky-950/60 text-blue-700 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/60'
          : 'border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
      } ${
        variant === 'compact'
          ? 'px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold'
          : 'px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-sm font-semibold'
      } ${className}`}
    >
      {isFullscreen ? (
        <Minimize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">
        {isFullscreen ? 'Keluar Penuh' : 'Layar Penuh'}
      </span>
      <span className="sm:hidden">
        {isFullscreen ? 'Normal' : 'Penuh'}
      </span>
    </button>
  );
}
