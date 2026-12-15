const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const { normalizePhoneNumber } = require('./otp');

// Isolated WhatsApp auth & metadata paths inside پریاسکەی عەبدی
const DATA_DIR = path.join(__dirname, '..', 'data');
const AUTH_DIR = path.join(DATA_DIR, 'whatsapp-auth');
const SESSION_FILE = path.join(DATA_DIR, 'whatsapp-session.json');
const DEFAULT_WA_PHONE = (process.env.WA_DEFAULT_PHONE || '07727724637').trim();

const quietLogger = {
  level: 'silent',
  child: () => quietLogger,
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  fatal: () => {}
};

let sock = null;
let initPromise = null;
let reconnectTimer = null;
let reconnectAttempts = 0;

let state = {
  status: 'disconnected', // 'disconnected' | 'connecting' | 'qr_ready' | 'pairing_code_ready' | 'connected'
  qrCodeDataUrl: null,
  pairingCode: null,
  pairingPhone: null,
  connectedPhone: null,
  totalSent: 0,
  lastConnectedAt: null,
  lastError: null
};

function ensureDataDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
}

function loadSessionMeta() {
  try {
    if (fs.existsSync(SESSION_FILE)) {
      const data = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
      state.totalSent = Number(data.totalSent) || 0;
      state.lastConnectedAt = data.lastConnectedAt || null;
      if (data.connectedPhone) state.connectedPhone = data.connectedPhone;
    }
  } catch (e) {}
}

function saveSessionMeta() {
  try {
    ensureDataDir();
    fs.writeFileSync(
      SESSION_FILE,
      JSON.stringify(
        {
          connectedPhone: state.connectedPhone,
          totalSent: state.totalSent,
          lastConnectedAt: state.lastConnectedAt,
          updatedAt: Date.now()
        },
        null,
        2
      ),
      'utf8'
    );
  } catch (e) {}
}

loadSessionMeta();

function clearAuthFiles() {
  try {
    if (fs.existsSync(AUTH_DIR)) {
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    }
  } catch (e) {}
}

function destroySocket() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (sock) {
    try { sock.ev.removeAllListeners(); } catch (e) {}
    try { sock.end(undefined); } catch (e) {}
    sock = null;
  }
}

/**
 * Initialize Baileys WhatsApp Web socket.
 * @param {object} opts
 * @param {boolean} opts.forceFresh - Destroy active/unpaired socket and generate a fresh session.
 * @param {string|null} opts.pairingPhone - Optional international phone digits to request an 8-char Pairing Code.
 */
