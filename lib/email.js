const path = require('path');
const fs = require('fs');
const nodemailer = require('nodemailer');

const DATA_DIR = path.join(__dirname, '..', 'data');
const EMAIL_CONFIG_FILE = path.join(DATA_DIR, 'email-config.json');

function readSavedConfig() {
  const envUser = String(process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const envPass = String(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  if (envUser && envPass) {
    return {
      host: String(process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
      port: Number(process.env.SMTP_PORT || 465),
      secure: process.env.SMTP_SECURE !== 'false',
      user: envUser,
      pass: envPass,
      fromName: String(process.env.SMTP_FROM_NAME || 'پریاسکە').trim(),
      source: 'env'
    };
  }
  try {
    if (fs.existsSync(EMAIL_CONFIG_FILE)) {
      const raw = JSON.parse(fs.readFileSync(EMAIL_CONFIG_FILE, 'utf8'));
      const user = String(raw.user || '').trim();
      const pass = String(raw.pass || '').replace(/\s+/g, '').trim();
      if (user && pass) {
        return {
          host: String(raw.host || 'smtp.gmail.com').trim(),
          port: Number(raw.port || 465),
          secure: raw.secure !== false,
          user,
          pass,
          fromName: String(raw.fromName || 'پریاسکە').trim(),
          totalSent: Number(raw.totalSent) || 0,
          source: 'file'
        };
      }
    }
  } catch (e) {}
  return { host: 'smtp.gmail.com', port: 465, secure: true, user: '', pass: '', fromName: 'پریاسکە', totalSent: 0, source: 'none' };
}

function incrementTotalSent() {
  try {
    if (fs.existsSync(EMAIL_CONFIG_FILE)) {
      const raw = JSON.parse(fs.readFileSync(EMAIL_CONFIG_FILE, 'utf8'));
      raw.totalSent = (Number(raw.totalSent) || 0) + 1;
      raw.updatedAt = Date.now();
      fs.writeFileSync(EMAIL_CONFIG_FILE, JSON.stringify(raw, null, 2), 'utf8');
    }
  } catch (e) {}
}

function createTransporter(cfg) {
  return nodemailer.createTransport({
    host: cfg.host || 'smtp.gmail.com',
    port: cfg.port || 465,
    secure: cfg.secure !== false,
    auth: {
      user: cfg.user,
      pass: cfg.pass
    },
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
}

function getEmailStatus() {
  const cfg = readSavedConfig();
  return {
    configured: Boolean(cfg.user && cfg.pass),
    user: cfg.user || '',
    host: cfg.host,
    totalSent: cfg.totalSent || 0,
    source: cfg.source
  };
}

async function saveEmailConfig({ user, pass, host = 'smtp.gmail.com', port = 465 }) {
  const cleanUser = String(user || '').trim().toLowerCase();
  const cleanPass = String(pass || '').replace(/\s+/g, '').trim();
  if (!cleanUser || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanUser)) {
    throw new Error('تکایە جیمەیڵێکی دروست بنووسە');
  }
  if (!cleanPass || cleanPass.length < 8) {
    throw new Error('تکایە App Passwordی جیمەیڵ بنووسە (١٦ پیت)');
  }

  const testCfg = {
    host: String(host || 'smtp.gmail.com').trim(),
    port: Number(port) || 465,
    secure: (Number(port) || 465) === 465,
    user: cleanUser,
    pass: cleanPass,
    fromName: 'پریاسکە'
  };

  const transporter = createTransporter(testCfg);
  await transporter.verify();

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const prev = fs.existsSync(EMAIL_CONFIG_FILE)
    ? (() => { try { return JSON.parse(fs.readFileSync(EMAIL_CONFIG_FILE, 'utf8')); } catch { return {}; } })()
    : {};
  fs.writeFileSync(EMAIL_CONFIG_FILE, JSON.stringify({
    ...testCfg,
    totalSent: Number(prev.totalSent) || 0,
    updatedAt: Date.now()
  }, null, 2), 'utf8');

  return getEmailStatus();
}

async function sendEmailMessage(toEmail, subject, text, html = null) {
  const cfg = readSavedConfig();
  if (!cfg.user || !cfg.pass) {
    return {
      success: false,
      notConfigured: true,
      error: 'سیستەمی ناردنی کۆدی جیمەیڵ هێشتا ڕێکنەخراوە. تکایە بەڕێوبەر لە بەشی بەڕێوبەرایەتی جیمەیڵەکە ببەستێتەوە.'
    };
  }
  const to = String(toEmail || '').trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) {
    return { success: false, error: 'ناونیشانی جیمەیڵ نادروستە' };
  }

  try {
    const transporter = createTransporter(cfg);
    await transporter.sendMail({
      from: `"${cfg.fromName || 'پریاسکە'}" <${cfg.user}>`,
      to,
      subject,
      text,
      ...(html ? { html } : {})
    });
    incrementTotalSent();
    return { success: true };
  } catch (err) {
    console.error('Pryaska email send error:', err);
    return {
      success: false,
      error: 'ناردنی نامە بۆ جیمەیڵ سەرکەوتوو نەبوو، تکایە دڵنیابە لە جیمەیڵەکەت'
    };
  }
}

async function sendEmailOTP(toEmail, code) {
  const subject = `کۆدی دڵنیاکردنەوەی پریاسکە: ${code}`;
  const text =
    `🕌 پریاسکەی عەبدی\n\n` +
    `کۆدی دڵنیاکردنەوەی تۆمارکردنەکەت: ${code}\n\n` +
    `ئەم کۆدە بۆ ماوەی ٣ خولەک کارایە.\n` +
    `تکایە کۆدەکە مەدە بە هیچ کەسێک.`;
  const html = `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;background:#fbf7f0;border:1px solid #d4b895;border-radius:16px;color:#361c0c;text-align:center;">
      <h2 style="margin:0 0 8px;color:#9c6130;">🕌 پریاسکەی عەبدی</h2>
      <p style="font-size:14px;margin:0 0 18px;">کۆدی دڵنیاکردنەوەی تۆمارکردنەکەت:</p>
      <div style="font-size:32px;font-weight:900;letter-spacing:10px;background:#fff;border:2px dashed #b67943;border-radius:12px;padding:14px;color:#1e242b;display:inline-block;">
        ${code}
      </div>
      <p style="font-size:12px;color:#6b4829;margin:18px 0 0;">ئەم کۆدە بۆ ماوەی ٣ خولەک کارایە. تکایە مەیدە بە هیچ کەسێک.</p>
    </div>
  `;
  return sendEmailMessage(toEmail, subject, text, html);
}

module.exports = {
  getEmailStatus,
  saveEmailConfig,
  sendEmailMessage,
  sendEmailOTP
};
