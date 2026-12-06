import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_AUDIO_SETTINGS } from '../data/defaultSchedules';
import { DEFAULT_APPEARANCE_SETTINGS } from './appearanceMeta';
import {
  DEFAULT_BELL_LOGO_URL,
  PRO_MAX_PROOF_BYTES,
  PRO_TRIAL_DAYS,
  applyProTrialClaim,
  computeProExpiryIso,
  computeProTrialExpiryIso,
  formatProPriceLabel,
  formatRupiahPrice,
  getEnabledPaymentMethods,
  getRemainingProDays,
  isAccountEligibleForProTrial,
  isAccountProActive,
  isAdvancePingCustomLocked,
  isBilingualLanguageLocked,
  isCustomChimeEditorLocked,
  isFontLocked,
  isIdVoiceSelectionLocked,
  isLiveStudioLocked,
  isOpeningMp3Locked,
  isQuickTriggerLocked,
  isScheduleProfileLocked,
  isSchoolIdentityLocked,
  isSpeechEnergyLocked,
  isThemeLocked,
  isVoiceCharacterLocked,
  markAccountApprovedWithTrial,
  normalizeProBillingSettings,
  resolveAccountProStatus,
  resolveEffectiveAppearance,
  resolveEffectiveAudioSettings,
  resolveEffectiveIdentity,
  resolveEffectiveProfile,
  validatePaymentProofFile,
} from './proTierLogic';

test('default font is Klasik Akademik (Serif) playfair_lora', () => {
  assert.equal(DEFAULT_APPEARANCE_SETTINGS.fontId, 'playfair_lora');
});

test('computeProExpiryIso adds exactly 1 calendar month with month-end clamping', () => {
  assert.equal(
    computeProExpiryIso('2026-03-15T10:30:00.000Z'),
    '2026-04-15T10:30:00.000Z'
  );
  // Month-end clamping non-leap year
  assert.equal(
    computeProExpiryIso('2026-01-31T08:00:00.000Z'),
    '2026-02-28T08:00:00.000Z'
  );
  // Leap year Feb 29 clamping
  assert.equal(
    computeProExpiryIso('2024-01-31T08:00:00.000Z'),
    '2024-02-29T08:00:00.000Z'
  );
  // Year rollover Dec -> Jan
  assert.equal(
    computeProExpiryIso('2026-12-20T05:00:00.000Z'),
    '2027-01-20T05:00:00.000Z'
  );
});

test('isAccountProActive enforces 1-month expiration boundary', () => {
  const activeAccount = {
    proStatus: 'active' as const,
    proActivatedAt: '2026-05-01T00:00:00.000Z',
    proExpiresAt: '2026-06-01T00:00:00.000Z',
  };

  assert.equal(
    isAccountProActive(activeAccount, Date.parse('2026-05-31T23:59:59.000Z')),
    true
  );
  assert.equal(
    resolveAccountProStatus(activeAccount, Date.parse('2026-05-31T23:59:59.000Z')),
    'active'
  );

  // Exact expiration moment reverts automatically to expired / Reguler
  assert.equal(
    isAccountProActive(activeAccount, Date.parse('2026-06-01T00:00:00.000Z')),
    false
  );
  assert.equal(
    resolveAccountProStatus(activeAccount, Date.parse('2026-06-01T00:00:00.000Z')),
    'expired'
  );
  assert.equal(
    getRemainingProDays(
      activeAccount.proExpiresAt,
      Date.parse('2026-05-25T00:00:00.000Z')
    ),
    7
  );
  assert.equal(
    getRemainingProDays(
      activeAccount.proExpiresAt,
      Date.parse('2026-06-01T00:00:00.000Z')
    ),
    0
  );
});

