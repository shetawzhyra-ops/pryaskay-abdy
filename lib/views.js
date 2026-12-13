const crypto = require('crypto');

/**
 * Unique, Bot-Filtered Real View Counter Engine
 * Supports: 'article' (پریاسکەی وتار), 'poem' (پریاسکەی عەبدی), 'faq' (وەڵامی پرسیارە باوەکان), 'dream' (خەونە لێکدراوەکان).
 */
const ENTITY_TABLES = {
  article: { table: 'articles', extraWhere: "AND status = 'approved'" },
  poem: { table: 'poems', extraWhere: '' },
  faq: { table: 'faq_posts', extraWhere: '' },
  feedback: { table: 'feedback_posts', extraWhere: '' },
  dream: { table: 'dream_posts', extraWhere: '' }
};

const BOT_UA_REGEX = /(bot|crawl|spider|slurp|curl\/|wget\/|python-|postmanruntime|insomnia|facebookexternalhit|telegrambot|whatsapp|bingpreview|ahrefs|semrush|mj12bot|dotbot|bytespider|gptbot|claudebot|petalbot|yandex|lighthouse|pagespeed|applebot|google-read-aloud)/i;

function isValidViewType(type) {
  return Object.prototype.hasOwnProperty.call(ENTITY_TABLES, String(type || '').trim());
}

function isBotUserAgent(ua) {
  const s = String(ua || '').trim();
  if (!s || s.length < 10) return true;
  return BOT_UA_REGEX.test(s);
}

function getTargetRow(db, type, id) {
  const cfg = ENTITY_TABLES[type];
  if (!cfg) return null;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) return null;
  try {
    return db.prepare(`SELECT id, COALESCE(views, 0) AS views FROM ${cfg.table} WHERE id = ? ${cfg.extraWhere}`).get(numId) || null;
  } catch (e) {
    return null;
  }
}

function hashIp(ip) {
  const raw = String(ip || '').trim();
  if (!raw) return '';
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
}

function recordUniqueView(db, { type, id, userId = null, clientId = '', ip = '', userAgent = '' }) {
  const cleanType = String(type || '').trim();
  const numId = Number(id);
  if (!isValidViewType(cleanType) || !Number.isInteger(numId) || numId <= 0) {
    return { valid: false, error: 'جۆر یان ناسنامەی پۆست نادروستە' };
  }

  const target = getTargetRow(db, cleanType, numId);
  if (!target) {
    return { valid: false, status: 404, error: 'پۆستەکە نەدۆزرایەوە' };
  }

  if (isBotUserAgent(userAgent)) {
    return { valid: true, counted: false, botFiltered: true, views: Number(target.views) || 0 };
  }

  const cleanClient = String(clientId || '').trim().slice(0, 120);
  const ipHash = hashIp(ip);

  let viewerKey = '';
  if (userId && Number(userId) > 0) {
    viewerKey = `u:${Number(userId)}`;
  } else if (cleanClient.length >= 6) {
    viewerKey = `c:${cleanClient}`;
  } else if (ipHash) {
    viewerKey = `ip:${ipHash}`;
  } else {
    return { valid: true, counted: false, views: Number(target.views) || 0 };
  }

  // Secondary anti-inflation guard: limit anonymous localStorage-cleared views from same IP+post in 24h
  if (!userId && ipHash) {
    const existingExact = db.prepare(
      'SELECT 1 FROM post_views WHERE entity_type = ? AND entity_id = ? AND viewer_key = ?'
    ).get(cleanType, numId, viewerKey);
    if (existingExact) {
      return { valid: true, counted: false, views: Number(target.views) || 0 };
    }
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const recentAnonIpCount = db.prepare(
      "SELECT COUNT(*) AS cnt FROM post_views WHERE entity_type = ? AND entity_id = ? AND ip_hash = ? AND viewer_key NOT LIKE 'u:%' AND created_at > ?"
    ).get(cleanType, numId, ipHash, dayAgo);
    if (recentAnonIpCount && recentAnonIpCount.cnt >= 3) {
      return { valid: true, counted: false, views: Number(target.views) || 0 };
    }
  }

  const cfg = ENTITY_TABLES[cleanType];
  const now = Date.now();
  let counted = false;

  db.exec('BEGIN IMMEDIATE');
  try {
    const ins = db.prepare(
      'INSERT OR IGNORE INTO post_views (entity_type, entity_id, viewer_key, ip_hash, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(cleanType, numId, viewerKey, ipHash, now);

    if (ins && ins.changes === 1) {
      db.prepare(`UPDATE ${cfg.table} SET views = COALESCE(views, 0) + 1 WHERE id = ?`).run(numId);
      counted = true;
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e) {}
    throw err;
  }

  const refreshed = db.prepare(`SELECT COALESCE(views, 0) AS views FROM ${cfg.table} WHERE id = ?`).get(numId);
  return {
    valid: true,
    counted,
    views: refreshed ? Number(refreshed.views) : (Number(target.views) || 0)
  };
}

const SITE_ONLINE_TTL_MS = 95 * 1000;
const activeSiteVisitors = new Map(); // visitorKey -> Map<tabId, expiresAt>
let siteStatsSeeded = false;

function getBaghdadDayKey(ts = Date.now()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Baghdad',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date(ts));
  } catch (e) {
    return new Date(ts + 3 * 3600 * 1000).toISOString().slice(0, 10);
  }
}

