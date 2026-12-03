const { normalizeDigits } = require('./registration');

const MAX_SHORT_TEXT_LEN = 15;
const MIN_TEXT_LEN = 2;
const MIN_AGE = 5;
const MAX_AGE = 120;

function cleanFieldText(val) {
  return String(val || '').replace(/\s+/g, ' ').trim();
}

function hasLetters(str) {
  return /[A-Za-z\u0600-\u06FF]/.test(String(str || ''));
}

function isJunkText(str) {
  const compact = cleanFieldText(str).replace(/\s+/g, '');
  if (compact.length >= 4 && /^(.)\1+$/.test(compact)) return true;
  if (/^[.\-_!?@#$%^&*+=~/\\0-9٠-٩۰-۹]+$/.test(compact)) return true;
  return false;
}

function validateShortTextField(rawVal, fieldLabel, emptyMsg, maxLen = MAX_SHORT_TEXT_LEN) {
  const val = cleanFieldText(rawVal);
  if (!val) {
    return { valid: false, error: emptyMsg };
  }
  if (Array.from(val).length > maxLen) {
    return {
      valid: false,
      error: `${fieldLabel} نابێت لە ${maxLen} پیت زیاتر بێت.`
    };
  }
  if (val.length < MIN_TEXT_LEN || !hasLetters(val) || isJunkText(val)) {
    return {
      valid: false,
      error: `تکایە ${fieldLabel} بە دروستی و بە وشە بنووسە.`
    };
  }
  return { valid: true, value: val };
}

function validateDreamAge(rawAge) {
  const cleaned = normalizeDigits(cleanFieldText(rawAge));
  if (!cleaned) {
    return { valid: false, error: 'تکایە تەمەنت بە ژمارە بنووسە.' };
  }
  if (!/^\d+$/.test(cleaned)) {
    return { valid: false, error: 'تەمەن دەبێت تەنها بە ژمارە بنووسرێت.' };
  }
  const ageNum = parseInt(cleaned, 10);
  if (!Number.isFinite(ageNum) || ageNum < MIN_AGE || ageNum > MAX_AGE) {
    return { valid: false, error: `تکایە تەمەنێکی دروست بە ژمارە بنووسە (${MIN_AGE} تا ${MAX_AGE}).` };
  }
  return { valid: true, value: ageNum };
}

function validateDreamProfilePayload(body = {}) {
  const nameRes = validateShortTextField(
    body.name,
    'ناو',
    'تکایە ناوی خۆت بنووسە (زۆرترین ١٥ پیت).'
  );
  if (!nameRes.valid) return { valid: false, field: 'name', error: nameRes.error };

  const ageRes = validateDreamAge(body.age);
  if (!ageRes.valid) return { valid: false, field: 'age', error: ageRes.error };

  const genderRaw = cleanFieldText(body.gender).toLowerCase();
  if (genderRaw !== 'male' && genderRaw !== 'female') {
    return { valid: false, field: 'gender', error: 'تکایە ڕەگەزەکەت (نێر یان مێ) دیاری بکە.' };
  }

  const maritalRaw = cleanFieldText(body.marital_status).toLowerCase();
  if (maritalRaw !== 'married' && maritalRaw !== 'single') {
    return { valid: false, field: 'marital_status', error: 'تکایە دیاری بکە هاوسەرگیریت کردووە یان نا.' };
  }

  const cityRes = validateShortTextField(
    body.city,
    'شار',
    'تکایە ناوی شارەکەت بنووسە (زۆرترین ١٥ پیت).'
  );
  if (!cityRes.valid) return { valid: false, field: 'city', error: cityRes.error };

  const profRes = validateShortTextField(
    body.profession,
    'پیشە',
    'تکایە پیشەکەت بنووسە (زۆرترین ١٥ پیت).'
  );
  if (!profRes.valid) return { valid: false, field: 'profession', error: profRes.error };

  return {
    valid: true,
    data: {
      name: nameRes.value,
      age: ageRes.value,
      gender: genderRaw,
      marital_status: maritalRaw,
      city: cityRes.value,
      profession: profRes.value
    }
  };
}

function isDreamProfileComplete(session) {
  if (!session) return false;
  const check = validateDreamProfilePayload({
    name: session.dreamer_name,
    age: session.dreamer_age,
    gender: session.dreamer_gender,
    marital_status: session.dreamer_marital_status,
    city: session.dreamer_city,
    profession: session.dreamer_profession
  });
  return check.valid;
}

module.exports = {
  MAX_SHORT_TEXT_LEN,
  validateShortTextField,
  validateDreamAge,
  validateDreamProfilePayload,
  isDreamProfileComplete
};