async function initWhatsApp(opts = {}) {
  const { forceFresh = false, pairingPhone = null } = opts;

  if (initPromise) {
    await initPromise;
    if (!forceFresh && !pairingPhone) return getWhatsAppStatus();
  }

  initPromise = (async () => {
    try {
      const baileys = await import('@whiskeysockets/baileys');
      const makeWASocket = baileys.makeWASocket;
      const useMultiFileAuthState = baileys.useMultiFileAuthState;
      const DisconnectReason = baileys.DisconnectReason;
      const fetchLatestBaileysVersion = baileys.fetchLatestBaileysVersion;
      const Browsers = baileys.Browsers;

      if (forceFresh) {
        destroySocket();
        clearAuthFiles();
        state.connectedPhone = null;
        state.qrCodeDataUrl = null;
        state.pairingCode = null;
        state.pairingPhone = null;
      } else if (sock) {
        destroySocket();
      }

      ensureDataDir();
      fs.mkdirSync(AUTH_DIR, { recursive: true });

      const authStateObj = await useMultiFileAuthState(AUTH_DIR);
      const authState = authStateObj.state;
      const saveCreds = authStateObj.saveCreds;

      let version;
      try {
        const res = await fetchLatestBaileysVersion();
        version = res.version;
      } catch (e) {
        version = undefined;
      }

      state.status = 'connecting';
      state.lastError = null;
      if (!pairingPhone) {
        state.pairingCode = null;
        state.pairingPhone = null;
      } else {
        state.qrCodeDataUrl = null;
      }

      const socketConfig = {
        auth: authState,
        logger: quietLogger,
        printQRInTerminal: false,
        browser: Browsers.macOS('Desktop'),
        syncFullHistory: false,
        markOnlineOnConnect: false,
        connectTimeoutMs: 60000
      };
      if (version) socketConfig.version = version;

      const currentSock = makeWASocket(socketConfig);
      sock = currentSock;

      currentSock.ev.on('creds.update', saveCreds);

      currentSock.ev.on('connection.update', async (update) => {
        if (sock !== currentSock) return;
        const { connection, lastDisconnect, qr } = update;

        if (qr && !pairingPhone) {
          try {
            state.qrCodeDataUrl = await QRCode.toDataURL(qr, {
              width: 280,
              margin: 2,
              color: { dark: '#1a0a10', light: '#ffffff' }
            });
            state.status = 'qr_ready';
            state.pairingCode = null;
            state.lastError = null;
          } catch (err) {
            state.lastError = 'هەڵە لە دروستکردنی QR کۆد';
          }
        }

        if (connection === 'open') {
          reconnectAttempts = 0;
          const rawId = currentSock.user && currentSock.user.id ? String(currentSock.user.id) : '';
          const phone = rawId.split(':')[0].split('@')[0];
          state.status = 'connected';
          state.connectedPhone = phone || state.connectedPhone || null;
          state.qrCodeDataUrl = null;
          state.pairingCode = null;
          state.pairingPhone = null;
          state.lastConnectedAt = Date.now();
          state.lastError = null;
          saveSessionMeta();
        }

        if (connection === 'close') {
          const statusCode =
            lastDisconnect && lastDisconnect.error && lastDisconnect.error.output
              ? lastDisconnect.error.output.statusCode
              : null;
          const loggedOut = statusCode === DisconnectReason.loggedOut;

          if (loggedOut) {
            clearAuthFiles();
            sock = null;
            state.status = 'disconnected';
            state.connectedPhone = null;
            state.qrCodeDataUrl = null;
            state.pairingCode = null;
            state.pairingPhone = null;
            state.lastError = 'پەیوەندیی واتساپ پچڕێنرا (Logged out)';
            saveSessionMeta();
            return;
          }

          const hasCreds = fs.existsSync(path.join(AUTH_DIR, 'creds.json'));
          if (hasCreds && reconnectAttempts < 6) {
            reconnectAttempts += 1;
            const delay = Math.min(3000 * reconnectAttempts, 15000);
            state.status = 'connecting';
            if (reconnectTimer) clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => {
              initWhatsApp().catch(() => {});
            }, delay);
          } else {
            sock = null;
            state.status = 'disconnected';
            if (lastDisconnect && lastDisconnect.error) {
              state.lastError = 'پەیوەندی بە واتساپ نەما، تکایە دووبارە هەوڵبدە';
            }
          }
        }
      });

      if (pairingPhone) {
        const cleanPhone = normalizePhoneNumber(pairingPhone);
        if (!cleanPhone || cleanPhone.length < 7) {
          throw new Error('ژمارەی تەلەفون نادروستە بۆ Pairing Code');
        }
        if (!authState.creds.registered) {
          await new Promise((r) => setTimeout(r, 2500));
          if (sock === currentSock && !authState.creds.registered) {
            const code = await currentSock.requestPairingCode(cleanPhone);
            state.pairingCode = code;
            state.pairingPhone = cleanPhone;
            state.status = 'pairing_code_ready';
            state.qrCodeDataUrl = null;
            state.lastError = null;
          }
        }
      }
    } catch (err) {
      state.lastError = err && err.message ? err.message : 'هەڵە لە کارپێکردنی واتساپ';
      if (state.status !== 'connected') {
        state.status = 'disconnected';
      }
      throw err;
    } finally {
      initPromise = null;
    }
  })();

  await initPromise;
  return getWhatsAppStatus();
}

/**
 * Generate / refresh QR code (always clears unpaired session so a fresh QR appears cleanly).
 */
async function refreshWhatsAppQR() {
  await initWhatsApp({ forceFresh: true });
  const deadline = Date.now() + 4500;
  while (Date.now() < deadline && state.status !== 'qr_ready' && state.status !== 'connected') {
    await new Promise((r) => setTimeout(r, 250));
  }
  return getWhatsAppStatus();
}

/**
 * Request an 8-character WhatsApp Pairing Code for linking a specific phone number.
 */
async function requestWhatsAppPairingCode(phone) {
  const cleanPhone = normalizePhoneNumber(phone || DEFAULT_WA_PHONE);
  if (!cleanPhone || cleanPhone.length < 7) {
    throw new Error('تکایە ژمارەیەکی تەلەفونی دروست بنووسە (بۆ نموونە: 07727724637)');
  }
  await initWhatsApp({ forceFresh: true, pairingPhone: cleanPhone });
  return getWhatsAppStatus();
}

/**
 * Disconnect & unlink the current WhatsApp number so another number can be connected.
 */
async function disconnectWhatsApp() {
  if (sock) {
    try { await sock.logout(); } catch (e) {}
  }
  destroySocket();
  clearAuthFiles();
  state.status = 'disconnected';
  state.qrCodeDataUrl = null;
  state.pairingCode = null;
  state.pairingPhone = null;
  state.connectedPhone = null;
  state.lastError = null;
  saveSessionMeta();
  return getWhatsAppStatus();
}

/**
 * Send any text message via the connected WhatsApp number.
 * Checks number existence cleanly and updates totalSent counter on success.
 */