test('validatePaymentProofFile accepts JPEG/PNG/PDF <= 300 KB and rejects invalid files', () => {
  assert.deepEqual(
    validatePaymentProofFile({
      name: 'bukti.jpg',
      type: 'image/jpeg',
      size: PRO_MAX_PROOF_BYTES,
    }),
    { ok: true, mime: 'image/jpeg' }
  );

  assert.deepEqual(
    validatePaymentProofFile({
      name: 'struk.png',
      type: 'image/png',
      size: 120 * 1024,
    }),
    { ok: true, mime: 'image/png' }
  );

  assert.deepEqual(
    validatePaymentProofFile({
      name: 'invoice.pdf',
      type: '',
      size: 250 * 1024,
    }),
    { ok: true, mime: 'application/pdf' }
  );

  // Exceeds 300 KB by 1 byte
  const oversized = validatePaymentProofFile({
    name: 'bukti.png',
    type: 'image/png',
    size: PRO_MAX_PROOF_BYTES + 1,
  });
  assert.equal(oversized.ok, false);

  // Unsupported format
  const unsupported = validatePaymentProofFile({
    name: 'bukti.docx',
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: 50 * 1024,
  });
  assert.equal(unsupported.ok, false);

  // Empty file
  const empty = validatePaymentProofFile({
    name: 'empty.pdf',
    type: 'application/pdf',
    size: 0,
  });
  assert.equal(empty.ok, false);
});

test('All 13 Pro-locked features report locked in Reguler mode and unlocked in Pro mode', () => {
  // 1. Quick Triggers
  assert.equal(isQuickTriggerLocked('manual-masuk', false), false);
  assert.equal(isQuickTriggerLocked('manual-rapat', false), true);
  assert.equal(isQuickTriggerLocked('manual-evakuasi', false), true);
  assert.equal(isQuickTriggerLocked('manual-evakuasi', true), false);

  // 2. Schedule Profiles
  assert.equal(isScheduleProfileLocked('reguler', false), false);
  assert.equal(isScheduleProfileLocked('libur', false), false);
  assert.equal(isScheduleProfileLocked('ujian', false), true);
  assert.equal(isScheduleProfileLocked('ramadhan', false), true);
  assert.equal(isScheduleProfileLocked('ujian', true), false);

  // 3. Live Studio
  assert.equal(isLiveStudioLocked(false), true);
  assert.equal(isLiveStudioLocked(true), false);

  // 4. Voice Characters
  assert.equal(isVoiceCharacterLocked('natural_netral', false), false);
  assert.equal(isVoiceCharacterLocked('energik_pagi', false), true);
  assert.equal(isVoiceCharacterLocked('tegas_berwibawa', false), true);
  assert.equal(isVoiceCharacterLocked('berita_profesional', false), true);
  assert.equal(isVoiceCharacterLocked('hangat_ramah', false), true);
  assert.equal(isVoiceCharacterLocked('upacara_khidmat', false), true);
  assert.equal(isVoiceCharacterLocked('kustom', false), true);
  assert.equal(isVoiceCharacterLocked('energik_pagi', true), false);

  // 5. Speech Energy
  assert.equal(isSpeechEnergyLocked('normal', false), false);
  assert.equal(isSpeechEnergyLocked('bertenaga', false), true);
  assert.equal(isSpeechEnergyLocked('ekspresif', false), true);

  // 6 & 7. Opening MP3 & Custom Chime Editor
  assert.equal(isOpeningMp3Locked(false), true);
  assert.equal(isCustomChimeEditorLocked(false), true);

  // 8, 9, 10. Bilingual, Device Voice ID, Advance Ping Custom
  assert.equal(isBilingualLanguageLocked('bilingual', false), true);
  assert.equal(isBilingualLanguageLocked('id_only', false), false);
  assert.equal(isIdVoiceSelectionLocked(false), true);
  assert.equal(isAdvancePingCustomLocked(false), true);

  // 11. Themes
  assert.equal(isThemeLocked('nusantara_blue', false), false);
  assert.equal(isThemeLocked('midnight_slate', false), true);
  assert.equal(isThemeLocked('obsidian_emerald', false), true);

  // 12. Fonts
  assert.equal(isFontLocked('playfair_lora', false), false);
  assert.equal(isFontLocked('jakarta_dm', false), true);
  assert.equal(isFontLocked('outfit_public', false), true);
  assert.equal(isFontLocked('manrope_dm', false), true);
  assert.equal(isFontLocked('bricolage_jakarta', false), true);

  // 13. School Identity (School Reguler locked, School Pro & Master Admin unlocked)
  assert.equal(isSchoolIdentityLocked(false, false), true);
  assert.equal(isSchoolIdentityLocked(false, true), false);
  assert.equal(isSchoolIdentityLocked(true, false), false);
});

