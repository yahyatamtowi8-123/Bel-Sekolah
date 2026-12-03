import { useEffect, useRef } from 'react';
import type { PlaybackStage } from '../types/bell';
import { audioEngine } from '../utils/audioEngine';

interface AudioVisualizerProps {
  stage: PlaybackStage;
  variant?: 'light' | 'dark';
  className?: string;
}

export function AudioVisualizer({
  stage,
  variant = 'light',
  className,
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const barCount = 24;
    let rafId = 0;

    const draw = (time: number) => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const isActive = stage !== 'idle';
      const isChime = stage === 'opening_chime' || stage === 'closing_chime';
      const isSpeech = stage === 'speech_id' || stage === 'speech_en';

      const levels = isChime ? audioEngine.getSpectrumLevels(barCount) : [];
      const barWidth = Math.floor((width - (barCount - 1) * 3) / barCount);

      for (let i = 0; i < barCount; i++) {
        let amplitude = 0.08;
        if (isChime) {
          const realVal = levels[i] ?? 0;
          const fallbackWave =
            0.25 + 0.45 * Math.abs(Math.sin(time * 0.008 + i * 0.45));
          amplitude = Math.max(0.12, Math.max(realVal, fallbackWave * 0.6));
        } else if (isSpeech) {
          amplitude =
            0.2 +
            0.65 *
              Math.abs(
                Math.sin(time * 0.011 + i * 0.6) *
                  Math.cos(time * 0.004 + i * 0.25)
              );
        } else if (isActive) {
          amplitude = 0.14 + 0.06 * Math.sin(time * 0.004 + i * 0.3);
        }

        const barH = Math.max(3, Math.round(amplitude * (height - 4)));
        const x = i * (barWidth + 3);
        const y = Math.round((height - barH) / 2);

        if (!isActive) {
          ctx.fillStyle = variant === 'dark' ? '#334155' : '#CBD5E1';
        } else if (isSpeech) {
          ctx.fillStyle = variant === 'dark' ? '#38BDF8' : '#1D4ED8';
        } else if (isChime) {
          ctx.fillStyle = variant === 'dark' ? '#34D399' : '#059669';
        } else {
          ctx.fillStyle = variant === 'dark' ? '#60A5FA' : '#93C5FD';
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }

      if (isActive) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw(performance.now());

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [stage, variant]);

  return (
    <canvas
      ref={canvasRef}
      width={220}
      height={28}
      data-testid="audio-visualizer"
      data-playing={stage !== 'idle' ? 'true' : 'false'}
      aria-label="Indikator Spektrum Audio"
      className={className ?? 'h-7 w-44 sm:w-52 shrink-0'}
    />
  );
}
