export interface CompressedAudioResult {
  dataUrl: string;
  name: string;
  wasCompressed: boolean;
}

const MAX_INPUT_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_SAFE_DATA_URL_LENGTH = 580_000;
const TARGET_SAMPLE_RATE = 22050;
const MAX_COMPRESSED_SECONDS = 7;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file audio.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('File audio kosong atau tidak terbaca.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

function encodeMonoWav16Bit(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
    offset += 2;
  }

  return buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function downsampleToMono(
  audioBuffer: AudioBuffer,
  targetRate: number,
  maxSeconds: number
): { samples: Float32Array; sampleRate: number } {
  const srcRate = audioBuffer.sampleRate || 44100;
  const maxSrcSamples = Math.min(
    audioBuffer.length,
    Math.floor(srcRate * maxSeconds)
  );
  const numChannels = Math.max(1, audioBuffer.numberOfChannels);
  const monoSrc = new Float32Array(maxSrcSamples);

  for (let ch = 0; ch < numChannels; ch++) {
    const channelData = audioBuffer.getChannelData(ch);
    for (let i = 0; i < maxSrcSamples; i++) {
      monoSrc[i] += (channelData[i] ?? 0) / numChannels;
    }
  }

  if (srcRate <= targetRate) {
    return { samples: monoSrc, sampleRate: srcRate };
  }

  const ratio = srcRate / targetRate;
  const targetLength = Math.max(1, Math.floor(maxSrcSamples / ratio));
  const out = new Float32Array(targetLength);

  for (let i = 0; i < targetLength; i++) {
    const srcIdx = Math.min(maxSrcSamples - 1, Math.floor(i * ratio));
    out[i] = monoSrc[srcIdx] ?? 0;
  }

  return { samples: out, sampleRate: targetRate };
}

export async function compressAudioFileToDataUrl(
  file: File
): Promise<CompressedAudioResult> {
  if (file.size > MAX_INPUT_AUDIO_BYTES) {
    throw new Error(
      'Ukuran file audio maksimal 10 MB. Silakan pilih file audio bel yang lebih ringkas.'
    );
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (rawDataUrl.length <= MAX_SAFE_DATA_URL_LENGTH) {
    return {
      dataUrl: rawDataUrl,
      name: file.name,
      wasCompressed: false,
    };
  }

  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      : undefined;

  if (!AudioCtx) {
    throw new Error(
      'File audio terlalu besar untuk disinkronkan (> 420 KB) dan browser tidak mendukung kompresi otomatis.'
    );
  }

  const ctx = new AudioCtx();
  try {
    const rawBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(rawBuffer.slice(0));
    const { samples, sampleRate } = downsampleToMono(
      decoded,
      TARGET_SAMPLE_RATE,
      MAX_COMPRESSED_SECONDS
    );
    const wavBuffer = encodeMonoWav16Bit(samples, sampleRate);
    const dataUrl = `data:audio/wav;base64,${arrayBufferToBase64(wavBuffer)}`;

    if (dataUrl.length > 640_000) {
      throw new Error(
        'Audio masih terlalu besar setelah kompresi. Gunakan file dengan durasi di bawah 7 detik.'
      );
    }

    return {
      dataUrl,
      name: file.name,
      wasCompressed: true,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}
