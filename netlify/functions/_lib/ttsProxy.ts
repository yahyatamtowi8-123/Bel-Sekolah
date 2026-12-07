export type SupportedCloudTtsLang = 'id' | 'en';

export function sanitizeCloudTtsParams(
  rawLang: string | undefined | null,
  rawText: string | undefined | null
): { tl: SupportedCloudTtsLang; q: string } | null {
  const normalizedLang = (rawLang ?? '').trim().toLowerCase();
  const tl: SupportedCloudTtsLang = normalizedLang.startsWith('en') ? 'en' : 'id';
  const cleanText = (rawText ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!cleanText) return null;
  return { tl, q: cleanText };
}

export async function fetchUpstreamTtsMpeg(
  tl: SupportedCloudTtsLang,
  q: string
): Promise<{ contentType: string; bytes: Uint8Array } | null> {
  const encoded = encodeURIComponent(q);
  const candidateUrls = [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${encoded}`,
    `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encoded}`,
  ];

  for (const url of candidateUrls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7500);
      const res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 12; HUAWEI MatePad) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
          Referer: 'https://translate.google.com/',
        },
      }).finally(() => clearTimeout(timer));

      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('audio') && !ct.includes('octet-stream')) {
        continue;
      }
      const arr = await res.arrayBuffer();
      if (!arr || arr.byteLength < 128) continue;
      return {
        contentType: 'audio/mpeg',
        bytes: new Uint8Array(arr),
      };
    } catch {
      // Try next upstream URL
    }
  }
  return null;
}