test('Effective runtime sanitizers degrade locked settings cleanly for Reguler and preserve for Pro', () => {
  const effectiveAudio = resolveEffectiveAudioSettings(
    {
      ...DEFAULT_AUDIO_SETTINGS,
      openingChime: 'custom',
      closingChime: 'custom_notes',
      preferredVoiceIdUri: 'voice-id-custom',
      preBellChime: 'pre_bell_harp',
      preBellSpeakEnabled: true,
    },
    false
  );

  assert.equal(effectiveAudio.voiceCharacter, 'natural_netral');
  assert.equal(effectiveAudio.speechEnergy, 'normal');
  assert.equal(effectiveAudio.languageMode, 'id_only');
  assert.equal(effectiveAudio.openingChime, 'westminster');
  assert.equal(effectiveAudio.closingChime, 'chime_desc');
  assert.equal(effectiveAudio.preferredVoiceIdUri, '');
  assert.equal(effectiveAudio.preBellChime, 'pre_bell_ping');
  assert.equal(effectiveAudio.preBellSpeakEnabled, false);

  const effectiveAppearance = resolveEffectiveAppearance(
    {
      themeId: 'midnight_slate',
      fontId: 'jakarta_dm',
      bgAccent: 'mesh_aurora',
      showAuthorCredit: true,
    },
    false
  );
  assert.equal(effectiveAppearance.themeId, 'nusantara_blue');
  assert.equal(effectiveAppearance.fontId, 'playfair_lora');

  assert.equal(resolveEffectiveProfile('ujian', false), 'reguler');
  assert.equal(resolveEffectiveProfile('ramadhan', false), 'reguler');
  assert.equal(resolveEffectiveProfile('libur', false), 'libur');
  assert.equal(resolveEffectiveProfile('ujian', true), 'ujian');
});

test('Pro billing settings normalize price, formatted label, and enabled payment methods', () => {
  assert.equal(formatRupiahPrice(95000), 'Rp 95.000');
  assert.equal(formatProPriceLabel(95000), 'Rp 95.000 / Bulan');

  const normalized = normalizeProBillingSettings({
    monthlyPrice: 95000,
    priceLabel: 'Rp 95.000 / Bulan',
    methods: [
      {
        id: 'pm_custom_bca',
        title: 'BCA Virtual Account',
        provider: 'Bank BCA',
        accountNumber: '8800123456',
        accountName: 'Tamtowi Yahya',
        notes: 'Otomatis',
        enabled: true,
        qrisImageDataUrl: null,
      },
      {
        id: 'ewallet',
        title: 'DANA Sekolah',
        provider: 'DANA',
        accountNumber: '085200011122',
        accountName: 'Tamtowi Yahya',
        notes: 'Nonaktif sementara',
        enabled: false,
        qrisImageDataUrl: null,
      },
    ],
  });

  assert.equal(normalized.monthlyPrice, 95000);
  assert.equal(normalized.priceLabel, 'Rp 95.000 / Bulan');
  assert.equal(normalized.methods.length, 2);

  const enabledOnly = getEnabledPaymentMethods(normalized);
  assert.equal(enabledOnly.length, 1);
  assert.equal(enabledOnly[0].id, 'pm_custom_bca');
});

