import type {
  VoiceCharacterPresetId,
  VoiceGenderPreference,
} from '../types/bell';
import {
  isEnglishVoiceLang,
  isIndonesianVoiceLang,
  type VoiceDescriptor,
} from './scheduleLogic';

export type TtsLangCode = 'id' | 'en';

export function normalizeTtsLangCode(lang: 'id-ID' | 'en-US'): TtsLangCode {
  return lang === 'id-ID' ? 'id' : 'en';
}

export function splitTextForCloudTts(text: string, maxLength = 160): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const limit = Math.max(40, Math.min(190, Math.floor(maxLength)));
  if (clean.length <= limit) return [clean];

  const sentences = clean.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];

  const pushWrapped = (piece: string) => {
    let remaining = piece.trim();
    while (remaining.length > limit) {
      let cut = remaining.lastIndexOf(', ', limit);
      if (cut < Math.floor(limit * 0.45)) {
        cut = remaining.lastIndexOf(' ', limit);
      }
      if (cut < Math.floor(limit * 0.35)) {
        cut = limit;
      } else {
        cut += 1;
      }
      const head = remaining.slice(0, cut).trim();
      if (head) chunks.push(head);
      remaining = remaining.slice(cut).trim();
    }
    if (remaining) chunks.push(remaining);
  };

  let current = '';
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (trimmed.length > limit) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushWrapped(trimmed);
      continue;
    }
    if (!current) {
      current = trimmed;
    } else if (current.length + trimmed.length + 1 <= limit) {
      current = `${current} ${trimmed}`;
    } else {
      chunks.push(current);
      current = trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function hasMatchingLocalVoice(
  voices: readonly VoiceDescriptor[],
  lang: 'id-ID' | 'en-US',
  preferredUri = ''
): boolean {
  if (!voices.length) return false;
  if (preferredUri && voices.some((v) => v.voiceURI === preferredUri)) {
    return true;
  }
  return voices.some((v) =>
    lang === 'id-ID' ? isIndonesianVoiceLang(v.lang) : isEnglishVoiceLang(v.lang)
  );
}

export interface LocalSpeechDecisionInput {
  voices: readonly VoiceDescriptor[];
  lang: 'id-ID' | 'en-US';
  preferredUri?: string;
  failedLocalLangs?: ReadonlySet<string>;
  isOnline?: boolean;
  hasSpeechSynthesisApi?: boolean;
}

export function shouldAttemptLocalSpeech({
  voices,
  lang,
  preferredUri = '',
  failedLocalLangs,
  isOnline = true,
  hasSpeechSynthesisApi = true,
}: LocalSpeechDecisionInput): boolean {
  if (!hasSpeechSynthesisApi) return false;
  if (failedLocalLangs?.has(lang)) return false;

  const hasVoice = hasMatchingLocalVoice(voices, lang, preferredUri);
  if (!hasVoice) {
    // On Huawei MatePad (HarmonyOS) or devices without an id-ID TTS voice,
    // immediately route to Cloud Web Audio TTS when online so speech actually plays.
    return !isOnline;
  }
  return true;
}

export function computeCloudTtsPlaybackParams(
  rate: number,
  pitch: number,
  genderPref: VoiceGenderPreference,
  characterPreset: VoiceCharacterPresetId = 'natural_netral'
): { playbackRate: number; detuneCents: number } {
  const safeRate = Number.isFinite(rate) ? rate : 0.96;
  const safePitch = Number.isFinite(pitch) ? pitch : 1.0;

  // Web Audio AudioBufferSourceNode scales speed cleanly around natural cadence
  const playbackRate = Number(
    Math.max(0.78, Math.min(1.28, safeRate)).toFixed(3)
  );

  // Apply subtle character pitch shift in cents without distorting intelligibility
  let basePitchOffset = (safePitch - 1.0) * 260;
  if (genderPref === 'male') {
    basePitchOffset -= 130;
  } else if (genderPref === 'female') {
    basePitchOffset += 50;
  }

  if (characterPreset === 'tegas_berwibawa') {
    basePitchOffset -= 55;
  } else if (characterPreset === 'energik_pagi') {
    basePitchOffset += 45;
  } else if (characterPreset === 'upacara_khidmat') {
    basePitchOffset -= 40;
  } else if (characterPreset === 'hangat_ramah') {
    basePitchOffset += 20;
  } else if (characterPreset === 'berita_profesional') {
    basePitchOffset -= 15;
  }

  const detuneCents = Math.round(
    Math.max(-240, Math.min(220, basePitchOffset))
  );

  return { playbackRate, detuneCents };
}

export function getPreferredTtsEndpointOrder(hostname: string): ('dev_api' | 'netlify_fn')[] {
  const clean = hostname.trim().toLowerCase();
  if (
    !clean ||
    clean === 'localhost' ||
    clean === '127.0.0.1' ||
    clean === '::1'
  ) {
    return ['dev_api', 'netlify_fn'];
  }
  return ['netlify_fn', 'dev_api'];
}
