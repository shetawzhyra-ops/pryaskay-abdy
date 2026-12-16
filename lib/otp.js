const crypto = require('crypto');
const { normalizeDigits } = require('./registration');

// Isolated in-memory 4-digit WhatsApp OTP store for پریاسکەی عەبدی
const otpStore = new Map();

const OTP_EXPIRY_MS = 3 * 60 * 1000;          // 3 minutes
const OTP_COOLDOWN_MS = 60 * 1000;          // 60 seconds resend cooldown
const VERIFIED_GRACE_MS = 15 * 60 * 1000;     // 15 minutes to submit registration after verifying OTP
const MAX_ATTEMPTS = 5;

/**
 * Normalize phone number to international digits without '+' (Iraq 07... -> 9647...).
 */
function normalizePhoneNumber(phone) {
  let digits = normalizeDigits(String(phone || '')).replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  // Iraq mobile numbers: 0750xxxxxxx (11 digits) or 750xxxxxxx (10 digits) -> 964750xxxxxxx
  if (digits.length === 11 && digits.startsWith('07')) {
    digits = '964' + digits.slice(1);
  } else if (digits.length === 10 && digits.startsWith('7')) {
    digits = '964' + digits;
  } else if (digits.length === 10 && digits.startsWith('0')) {
    digits = '964' + digits.slice(1);
  }

  return digits;
}

/**
 * Generate and store a 4-digit WhatsApp OTP code for a phone number.
 */
function createOTP(phone) {
  const normalized = normalizePhoneNumber(phone);
  if (!normalized || normalized.length < 7) {
    return { error: 'ژمارەی تەلەفون نادروستە.' };
  }

  const now = Date.now();
  const existing = otpStore.get(normalized);

  if (existing && now - existing.lastSentAt < OTP_COOLDOWN_MS) {
    const cooldownRemaining = Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    return {
      error: `تکایە ${cooldownRemaining} چرکە چاوەڕێ بکە پێش دووبارە ناردنی کۆد`,
      cooldownRemaining
    };
  }

  // Strict 4-digit numeric code (1000-9999)
  const code = String(crypto.randomInt(1000, 10000));

  otpStore.set(normalized, {
    code,
    phone: normalized,
    expiresAt: now + OTP_EXPIRY_MS,
    attempts: 0,
    lastSentAt: now,
    verified: false,
    verifiedUntil: 0
  });

  // Auto-prune expired unverified entries
  setTimeout(() => {
    const cur = otpStore.get(normalized);
    if (cur && !cur.verified && cur.expiresAt <= Date.now()) {
      otpStore.delete(normalized);
    }
  }, OTP_EXPIRY_MS + 5000).unref?.();

  return { code, normalized, expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000) };
}

/**
 * Verify a 4-digit OTP code for a phone number.
 */
function verifyOTP(phone, code) {
  const normalized = normalizePhoneNumber(phone);
  const cleanCode = normalizeDigits(String(code || '')).replace(/\s+/g, '').trim();

  if (!normalized) {
    return { valid: false, error: 'ژمارەی تەلەفون نادروستە' };
  }
  if (!/^\d{4}$/.test(cleanCode)) {
    return { valid: false, error: 'کۆدی دڵنیاکردنەوە دەبێت ٤ ژمارە بێت' };
  }

  const entry = otpStore.get(normalized);
  if (!entry) {
    return { valid: false, error: 'کۆد بوونی نییە یان ماوەکەی بەسەرچووە. تکایە کۆدێکی نوێ بنێرە' };
  }

  if (Date.now() > entry.expiresAt) {
    otpStore.delete(normalized);
    return { valid: false, error: 'ماوەی کۆدەکە (٣ خولەک) بەسەرچووە. تکایە کۆدێکی نوێ داوا بکە' };
  }

  if (entry.attempts >= MAX_ATTEMPTS) {
    otpStore.delete(normalized);
    return { valid: false, error: 'زۆرترین ژمارەی هەوڵی هەوڵە تێپەڕی. تکایە کۆدێکی نوێ داوا بکە' };
  }

  entry.attempts += 1;

  if (entry.code !== cleanCode) {
    const remaining = MAX_ATTEMPTS - entry.attempts;
    if (remaining <= 0) {
      otpStore.delete(normalized);
      return { valid: false, error: 'کۆدەکە هەڵەیە و هەوڵەکان تەواوبوون. کۆدێکی نوێ داوا بکە' };
    }
    return {
      valid: false,
      error: `کۆدی ٤ ژمارەیی هەڵەیە (${remaining} هەوڵ ماوە)`
    };
  }

  entry.verified = true;
  entry.verifiedUntil = Date.now() + VERIFIED_GRACE_MS;

  return { valid: true, normalized };
}