test('resolveEffectiveIdentity reverts custom logo to default Bell SVG on Reguler/expired while preserving on Pro and Master Admin', () => {
  const customIdentity = {
    name: 'SMA Kustom Hebat',
    subtitle: 'Kota Malang',
    logoDataUrl: 'data:image/png;base64,CUSTOMLOGO',
  };

  // Expired or Reguler School Admin reverts logo to default bell SVG & registered school name
  const downgraded = resolveEffectiveIdentity(
    customIdentity,
    false,
    false,
    'SMA Negeri Terdaftar'
  );
  assert.equal(downgraded.logoDataUrl, DEFAULT_BELL_LOGO_URL);
  assert.equal(downgraded.name, 'SMA Negeri Terdaftar');
  assert.equal(downgraded.subtitle, 'Sistem Audio Sekolah Otomatis');

  // Active Pro School Admin preserves custom logo and name
  const proIdentity = resolveEffectiveIdentity(
    customIdentity,
    false,
    true,
    'SMA Negeri Terdaftar'
  );
  assert.equal(proIdentity.logoDataUrl, 'data:image/png;base64,CUSTOMLOGO');
  assert.equal(proIdentity.name, 'SMA Kustom Hebat');

  // Master Admin without custom logo uses default Bell SVG
  const masterDefault = resolveEffectiveIdentity(
    { name: 'Master Admin', subtitle: 'Pusat Kontrol', logoDataUrl: null },
    true,
    true
  );
  assert.equal(masterDefault.logoDataUrl, DEFAULT_BELL_LOGO_URL);
});

test('7-day free Demo Mode Pro trial grants once on approval, activates for 7 days, and reverts after expiry', () => {
  assert.equal(PRO_TRIAL_DAYS, 7);
  assert.equal(
    computeProTrialExpiryIso('2026-06-01T08:00:00.000Z'),
    '2026-06-08T08:00:00.000Z'
  );

  const pendingSchool = {
    id: 'sch-trial-1',
    username: 'sman1merdeka',
    schoolName: 'SMA Negeri 1 Merdeka',
    npsn: '10203040',
    email: 'admin@sman1merdeka.sch.id',
    phone: '081234567890',
    passwordHash: 'hash',
    status: 'pending' as const,
    role: 'school_admin' as const,
    createdAt: '2026-06-01T07:00:00.000Z',
    updatedAt: '2026-06-01T07:00:00.000Z',
  };

  assert.equal(isAccountEligibleForProTrial(pendingSchool), false);

  const approved = markAccountApprovedWithTrial(
    pendingSchool,
    '2026-06-01T08:00:00.000Z'
  );
  assert.equal(approved.status, 'approved');
  assert.equal(approved.proTrialStatus, 'eligible');
  assert.equal(isAccountEligibleForProTrial(approved), true);

  const claimed = applyProTrialClaim(approved, '2026-06-01T09:00:00.000Z');
  assert.equal(claimed.proStatus, 'active');
  assert.equal(claimed.proIsTrial, true);
  assert.equal(claimed.proTrialStatus, 'claimed');
  assert.equal(claimed.proExpiresAt, '2026-06-08T09:00:00.000Z');
  assert.equal(isAccountEligibleForProTrial(claimed), false);

  // Active inside 7-day window
  assert.equal(
    isAccountProActive(claimed, Date.parse('2026-06-08T08:59:59.000Z')),
    true
  );

  // Automatically expires and reverts to Reguler after exact 7 days
  const pastTrialMs = Date.parse('2026-06-08T09:00:00.000Z');
  assert.equal(isAccountProActive(claimed, pastTrialMs), false);
  assert.equal(resolveAccountProStatus(claimed, pastTrialMs), 'expired');

  const identityAfterTrialExpiry = resolveEffectiveIdentity(
    {
      name: 'Nama Kustom Saat Trial',
      subtitle: 'Kustom',
      logoDataUrl: 'data:image/png;base64,TRIAL',
    },
    false,
    isAccountProActive(claimed, pastTrialMs),
    claimed.schoolName
  );
  assert.equal(identityAfterTrialExpiry.logoDataUrl, DEFAULT_BELL_LOGO_URL);
  assert.equal(identityAfterTrialExpiry.name, 'SMA Negeri 1 Merdeka');

  // Re-approving after trial was already claimed/consumed must NOT grant another trial
  const reapprovedAfterConsumed = markAccountApprovedWithTrial(
    { ...claimed, proTrialStatus: 'consumed', proStatus: 'expired' },
    '2026-06-10T00:00:00.000Z'
  );
  assert.equal(reapprovedAfterConsumed.proTrialStatus, 'consumed');
  assert.equal(isAccountEligibleForProTrial(reapprovedAfterConsumed), false);
});