async function sendWhatsAppText(phone, text) {
  if (!sock || state.status !== 'connected') {
    return {
      success: false,
      notConnected: true,
      error: 'سیستەمی واتساپی سایت هێشتا بە ژمارەی تەلەفونەوە نەبەستراوەتەوە. تکایە بەڕێوەبەری گشتی لە بەشی واتساپ ژمارەیەک ببەستێتەوە.'
    };
  }

  const cleanPhone = normalizePhoneNumber(phone);
  if (!cleanPhone || cleanPhone.length < 7) {
    return { success: false, invalidPhone: true, error: 'ژمارەی تەلەفون نادروستە' };
  }

  let targetJid = `${cleanPhone}@s.whatsapp.net`;
  try {
    const check = await sock.onWhatsApp(targetJid);
    if (Array.isArray(check) && check.length > 0) {
      if (!check[0].exists) {
        return { success: false, error: 'ئەم ژمارەی تەلەفونە ئەکاونتی واتساپی لەسەر نییە' };
      }
      if (check[0].jid) targetJid = check[0].jid;
    }
  } catch (e) {
    // Proceed cleanly if onWhatsApp lookup is throttled
  }

  try {
    await sock.sendMessage(targetJid, { text: String(text || '') });
    state.totalSent += 1;
    saveSessionMeta();
    return { success: true, phone: cleanPhone };
  } catch (err) {
    console.error('WhatsApp sendMessage error:', err);
    return {
      success: false,
      error: 'ناردنی نامە لە ڕێگەی واتساپەوە سەرکەوتوو نەبوو، تکایە دووبارە هەوڵبدە'
    };
  }
}

/**
 * Send a 4-digit OTP code via the connected WhatsApp number.
 */
async function sendWhatsAppOTP(phone, code) {
  const message =
    `🕌 *پلاتفۆرمی پریاسکەی عەبدی*\n\n` +
    `کۆدی دڵنیاکردنەوەی تۆمارکردنەکەت: *${code}*\n\n` +
    `ئەم کۆدە بۆ ماوەی ٣ خولەک کارایە.\n` +
    `تکایە کۆدەکە مەدە بە هیچ کەسێک.`;

  const res = await sendWhatsAppText(phone, message);
  if (!res.success && !res.notConnected && !res.invalidPhone && !res.error) {
    return { success: false, error: 'ناردنی کۆد لە ڕێگەی واتساپەوە سەرکەوتوو نەبوو، تکایە دووبارە هەوڵبدە' };
  }
  return res;
}

/**
 * Build the Kurdish acceptance welcome message sent to approved students via WhatsApp.
 */
function buildApprovalWhatsAppMessage(user) {
  const fullName = String((user && (user.full_name || user.username)) || 'خوێندکاری بەڕێز').trim();
  const username = String((user && user.username) || '').trim();
  const usernameLine = username ? `🔑 ناوی بەکارهێنەر: *${username}*\n` : '';
  return (
    `🕌 *پلاتفۆرمی پریاسکەی عەبدی*\n\n` +
    `سڵاو و ڕێز بەڕێز *${fullName}* 🌸\n\n` +
    `مژدەت لێبێت! داواکارییەکەت پەسەند کرا و بە فەرمی وەک خوێندکار لە *پریاسکەی عەبدی* *وەرگیراویت* 🎓✨\n\n` +
    usernameLine +
    `🌐 ناونیشانی سایت: https://pryaska.net\n\n` +
    `دەتوانیت ئێستا بچیتە ناو هەژمارەکەتەوە و سوودمەند ببیت لە هۆبەکان، وانەکان و پریاسکەی خەونەکان.\n` +
    `بەخێربێیت و سەرکەوتوو بیت 🤍🌿`
  );
}

/**
 * Send the acceptance notification via WhatsApp when an applicant is approved.
 * Never throws; returns structured delivery metadata so approval never fails on WA outage.
 */
async function sendWhatsAppApprovalNotice(user) {
  if (!user || !user.phone || !String(user.phone).trim()) {
    return { success: false, invalidPhone: true, error: 'ژمارەی واتساپی بەکارهێنەر تۆمار نەکراوە' };
  }
  const message = buildApprovalWhatsAppMessage(user);
  return sendWhatsAppText(user.phone, message);
}

/**
 * Return current WhatsApp gateway status for Admin UI / Registration checks.
 */
function getWhatsAppStatus() {
  return {
    status: state.status,
    connected: state.status === 'connected',
    qrCodeDataUrl: state.qrCodeDataUrl,
    pairingCode: state.pairingCode,
    pairingPhone: state.pairingPhone,
    connectedPhone: state.connectedPhone,
    defaultPhoneHint: DEFAULT_WA_PHONE,
    totalSent: state.totalSent,
    lastConnectedAt: state.lastConnectedAt,
    lastError: state.lastError
  };
}

/**
 * Auto-resume WhatsApp socket on server boot ONLY if previously linked credentials exist.
 */
function autoInitIfSessionExists() {
  const credsPath = path.join(AUTH_DIR, 'creds.json');
  if (fs.existsSync(credsPath)) {
    initWhatsApp().catch((err) => {
      console.warn('⚠️ WhatsApp auto-init warning:', err && err.message ? err.message : err);
    });
  }
}

module.exports = {
  initWhatsApp,
  refreshWhatsAppQR,
  requestWhatsAppPairingCode,
  disconnectWhatsApp,
  sendWhatsAppText,
  sendWhatsAppOTP,
  buildApprovalWhatsAppMessage,
  sendWhatsAppApprovalNotice,
  getWhatsAppStatus,
  autoInitIfSessionExists,
  DEFAULT_WA_PHONE
};