function resolveVisitorKey({ userId = null, clientId = '', ip = '' }) {
  const cleanClient = String(clientId || '').trim().slice(0, 120);
  const ipHash = hashIp(ip);
  let visitorKey = '';
  if (userId && Number(userId) > 0) {
    visitorKey = `u:${Number(userId)}`;
  } else if (cleanClient.length >= 6) {
    visitorKey = `c:${cleanClient}`;
  } else if (ipHash) {
    visitorKey = `ip:${ipHash}`;
  }
  return { visitorKey, ipHash };
}

function ensureSiteStatsSeeded(db) {
  if (siteStatsSeeded) return;
  try {
    const marker = db.prepare("SELECT val FROM site_stats_meta WHERE key = 'seeded_from_views'").get();
    if (!marker) {
      db.exec(`
        INSERT OR IGNORE INTO site_daily_visits (day_key, visitor_key, ip_hash, first_seen_at, last_seen_at, hits)
        SELECT
          strftime('%Y-%m-%d', created_at / 1000 + 10800, 'unixepoch') AS day_key,
          viewer_key AS visitor_key,
          COALESCE(MAX(ip_hash), '') AS ip_hash,
          MIN(created_at) AS first_seen_at,
          MAX(created_at) AS last_seen_at,
          COUNT(*) AS hits
        FROM post_views
        WHERE created_at > 0 AND viewer_key IS NOT NULL AND viewer_key != ''
        GROUP BY day_key, viewer_key;
        INSERT OR REPLACE INTO site_stats_meta (key, val) VALUES ('seeded_from_views', 1);
      `);
    }
    siteStatsSeeded = true;
  } catch (e) {}
}

function pruneAndCountOnline(now = Date.now(), socketOnlineUsers = null) {
  const uniqueOnline = new Set();

  for (const [vKey, tabs] of activeSiteVisitors.entries()) {
    for (const [tabId, exp] of tabs.entries()) {
      if (exp <= now) tabs.delete(tabId);
    }
    if (tabs.size === 0) {
      activeSiteVisitors.delete(vKey);
    } else {
      uniqueOnline.add(vKey);
    }
  }

  if (socketOnlineUsers && typeof socketOnlineUsers.values === 'function') {
    for (const u of socketOnlineUsers.values()) {
      if (u && u.id) {
        uniqueOnline.add(`u:${Number(u.id)}`);
      }
    }
  }

  return uniqueOnline.size;
}

function getSiteVisitorStats(db, socketOnlineUsers = null) {
  ensureSiteStatsSeeded(db);
  const now = Date.now();
  const dayKey = getBaghdadDayKey(now);
  const online = pruneAndCountOnline(now, socketOnlineUsers);
  let today = 0;
  let total = 0;
  try {
    const todayRow = db.prepare('SELECT COUNT(*) AS cnt FROM site_daily_visits WHERE day_key = ?').get(dayKey);
    const totalRow = db.prepare('SELECT COUNT(*) AS cnt FROM site_daily_visits').get();
    today = todayRow ? Number(todayRow.cnt) || 0 : 0;
    total = totalRow ? Number(totalRow.cnt) || 0 : 0;
  } catch (e) {}
  return { online, today, total, dayKey };
}

