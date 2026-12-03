import type {
  AudioSettings,
  ChimePresetId,
  CustomBellNote,
  PlaybackRequest,
  PlaybackStage,
  PlaybackStep,
  VoiceGenderPreference,
} from '../types/bell';
import {
  buildPlaybackSteps,
  selectBestVoiceFromList,
  splitAnnouncementPhrases,
} from './scheduleLogic';

export interface PlaybackCallbacks {
  onStageChange: (stage: PlaybackStage, title: string) => void;
  onComplete: (wasCancelled: boolean) => void;
  onError: (message: string) => void;
}

class SchoolAudioEngine {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private isUnlocked = false;
  private activePlaybackId = 0;
  private activeTimeouts = new Set<number>();
  private activeCancelHandlers = new Set<() => void>();
  private activeAudioElement: HTMLAudioElement | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private decodedBufferCache = new Map<string, AudioBuffer>();
  private activeOscillators: OscillatorNode[] = [];
  private activeGains: GainNode[] = [];
  private keepaliveOsc: OscillatorNode | null = null;
  private keepaliveGain: GainNode | null = null;
  private currentStage: PlaybackStage = 'idle';
  private lastSpeechCancelAt = 0;

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;
      this.analyser.connect(this.audioCtx.destination);
      const buffer = new ArrayBuffer(this.analyser.frequencyBinCount);
      this.freqBuffer = new Uint8Array(buffer);
    }
    return this.audioCtx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.analyser ?? ctx.destination;
  }

  public getSpectrumLevels(barCount: number): number[] {
    if (!this.analyser || !this.freqBuffer || this.currentStage === 'idle') {
      return new Array(barCount).fill(0);
    }
    this.analyser.getByteFrequencyData(this.freqBuffer);
    const levels: number[] = [];
    const step = Math.max(1, Math.floor(this.freqBuffer.length / barCount));
    for (let i = 0; i < barCount; i++) {
      const val = this.freqBuffer[Math.min(this.freqBuffer.length - 1, i * step)] ?? 0;
      levels.push(val / 255);
    }
    return levels;
  }

  public async unlock(): Promise<boolean> {
    try {
      const ctx = this.ensureAudioContext();
      if (ctx) {
        if (ctx.state !== 'running') {
          await ctx.resume().catch(() => {});
        }
        if (ctx.state !== 'running') {
          this.isUnlocked = false;
          return false;
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        osc.connect(gain);
        gain.connect(this.getOutputNode(ctx));
        osc.start();
        osc.stop(ctx.currentTime + 0.02);
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.getVoices();
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          // Prime mobile Chrome Android / iOS Safari Web Speech engine inside user gesture
          if (!this.isUnlocked && !window.speechSynthesis.speaking) {
            const primer = new SpeechSynthesisUtterance(' ');
            primer.volume = 0;
            primer.rate = 1.4;
            window.speechSynthesis.speak(primer);
          }
        } catch {
          // Ignore browser-specific warmup quirks
        }
      }

      const running = !ctx || ctx.state === 'running';
      this.isUnlocked = running;
      return running;
    } catch {
      this.isUnlocked = false;
      return false;
    }
  }

  public installAutoUnlockListeners(onUnlocked?: (ok: boolean) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    let disposed = false;

    const tryAutoUnlock = async () => {
      if (disposed) return;
      const ok = await this.unlock();
      if (ok && !disposed) {
        onUnlocked?.(true);
        cleanupGestureListeners();
      }
    };

    const handler = () => {
      void tryAutoUnlock();
    };

    const visibilityHandler = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void this.resumeIfSuspended();
      }
    };

    const cleanupGestureListeners = () => {
      window.removeEventListener('pointerdown', handler, true);
      window.removeEventListener('touchend', handler, true);
      window.removeEventListener('touchstart', handler, true);
      window.removeEventListener('click', handler, true);
      window.removeEventListener('keydown', handler, true);
    };

    window.addEventListener('pointerdown', handler, { capture: true, passive: true });
    window.addEventListener('touchend', handler, { capture: true, passive: true });
    window.addEventListener('touchstart', handler, { capture: true, passive: true });
    window.addEventListener('click', handler, { capture: true, passive: true });
    window.addEventListener('keydown', handler, { capture: true, passive: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', visibilityHandler);
    }

    // Attempt immediately in case browser allows autoplay or already has user activation
    void tryAutoUnlock();

    return () => {
      disposed = true;
      cleanupGestureListeners();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', visibilityHandler);
      }
    };
  }

  public async setBackgroundKeepalive(enabled: boolean, schoolName = 'Bel Sekolah'): Promise<void> {
    if (!enabled || !this.isUnlocked) {
      if (this.keepaliveOsc) {
        try {
          this.keepaliveOsc.stop();
          this.keepaliveOsc.disconnect();
        } catch {
          // ignore
        }
        this.keepaliveOsc = null;
      }
      if (this.keepaliveGain) {
        try {
          this.keepaliveGain.disconnect();
        } catch {
          // ignore
        }
        this.keepaliveGain = null;
      }
      return;
    }

    const ctx = this.ensureAudioContext();
    if (ctx) {
      if (ctx.state !== 'running') {
        try {
          await ctx.resume();
        } catch {
          // ignore
        }
      }
      if (!this.keepaliveOsc) {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(1, ctx.currentTime);
          gain.gain.setValueAtTime(0.00001, ctx.currentTime);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          this.keepaliveOsc = osc;
          this.keepaliveGain = gain;
        } catch {
          // ignore
        }
      }
    }

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'Sistem Bel Otomatis Siaga',
          artist: schoolName,
          album: 'Penjadwalan Audio Latar Belakang',
        });
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // ignore unsupported browser mediaSession fields
      }
    }
  }

  public async resumeIfSuspended(): Promise<void> {
    if (this.audioCtx && this.audioCtx.state !== 'running') {
      try {
        await this.audioCtx.resume();
      } catch {
        // ignore
      }
    }
  }

  public getUnlocked(): boolean {
    return this.isUnlocked;
  }

  public getCurrentStage(): PlaybackStage {
    return this.currentStage;
  }

  public stop(): void {
    this.activePlaybackId += 1;

    for (const timerId of this.activeTimeouts) {
      window.clearTimeout(timerId);
    }
    this.activeTimeouts.clear();

    const cancelHandlers = Array.from(this.activeCancelHandlers);
    this.activeCancelHandlers.clear();
    for (const cancelFn of cancelHandlers) {
      try {
        cancelFn();
      } catch {
        // ignore
      }
    }

    if (this.activeAudioElement) {
      try {
        this.activeAudioElement.pause();
        this.activeAudioElement.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeAudioElement = null;
    }

    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {
        // ignore
      }
      this.activeBufferSource = null;
    }

    for (const osc of this.activeOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeOscillators = [];

    for (const gain of this.activeGains) {
      try {
        gain.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeGains = [];

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        this.lastSpeechCancelAt = Date.now();
      } catch {
        // ignore
      }
    }

    this.currentStage = 'idle';
  }

  public async playChimePreview(
    preset: ChimePresetId,
    customDataUrl: string | null,
    volume: number,
    customNotes?: CustomBellNote[]
  ): Promise<void> {
    this.stop();
    const runId = ++this.activePlaybackId;
    this.currentStage = 'opening_chime';
    try {
      await this.playChimeStep(preset, customDataUrl, volume, runId, customNotes);
    } finally {
      if (this.activePlaybackId === runId) {
        this.currentStage = 'idle';
      }
    }
  }

  public async speakVoicePreview(
    voiceUri: string,
    lang: 'id-ID' | 'en-US',
    settings: AudioSettings
  ): Promise<void> {
    this.stop();
    const runId = ++this.activePlaybackId;
    if (!this.isUnlocked) {
      await this.unlock();
    }
    this.currentStage = lang === 'id-ID' ? 'speech_id' : 'speech_en';
    const sampleText =
      lang === 'id-ID'
        ? 'Perhatian, ini adalah uji coba suara pengumuman sekolah.'
        : 'Attention please, this is a school announcement voice test.';
    try {
      const overrideSettings: AudioSettings = {
        ...settings,
        preferredVoiceIdUri:
          lang === 'id-ID' ? voiceUri : settings.preferredVoiceIdUri,
        preferredVoiceEnUri:
          lang === 'en-US' ? voiceUri : settings.preferredVoiceEnUri,
      };
      await this.speakText(sampleText, lang, overrideSettings, runId);
    } finally {
      if (this.activePlaybackId === runId) {
        this.currentStage = 'idle';
      }
    }
  }

  public async playSequence(
    request: PlaybackRequest,
    settings: AudioSettings,
    callbacks: PlaybackCallbacks
  ): Promise<void> {
    this.stop();
    const runId = ++this.activePlaybackId;

    if (!this.isUnlocked) {
      await this.unlock();
    }

    const steps: PlaybackStep[] = buildPlaybackSteps(request, settings);

    try {
      for (const step of steps) {
        if (this.activePlaybackId !== runId) {
          callbacks.onComplete(true);
          return;
        }

        this.currentStage = step.stage;
        callbacks.onStageChange(step.stage, request.title);

        if (
          step.stage === 'opening_chime' ||
          step.stage === 'closing_chime'
        ) {
          await this.playChimeStep(
            step.chimePreset ?? 'westminster',
            step.customDataUrl ?? null,
            step.volumeOverride ?? settings.bellVolume,
            runId,
            step.customNotes
          );
        } else if (
          step.stage === 'pause_after_opening' ||
          step.stage === 'pause_between_languages' ||
          step.stage === 'pause_before_closing'
        ) {
          await this.waitMs(step.durationMs ?? 600, runId);
        } else if (step.stage === 'speech_id' || step.stage === 'speech_en') {
          await this.speakText(
            step.text ?? '',
            step.lang ?? 'id-ID',
            settings,
            runId
          );
        }
      }

      if (this.activePlaybackId === runId) {
        this.currentStage = 'idle';
        callbacks.onStageChange('idle', '');
        callbacks.onComplete(false);
      } else {
        callbacks.onComplete(true);
      }
    } catch (err) {
      if (this.activePlaybackId === runId) {
        this.currentStage = 'idle';
        callbacks.onStageChange('idle', '');
        callbacks.onError(
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat memutar audio.'
        );
        callbacks.onComplete(true);
      } else {
        callbacks.onComplete(true);
      }
    }
  }

  private waitMs(ms: number, runId: number): Promise<void> {
    if (ms <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      if (this.activePlaybackId !== runId) {
        resolve();
        return;
      }
      let doneCalled = false;
      const finish = () => {
        if (doneCalled) return;
        doneCalled = true;
        this.activeCancelHandlers.delete(finish);
        window.clearTimeout(timerId);
        this.activeTimeouts.delete(timerId);
        resolve();
      };
      const timerId = window.setTimeout(finish, ms);
      this.activeTimeouts.add(timerId);
      this.activeCancelHandlers.add(finish);
    });
  }

  private async playChimeStep(
    preset: ChimePresetId,
    customDataUrl: string | null,
    volume: number,
    runId: number,
    customNotes?: CustomBellNote[]
  ): Promise<void> {
    if (this.activePlaybackId !== runId) return;

    if (preset === 'custom' && customDataUrl) {
      const playedCustom = await this.playCustomAudio(
        customDataUrl,
        volume,
        runId
      );
      if (playedCustom) return;
    }

    await this.playSynthesizedChime(
      preset === 'custom' ? 'westminster' : preset,
      volume,
      runId,
      customNotes
    );
  }

  private async decodeDataUrlBuffer(
    ctx: AudioContext,
    dataUrl: string
  ): Promise<AudioBuffer | null> {
    const cacheKey = `${dataUrl.length}:${dataUrl.slice(0, 72)}:${dataUrl.slice(-24)}`;
    const cached = this.decodedBufferCache.get(cacheKey);
    if (cached) return cached;

    try {
      let arrayBuffer: ArrayBuffer;
      const base64Marker = ';base64,';
      const markerIdx = dataUrl.indexOf(base64Marker);
      if (markerIdx !== -1) {
        const b64 = dataUrl.slice(markerIdx + base64Marker.length);
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        arrayBuffer = bytes.buffer;
      } else {
        const resp = await fetch(dataUrl);
        arrayBuffer = await resp.arrayBuffer();
      }

      const decoded = await ctx.decodeAudioData(arrayBuffer);
      if (this.decodedBufferCache.size > 8) {
        const firstKey = this.decodedBufferCache.keys().next().value;
        if (firstKey) this.decodedBufferCache.delete(firstKey);
      }
      this.decodedBufferCache.set(cacheKey, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  private async playCustomAudio(
    dataUrl: string,
    volume: number,
    runId: number
  ): Promise<boolean> {
    if (this.activePlaybackId !== runId) return false;

    const ctx = this.ensureAudioContext();
    if (ctx) {
      if (ctx.state !== 'running') {
        await ctx.resume().catch(() => {});
      }
      const buffer = await this.decodeDataUrlBuffer(ctx, dataUrl);
      if (buffer && this.activePlaybackId === runId) {
        const playedViaWebAudio = await new Promise<boolean>((resolve) => {
          try {
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(
              Math.max(0.01, Math.min(1, volume)),
              ctx.currentTime
            );
            source.connect(gain);
            gain.connect(this.getOutputNode(ctx));

            this.activeBufferSource = source;
            this.activeGains.push(gain);

            let settled = false;
            const finish = (ok: boolean) => {
              if (settled) return;
              settled = true;
              this.activeCancelHandlers.delete(cancelHandler);
              window.clearTimeout(guardTimer);
              this.activeTimeouts.delete(guardTimer);
              if (this.activeBufferSource === source) {
                this.activeBufferSource = null;
              }
              try {
                source.disconnect();
                gain.disconnect();
              } catch {
                // ignore
              }
              resolve(ok);
            };
            const cancelHandler = () => finish(false);
            this.activeCancelHandlers.add(cancelHandler);

            const maxWaitMs = Math.min(
              22000,
              Math.max(1500, Math.ceil(buffer.duration * 1000) + 600)
            );
            const guardTimer = window.setTimeout(() => {
              finish(true);
            }, maxWaitMs);
            this.activeTimeouts.add(guardTimer);

            source.onended = () => finish(true);
            source.start(0);
          } catch {
            resolve(false);
          }
        });

        if (playedViaWebAudio) return true;
        if (this.activePlaybackId !== runId) return false;
      }
    }

    return new Promise((resolve) => {
      if (this.activePlaybackId !== runId) {
        resolve(false);
        return;
      }
      const audio = new Audio(dataUrl);
      audio.volume = Math.max(0, Math.min(1, volume));
      this.activeAudioElement = audio;

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this.activeCancelHandlers.delete(cancelHandler);
        if (this.activeAudioElement === audio) {
          this.activeAudioElement = null;
        }
        resolve(ok);
      };
      const cancelHandler = () => {
        window.clearTimeout(guardTimer);
        this.activeTimeouts.delete(guardTimer);
        finish(false);
      };
      this.activeCancelHandlers.add(cancelHandler);

      const guardTimer = window.setTimeout(() => {
        this.activeTimeouts.delete(guardTimer);
        finish(true);
      }, 18000);
      this.activeTimeouts.add(guardTimer);

      audio.onended = () => {
        window.clearTimeout(guardTimer);
        this.activeTimeouts.delete(guardTimer);
        finish(true);
      };
      audio.onerror = () => {
        window.clearTimeout(guardTimer);
        this.activeTimeouts.delete(guardTimer);
        finish(false);
      };

      audio.play().catch(() => {
        window.clearTimeout(guardTimer);
        this.activeTimeouts.delete(guardTimer);
        finish(false);
      });
    });
  }

  private async playSynthesizedChime(
    preset: Exclude<ChimePresetId, 'custom'>,
    volume: number,
    runId: number,
    customNotes?: CustomBellNote[]
  ): Promise<void> {
    const ctx = this.ensureAudioContext();
    if (!ctx) {
      await this.waitMs(1400, runId);
      return;
    }

    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        // continue gracefully
      }
    }

    const vol = Math.max(0.01, Math.min(1, volume));
    const output = this.getOutputNode(ctx);

    interface BellNote {
      freq: number;
      startOffsetSec: number;
      durationSec: number;
      type?: OscillatorType;
      gainScale?: number;
      harmonicRatio?: number;
      harmonicWeight?: number;
    }

    let notes: BellNote[] = [];

    switch (preset) {
      case 'custom_notes': {
        const cleanedNotes = (customNotes ?? [])
          .filter((n) => Number.isFinite(n.freq) && n.freq >= 80 && n.freq <= 3000)
          .slice(0, 16)
          .map((n) => ({
            freq: Math.max(110, Math.min(2200, Number(n.freq))),
            startOffsetSec: Math.max(0, Math.min(10, Number(n.startOffsetSec) || 0)),
            durationSec: Math.max(0.12, Math.min(4, Number(n.durationSec) || 0.6)),
            type: n.waveform || 'sine',
            gainScale: Math.max(0.1, Math.min(1.1, Number(n.gainScale) || 0.9)),
          }));
        notes =
          cleanedNotes.length > 0
            ? cleanedNotes
            : [
                { freq: 523.25, startOffsetSec: 0, durationSec: 0.7 },
                { freq: 659.25, startOffsetSec: 0.3, durationSec: 0.7 },
                { freq: 783.99, startOffsetSec: 0.6, durationSec: 0.8 },
                { freq: 1046.5, startOffsetSec: 0.9, durationSec: 1.2 },
              ];
        break;
      }
      case 'westminster':
        notes = [
          { freq: 659.25, startOffsetSec: 0.0, durationSec: 0.85 },
          { freq: 830.61, startOffsetSec: 0.45, durationSec: 0.85 },
          { freq: 739.99, startOffsetSec: 0.9, durationSec: 0.85 },
          { freq: 493.88, startOffsetSec: 1.35, durationSec: 1.45 },
        ];
        break;
      case 'big_ben_full':
        notes = [
          { freq: 659.25, startOffsetSec: 0.0, durationSec: 0.75, harmonicRatio: 2, harmonicWeight: 0.32 },
          { freq: 587.33, startOffsetSec: 0.42, durationSec: 0.75, harmonicRatio: 2, harmonicWeight: 0.32 },
          { freq: 523.25, startOffsetSec: 0.84, durationSec: 0.75, harmonicRatio: 2, harmonicWeight: 0.32 },
          { freq: 392.0, startOffsetSec: 1.26, durationSec: 1.15, harmonicRatio: 2, harmonicWeight: 0.35 },
          { freq: 392.0, startOffsetSec: 2.0, durationSec: 0.75, harmonicRatio: 2, harmonicWeight: 0.32 },
          { freq: 587.33, startOffsetSec: 2.42, durationSec: 0.75, harmonicRatio: 2, harmonicWeight: 0.32 },
          { freq: 659.25, startOffsetSec: 2.84, durationSec: 0.75, harmonicRatio: 2, harmonicWeight: 0.32 },
          { freq: 523.25, startOffsetSec: 3.26, durationSec: 1.55, harmonicRatio: 2, harmonicWeight: 0.38 },
        ];
        break;
      case 'carillon_royal':
        notes = [
          { freq: 523.25, startOffsetSec: 0.0, durationSec: 1.1, harmonicRatio: 2.5, harmonicWeight: 0.25 },
          { freq: 659.25, startOffsetSec: 0.28, durationSec: 1.1, harmonicRatio: 2.5, harmonicWeight: 0.25 },
          { freq: 783.99, startOffsetSec: 0.56, durationSec: 1.1, harmonicRatio: 2.5, harmonicWeight: 0.25 },
          { freq: 1046.5, startOffsetSec: 0.84, durationSec: 1.15, harmonicRatio: 2, harmonicWeight: 0.3 },
          { freq: 1318.51, startOffsetSec: 1.12, durationSec: 1.65, harmonicRatio: 2, harmonicWeight: 0.32 },
        ];
        break;
      case 'japanese_school':
        notes = [
          { freq: 698.46, startOffsetSec: 0.0, durationSec: 0.65, gainScale: 0.9 },
          { freq: 880.0, startOffsetSec: 0.45, durationSec: 0.65, gainScale: 0.9 },
          { freq: 783.99, startOffsetSec: 0.9, durationSec: 0.65, gainScale: 0.9 },
          { freq: 523.25, startOffsetSec: 1.35, durationSec: 1.05, gainScale: 0.95 },
          { freq: 523.25, startOffsetSec: 2.15, durationSec: 0.65, gainScale: 0.9 },
          { freq: 783.99, startOffsetSec: 2.6, durationSec: 0.65, gainScale: 0.9 },
          { freq: 880.0, startOffsetSec: 3.05, durationSec: 0.65, gainScale: 0.9 },
          { freq: 698.46, startOffsetSec: 3.5, durationSec: 1.35, gainScale: 1.0 },
        ];
        break;
      case 'chime_asc':
        notes = [
          { freq: 523.25, startOffsetSec: 0.0, durationSec: 0.65 },
          { freq: 659.25, startOffsetSec: 0.3, durationSec: 0.65 },
          { freq: 783.99, startOffsetSec: 0.6, durationSec: 0.65 },
          { freq: 1046.5, startOffsetSec: 0.9, durationSec: 1.15 },
        ];
        break;
      case 'chime_desc':
        notes = [
          { freq: 783.99, startOffsetSec: 0.0, durationSec: 0.75 },
          { freq: 523.25, startOffsetSec: 0.42, durationSec: 1.25 },
        ];
        break;
      case 'chime_double':
        notes = [
          { freq: 659.25, startOffsetSec: 0.0, durationSec: 0.7 },
          { freq: 523.25, startOffsetSec: 0.38, durationSec: 1.1 },
        ];
        break;
      case 'chime_soft_triad':
        notes = [
          { freq: 698.46, startOffsetSec: 0.0, durationSec: 0.85, gainScale: 0.8 },
          { freq: 880.0, startOffsetSec: 0.35, durationSec: 0.85, gainScale: 0.85 },
          { freq: 1046.5, startOffsetSec: 0.7, durationSec: 1.25, gainScale: 0.9 },
        ];
        break;
      case 'marimba_warm':
        notes = [
          { freq: 440.0, startOffsetSec: 0.0, durationSec: 0.38, type: 'triangle', gainScale: 0.95 },
          { freq: 554.37, startOffsetSec: 0.22, durationSec: 0.38, type: 'triangle', gainScale: 0.95 },
          { freq: 659.25, startOffsetSec: 0.44, durationSec: 0.38, type: 'triangle', gainScale: 0.95 },
          { freq: 880.0, startOffsetSec: 0.66, durationSec: 0.75, type: 'triangle', gainScale: 1.0 },
        ];
        break;
      case 'crystal_arpeggio':
        notes = [
          { freq: 987.77, startOffsetSec: 0.0, durationSec: 0.8, gainScale: 0.7, harmonicRatio: 3, harmonicWeight: 0.18 },
          { freq: 1174.66, startOffsetSec: 0.2, durationSec: 0.85, gainScale: 0.72, harmonicRatio: 3, harmonicWeight: 0.18 },
          { freq: 1479.98, startOffsetSec: 0.4, durationSec: 0.9, gainScale: 0.75, harmonicRatio: 3, harmonicWeight: 0.18 },
          { freq: 1975.53, startOffsetSec: 0.6, durationSec: 1.25, gainScale: 0.78, harmonicRatio: 2, harmonicWeight: 0.2 },
        ];
        break;
      case 'gong_nusantara':
        notes = [
          { freq: 196.0, startOffsetSec: 0.0, durationSec: 2.3, gainScale: 1.05, harmonicRatio: 1.5, harmonicWeight: 0.4 },
          { freq: 293.66, startOffsetSec: 0.06, durationSec: 1.85, gainScale: 0.55, harmonicRatio: 2, harmonicWeight: 0.22 },
          { freq: 392.0, startOffsetSec: 0.65, durationSec: 1.5, gainScale: 0.48, harmonicRatio: 2, harmonicWeight: 0.2 },
        ];
        break;
      case 'fanfare_ceremony':
        notes = [
          { freq: 523.25, startOffsetSec: 0.0, durationSec: 0.35, type: 'triangle', gainScale: 0.95 },
          { freq: 523.25, startOffsetSec: 0.28, durationSec: 0.35, type: 'triangle', gainScale: 0.95 },
          { freq: 659.25, startOffsetSec: 0.56, durationSec: 0.45, type: 'triangle', gainScale: 1.0 },
          { freq: 783.99, startOffsetSec: 0.9, durationSec: 1.15, type: 'triangle', gainScale: 1.05 },
        ];
        break;
      case 'digital_beeps':
        notes = [
          { freq: 1046.5, startOffsetSec: 0.0, durationSec: 0.18, type: 'square', gainScale: 0.42 },
          { freq: 1046.5, startOffsetSec: 0.26, durationSec: 0.18, type: 'square', gainScale: 0.42 },
          { freq: 1567.98, startOffsetSec: 0.52, durationSec: 0.45, type: 'square', gainScale: 0.45 },
        ];
        break;
      case 'pre_bell_ping':
        notes = [
          { freq: 880.0, startOffsetSec: 0.0, durationSec: 0.9, gainScale: 0.65 },
          { freq: 1174.66, startOffsetSec: 0.25, durationSec: 1.0, gainScale: 0.55 },
        ];
        break;
      case 'pre_bell_chime_3':
        notes = [
          { freq: 523.25, startOffsetSec: 0.0, durationSec: 0.75, gainScale: 0.62 },
          { freq: 659.25, startOffsetSec: 0.28, durationSec: 0.75, gainScale: 0.65 },
          { freq: 783.99, startOffsetSec: 0.56, durationSec: 1.1, gainScale: 0.7 },
        ];
        break;
      case 'pre_bell_harp':
        notes = [
          { freq: 698.46, startOffsetSec: 0.0, durationSec: 0.85, gainScale: 0.58, harmonicRatio: 2, harmonicWeight: 0.16 },
          { freq: 880.0, startOffsetSec: 0.16, durationSec: 0.85, gainScale: 0.6, harmonicRatio: 2, harmonicWeight: 0.16 },
          { freq: 1046.5, startOffsetSec: 0.32, durationSec: 0.9, gainScale: 0.62, harmonicRatio: 2, harmonicWeight: 0.16 },
          { freq: 1396.91, startOffsetSec: 0.48, durationSec: 1.25, gainScale: 0.65, harmonicRatio: 2, harmonicWeight: 0.18 },
        ];
        break;
      case 'pre_bell_xylophone':
        notes = [
          { freq: 783.99, startOffsetSec: 0.0, durationSec: 0.35, type: 'triangle', gainScale: 0.75 },
          { freq: 987.77, startOffsetSec: 0.2, durationSec: 0.35, type: 'triangle', gainScale: 0.78 },
          { freq: 1174.66, startOffsetSec: 0.4, durationSec: 0.65, type: 'triangle', gainScale: 0.82 },
        ];
        break;
      case 'pre_bell_pulse_soft':
        notes = [
          { freq: 880.0, startOffsetSec: 0.0, durationSec: 0.22, gainScale: 0.62, harmonicRatio: 2, harmonicWeight: 0.1 },
          { freq: 1046.5, startOffsetSec: 0.32, durationSec: 0.45, gainScale: 0.68, harmonicRatio: 2, harmonicWeight: 0.12 },
        ];
        break;
      case 'pre_bell_gong_soft':
        notes = [
          { freq: 523.25, startOffsetSec: 0.0, durationSec: 1.85, gainScale: 0.85, harmonicRatio: 2, harmonicWeight: 0.3 },
          { freq: 1046.5, startOffsetSec: 0.04, durationSec: 1.35, gainScale: 0.42, harmonicRatio: 1.5, harmonicWeight: 0.15 },
        ];
        break;
      case 'emergency_pulse':
        notes = [
          { freq: 880, startOffsetSec: 0.0, durationSec: 0.25, type: 'triangle', gainScale: 1.0 },
          { freq: 660, startOffsetSec: 0.26, durationSec: 0.25, type: 'triangle', gainScale: 1.0 },
          { freq: 880, startOffsetSec: 0.52, durationSec: 0.25, type: 'triangle', gainScale: 1.0 },
          { freq: 660, startOffsetSec: 0.78, durationSec: 0.25, type: 'triangle', gainScale: 1.0 },
          { freq: 880, startOffsetSec: 1.04, durationSec: 0.3, type: 'triangle', gainScale: 1.0 },
        ];
        break;
    }

    const baseTime = ctx.currentTime + 0.03;
    let totalDurationMs = 0;

    for (const note of notes) {
      const start = baseTime + note.startOffsetSec;
      const end = start + note.durationSec;
      totalDurationMs = Math.max(
        totalDurationMs,
        (note.startOffsetSec + note.durationSec) * 1000
      );

      const oscMain = ctx.createOscillator();
      const gainMain = ctx.createGain();
      oscMain.type = note.type ?? 'sine';
      oscMain.frequency.setValueAtTime(note.freq, start);

      const peak = vol * 0.42 * (note.gainScale ?? 1);
      gainMain.gain.setValueAtTime(0.0001, start);
      gainMain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
      gainMain.gain.exponentialRampToValueAtTime(0.0001, end);

      oscMain.connect(gainMain);
      gainMain.connect(output);
      oscMain.start(start);
      oscMain.stop(end + 0.02);

      this.activeOscillators.push(oscMain);
      this.activeGains.push(gainMain);

      if (!note.type || note.type === 'sine') {
        const oscHarmonic = ctx.createOscillator();
        const gainHarmonic = ctx.createGain();
        oscHarmonic.type = 'sine';
        oscHarmonic.frequency.setValueAtTime(
          note.freq * (note.harmonicRatio ?? 2),
          start
        );

        gainHarmonic.gain.setValueAtTime(0.0001, start);
        gainHarmonic.gain.exponentialRampToValueAtTime(
          peak * (note.harmonicWeight ?? 0.28),
          start + 0.01
        );
        gainHarmonic.gain.exponentialRampToValueAtTime(
          0.0001,
          start + note.durationSec * 0.65
        );

        oscHarmonic.connect(gainHarmonic);
        gainHarmonic.connect(output);
        oscHarmonic.start(start);
        oscHarmonic.stop(end + 0.02);

        this.activeOscillators.push(oscHarmonic);
        this.activeGains.push(gainHarmonic);
      }
    }

    await this.waitMs(Math.ceil(totalDurationMs) + 80, runId);
  }

  private async speakText(
    text: string,
    lang: 'id-ID' | 'en-US',
    settings: AudioSettings,
    runId: number
  ): Promise<void> {
    if (this.activePlaybackId !== runId || !text.trim()) {
      return;
    }

    const segments = splitAnnouncementPhrases(
      text,
      settings.speechEnergy ?? 'bertenaga',
      settings.speechRate,
      settings.speechPitch
    );

    for (const seg of segments) {
      if (this.activePlaybackId !== runId) return;
      await this.speakUtteranceChunk(
        seg.text,
        lang,
        seg.rate,
        seg.pitch,
        settings,
        runId
      );
      if (seg.pauseAfterMs > 0 && this.activePlaybackId === runId) {
        await this.waitMs(seg.pauseAfterMs, runId);
      }
    }
  }

  private speakUtteranceChunk(
    text: string,
    lang: 'id-ID' | 'en-US',
    rate: number,
    pitch: number,
    settings: AudioSettings,
    runId: number
  ): Promise<void> {
    return new Promise((resolve) => {
      if (this.activePlaybackId !== runId || !text.trim()) {
        resolve();
        return;
      }

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        const fallbackMs = Math.max(1200, Math.min(5000, text.length * 50));
        this.waitMs(fallbackMs, runId).then(resolve);
        return;
      }

      const synth = window.speechSynthesis;
      const voices = synth.getVoices();
      const selectedVoice = selectBestVoice(
        voices,
        lang,
        settings.voiceGender,
        lang === 'id-ID'
          ? settings.preferredVoiceIdUri
          : settings.preferredVoiceEnUri
      );

      const estimatedDurationMs = Math.max(
        1600,
        Math.ceil((text.length / 11) * (1 / Math.max(0.6, rate)) * 1000) + 1500
      );

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = selectedVoice?.lang ?? lang;
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.rate = Math.max(0.6, Math.min(1.4, rate));
      utterance.pitch = Math.max(0.7, Math.min(1.4, pitch));
      utterance.volume = Math.max(0, Math.min(1, settings.speechVolume));

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        this.activeCancelHandlers.delete(done);
        window.clearTimeout(watchdogId);
        this.activeTimeouts.delete(watchdogId);
        window.clearInterval(pollId);
        resolve();
      };
      this.activeCancelHandlers.add(done);

      const watchdogTimeout =
        voices.length === 0
          ? Math.min(2400, estimatedDurationMs)
          : estimatedDurationMs + 3500;

      const watchdogId = window.setTimeout(() => {
        done();
      }, watchdogTimeout);
      this.activeTimeouts.add(watchdogId);

      let startedSpeaking = false;
      const pollId = window.setInterval(() => {
        if (this.activePlaybackId !== runId) {
          done();
          return;
        }
        if (synth.paused) {
          try {
            synth.resume();
          } catch {
            // ignore
          }
        }
        if (synth.speaking) {
          startedSpeaking = true;
        } else if (startedSpeaking) {
          done();
        }
      }, 150);

      utterance.onend = () => done();
      utterance.onerror = () => done();

      const triggerSpeak = () => {
        if (settled || this.activePlaybackId !== runId) {
          done();
          return;
        }
        try {
          if (synth.paused) {
            synth.resume();
          }
          synth.speak(utterance);
        } catch {
          done();
        }
      };

      // Small yield when Android/iOS speechSynthesis is still finishing cancel()
      const sinceCancel = Date.now() - this.lastSpeechCancelAt;
      const neededDelayMs = Math.max(
        synth.speaking || synth.pending ? 70 : 0,
        sinceCancel < 100 ? 100 - sinceCancel : 0
      );
      if (neededDelayMs > 0) {
        const speakDelayId = window.setTimeout(() => {
          this.activeTimeouts.delete(speakDelayId);
          triggerSpeak();
        }, neededDelayMs);
        this.activeTimeouts.add(speakDelayId);
      } else {
        triggerSpeak();
      }
    });
  }
}

export function selectBestVoice(
  voices: SpeechSynthesisVoice[],
  lang: 'id-ID' | 'en-US',
  genderPref: VoiceGenderPreference,
  preferredVoiceUri: string
): SpeechSynthesisVoice | null {
  return selectBestVoiceFromList(voices, lang, genderPref, preferredVoiceUri);
}

export const audioEngine = new SchoolAudioEngine();
