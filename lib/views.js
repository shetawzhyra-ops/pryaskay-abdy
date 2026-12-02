const crypto = require('crypto');

/**
 * Unique, Bot-Filtered Real View Counter Engine
 * Supports: 'article' (پریاسکەی وتار), 'poem' (پریاسکەی عەبدی), 'faq' (وەڵامی پرسیارە باوەکان).
 */
const ENTITY_TABLES = {
  article: { table: 'articles', extraWhere: "AND status = 'approved'" },
  poem: { table: 'poems', extraWhere: '' },
  faq: { table: 'faq_posts', extraWhere: '' }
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

module.exports = {
  isValidViewType,
  isBotUserAgent,
  recordUniqueView
};