function recordSiteVisitPing(db, { userId = null, clientId = '', tabId = '', ip = '', userAgent = '', socketOnlineUsers = null }) {
  ensureSiteStatsSeeded(db);
  const now = Date.now();
  const dayKey = getBaghdadDayKey(now);

  if (isBotUserAgent(userAgent)) {
    const stats = getSiteVisitorStats(db, socketOnlineUsers);
    return { ...stats, botFiltered: true, changed: false };
  }

  const { visitorKey, ipHash } = resolveVisitorKey({ userId, clientId, ip });
  let changed = false;

  if (visitorKey) {
    const cleanTab = String(tabId || 'default').trim().slice(0, 80) || 'default';
    const prevOnline = pruneAndCountOnline(now, socketOnlineUsers);
    let tabs = activeSiteVisitors.get(visitorKey);
    const hadVisitor = Boolean(tabs && tabs.size > 0);
    if (!tabs) {
      tabs = new Map();
      activeSiteVisitors.set(visitorKey, tabs);
    }
    tabs.set(cleanTab, now + SITE_ONLINE_TTL_MS);

    try {
      let allowDailyInsert = true;
      if (!userId && ipHash) {
        const existingExact = db.prepare(
          'SELECT 1 FROM site_daily_visits WHERE day_key = ? AND visitor_key = ?'
        ).get(dayKey, visitorKey);
        if (!existingExact) {
          const sameIpToday = db.prepare(
            "SELECT COUNT(*) AS cnt FROM site_daily_visits WHERE day_key = ? AND ip_hash = ? AND visitor_key NOT LIKE 'u:%'"
          ).get(dayKey, ipHash);
          if (sameIpToday && Number(sameIpToday.cnt) >= 5) {
            allowDailyInsert = false;
          }
        }
      }

      if (allowDailyInsert) {
        const res = db.prepare(`
          INSERT INTO site_daily_visits (day_key, visitor_key, ip_hash, first_seen_at, last_seen_at, hits)
          VALUES (?, ?, ?, ?, ?, 1)
          ON CONFLICT(day_key, visitor_key) DO UPDATE SET
            last_seen_at = excluded.last_seen_at,
            hits = site_daily_visits.hits + 1
        `).run(dayKey, visitorKey, ipHash, now, now);
        if (res && res.changes > 0 && !hadVisitor) {
          changed = true;
        }
      }
    } catch (e) {}

    const nextOnline = pruneAndCountOnline(now, socketOnlineUsers);
    if (nextOnline !== prevOnline) changed = true;
  }

  const stats = getSiteVisitorStats(db, socketOnlineUsers);
  return { ...stats, botFiltered: false, changed };
}

function recordSiteVisitLeave({ userId = null, clientId = '', tabId = '', ip = '', socketOnlineUsers = null }) {
  const { visitorKey } = resolveVisitorKey({ userId, clientId, ip });
  const cleanTab = String(tabId || 'default').trim().slice(0, 80) || 'default';
  const prevOnline = pruneAndCountOnline(Date.now(), socketOnlineUsers);
  if (visitorKey && activeSiteVisitors.has(visitorKey)) {
    const tabs = activeSiteVisitors.get(visitorKey);
    tabs.delete(cleanTab);
    if (tabs.size === 0) {
      activeSiteVisitors.delete(visitorKey);
    }
  }
  const nextOnline = pruneAndCountOnline(Date.now(), socketOnlineUsers);
  return { online: nextOnline, changed: nextOnline !== prevOnline };
}

module.exports = {
  isValidViewType,
  isBotUserAgent,
  recordUniqueView,
  getBaghdadDayKey,
  getSiteVisitorStats,
  recordSiteVisitPing,
  recordSiteVisitLeave
};
