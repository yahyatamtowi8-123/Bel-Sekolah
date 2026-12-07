import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCloudTtsPlaybackParams,
  getPreferredTtsEndpointOrder,
  hasMatchingLocalVoice,
  normalizeTtsLangCode,
  shouldAttemptLocalSpeech,
  splitTextForCloudTts,
} from './ttsStrategy';

test('normalizeTtsLangCode maps Indonesian and English BCP-47 tags cleanly', () => {
  assert.equal(normalizeTtsLangCode('id-ID'), 'id');
  assert.equal(normalizeTtsLangCode('en-US'), 'en');
});

test('splitTextForCloudTts splits long bilingual texts into <=160 char chunks cleanly', () => {
  const longText =
    'Perhatian kepada seluruh siswa dan dewan guru. Saatnya jam pelajaran pertama dimulai, harap segera memasuki ruang kelas masing-masing dengan tertib dan menjaga kebersihan lingkungan sekolah bersama.';
  const chunks = splitTextForCloudTts(longText, 160);
  assert.ok(chunks.length >= 2);
  for (const c of chunks) {
    assert.ok(c.length <= 160, `Chunk too long: ${c.length}`);
    assert.ok(c.length > 0);
  }
});

test('hasMatchingLocalVoice rejects Huawei MatePad voice lists lacking Indonesian voices', () => {
  const huaweiNoIdVoices = [
    { voiceURI: 'huawei-zh', name: 'Huawei Chinese', lang: 'zh-CN' },
    { voiceURI: 'huawei-en', name: 'Huawei English', lang: 'en-US' },
  ];
  assert.equal(hasMatchingLocalVoice(huaweiNoIdVoices, 'id-ID', ''), false);
  assert.equal(hasMatchingLocalVoice(huaweiNoIdVoices, 'en-US', ''), true);
  assert.equal(hasMatchingLocalVoice([], 'id-ID', ''), false);
});

test('shouldAttemptLocalSpeech routes online Huawei MatePad directly to Cloud TTS when local id-ID voice is missing or previously failed', () => {
  const huaweiNoIdVoices = [
    { voiceURI: 'huawei-zh', name: 'Huawei Chinese', lang: 'zh-CN' },
  ];
  assert.equal(
    shouldAttemptLocalSpeech({
      voices: huaweiNoIdVoices,
      lang: 'id-ID',
      isOnline: true,
    }),
    false
  );

  // Empty voices list when online -> goes straight to Cloud TTS
  assert.equal(
    shouldAttemptLocalSpeech({
      voices: [],
      lang: 'id-ID',
      isOnline: true,
    }),
    false
  );

  // Offline fallback still tries local SpeechSynthesis as last resort
  assert.equal(
    shouldAttemptLocalSpeech({
      voices: [],
      lang: 'id-ID',
      isOnline: false,
    }),
    true
  );

  // Previously failed language session skips broken local SpeechSynthesis
  assert.equal(
    shouldAttemptLocalSpeech({
      voices: [{ voiceURI: 'broken-id', name: 'Broken ID', lang: 'id-ID' }],
      lang: 'id-ID',
      failedLocalLangs: new Set(['id-ID']),
      isOnline: true,
    }),
    false
  );
});

test('computeCloudTtsPlaybackParams adjusts playbackRate and detuneCents cleanly across characters', () => {
  const energik = computeCloudTtsPlaybackParams(
    1.04,
    1.12,
    'female',
    'energik_pagi'
  );
  const tegas = computeCloudTtsPlaybackParams(
    0.95,
    0.86,
    'male',
    'tegas_berwibawa'
  );
  assert.ok(energik.playbackRate > tegas.playbackRate);
  assert.ok(energik.detuneCents > tegas.detuneCents);
});

test('getPreferredTtsEndpointOrder prefers /api/tts on localhost and /.netlify/functions/tts on deployed hosts', () => {
  assert.deepEqual(getPreferredTtsEndpointOrder('localhost'), ['dev_api', 'netlify_fn']);
  assert.deepEqual(getPreferredTtsEndpointOrder('belsekolah.netlify.app'), ['netlify_fn', 'dev_api']);
});