/**
 * Check if the given phone has recently verified its 4-digit OTP.
 */
function isPhoneVerified(phone) {
  const normalized = normalizePhoneNumber(phone);
  const entry = otpStore.get(normalized);
  if (!entry || !entry.verified) return false;
  if (Date.now() > entry.verifiedUntil) {
    otpStore.delete(normalized);
    return false;
  }
  return true;
}

/**
 * Clear verification/OTP entry after registration succeeds.
 */
function clearOTP(phone) {
  const normalized = normalizePhoneNumber(phone);
  if (normalized) otpStore.delete(normalized);
}

function normalizeEmailKey(email) {
  const clean = String(email || '').trim().toLowerCase();
  return clean ? `email:${clean}` : '';
}

function createEmailOTP(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return { error: 'تکایە جیمەیڵێکی دروست بنووسە.' };
  }
  const key = normalizeEmailKey(cleanEmail);
  const now = Date.now();
  const existing = otpStore.get(key);

  if (existing && now - existing.lastSentAt < OTP_COOLDOWN_MS) {
    const cooldownRemaining = Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    return {
      error: `تکایە ${cooldownRemaining} چرکە چاوەڕێ بکە پێش دووبارە ناردنی کۆد`,
      cooldownRemaining
    };
  }

  const code = String(crypto.randomInt(1000, 10000));
  otpStore.set(key, {
    code,
    email: cleanEmail,
    expiresAt: now + OTP_EXPIRY_MS,
    attempts: 0,
    lastSentAt: now,
    verified: false,
    verifiedUntil: 0
  });

  setTimeout(() => {
    const cur = otpStore.get(key);
    if (cur && !cur.verified && cur.expiresAt <= Date.now()) {
      otpStore.delete(key);
    }
  }, OTP_EXPIRY_MS + 5000).unref?.();

  return { code, normalized: cleanEmail, expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000) };
}

function verifyEmailOTP(email, code) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const key = normalizeEmailKey(cleanEmail);
  const cleanCode = normalizeDigits(String(code || '')).replace(/\s+/g, '').trim();

  if (!key) {
    return { valid: false, error: 'ناونیشانی جیمەیڵ نادروستە' };
  }
  if (!/^\d{4}$/.test(cleanCode)) {
    return { valid: false, error: 'کۆدی دڵنیاکردنەوە دەبێت ٤ ژمارە بێت' };
  }

  const entry = otpStore.get(key);
  if (!entry) {
    return { valid: false, error: 'کۆد بوونی نییە یان ماوەکەی بەسەرچووە. تکایە کۆدێکی نوێ بنێرە' };
  }
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(key);
    return { valid: false, error: 'ماوەی کۆدەکە (٣ خولەک) بەسەرچووە. تکایە کۆدێکی نوێ داوا بکە' };
  }
  if (entry.attempts >= MAX_ATTEMPTS) {
    otpStore.delete(key);
    return { valid: false, error: 'زۆرترین ژمارەی هەوڵ تێپەڕی. تکایە کۆدێکی نوێ داوا بکە' };
  }

  entry.attempts += 1;
  if (entry.code !== cleanCode) {
    const remaining = MAX_ATTEMPTS - entry.attempts;
    if (remaining <= 0) {
      otpStore.delete(key);
      return { valid: false, error: 'کۆدەکە هەڵەیە و هەوڵەکان تەواوبوون. کۆدێکی نوێ داوا بکە' };
    }
    return { valid: false, error: `کۆدی ٤ ژمارەیی هەڵەیە (${remaining} هەوڵ ماوە)` };
  }

  entry.verified = true;
  entry.verifiedUntil = Date.now() + VERIFIED_GRACE_MS;
  return { valid: true, normalized: cleanEmail };
}

function isEmailVerified(email) {
  const key = normalizeEmailKey(email);
  const entry = key ? otpStore.get(key) : null;
  if (!entry || !entry.verified) return false;
  if (Date.now() > entry.verifiedUntil) {
    otpStore.delete(key);
    return false;
  }
  return true;
}

function clearEmailOTP(email) {
  const key = normalizeEmailKey(email);
  if (key) otpStore.delete(key);
}

module.exports = {
  normalizePhoneNumber,
  createOTP,
  verifyOTP,
  isPhoneVerified,
  clearOTP,
  createEmailOTP,
  verifyEmailOTP,
  isEmailVerified,
  clearEmailOTP
};
