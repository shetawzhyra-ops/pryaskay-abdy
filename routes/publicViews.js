const jwt = require('jsonwebtoken');
const {
  isValidViewType,
  recordUniqueView,
  getSiteVisitorStats,
  recordSiteVisitPing,
  recordSiteVisitLeave
} = require('../lib/views');

function registerPublicViewsRoutes(app, { db, users, jwtSecret, io, publicWriteLimiter, getOnlineUsers }) {
  let lastStatsEmitAt = 0;

  function emitSiteStatsThrottled(stats) {
    if (!io || !stats) return;
    const now = Date.now();
    if (now - lastStatsEmitAt < 4000) return;
    lastStatsEmitAt = now;
    io.emit('site_stats_updated', {
      online: stats.online,
      today: stats.today,
      total: stats.total,
      day_key: stats.dayKey
    });
  }

  function extractUserId(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    try {
      const decoded = jwt.verify(authHeader.split(' ')[1], jwtSecret);
      if (decoded && decoded.id) {
        const u = users.findById(decoded.id);
        return u ? Number(u.id) : null;
      }
    } catch (e) {}
    return null;
  }

  // Batch or single view tracker: POST /api/views/track
  app.post('/api/views/track', publicWriteLimiter, (req, res) => {
    try {
      const body = req.body || {};
      let rawItems = [];
      if (Array.isArray(body.items)) {
        rawItems = body.items.slice(0, 20);
      } else if (body.type && body.id) {
        rawItems = [{ type: body.type, id: body.id }];
      }

      if (rawItems.length === 0) {
        return res.status(400).json({ success: false, error: 'هیچ پۆستێک دیاری نەکراوە' });
      }

      const userId = extractUserId(req);
      const clientId = String(req.headers['x-client-id'] || body.client_id || '').trim().slice(0, 120);
      const ip = String(req.ip || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const userAgent = String(req.headers['user-agent'] || '');

      const viewsMap = {};
      const seenReq = new Set();

      for (const item of rawItems) {
        const type = String(item && item.type || '').trim();
        const id = Number(item && item.id);
        if (!isValidViewType(type) || !Number.isInteger(id) || id <= 0) continue;
        const key = `${type}:${id}`;
        if (seenReq.has(key)) continue;
        seenReq.add(key);

        const result = recordUniqueView(db, {
          type,
          id,
          userId,
          clientId,
          ip,
          userAgent
        });

        if (result.valid) {
          viewsMap[key] = result.views;
          if (result.counted && io) {
            io.emit('post_views_updated', {
              type,
              entityId: id,
              views: result.views
            });
          }
        }
      }

      res.json({ success: true, views: viewsMap });
    } catch (err) {
      console.error('Track public views error:', err);
      res.status(500).json({ success: false, error: 'هەڵە لە تۆمارکردنی ژمارەی بینەر' });
    }
  });

  // Read-only live site stats: GET /api/site-stats
  app.get('/api/site-stats', (req, res) => {
    try {
      const sockMap = typeof getOnlineUsers === 'function' ? getOnlineUsers() : null;
      const stats = getSiteVisitorStats(db, sockMap);
      res.json({
        success: true,
        online: stats.online,
        today: stats.today,
        total: stats.total,
        day_key: stats.dayKey
      });
    } catch (err) {
      console.error('Site stats read error:', err);
      res.status(500).json({ success: false, error: 'هەڵە لە خوێندنەوەی ئاماری سەردانیکەران' });
    }
  });

  // Real-time presence + daily/total visit heartbeat: POST /api/site-stats/ping
  app.post('/api/site-stats/ping', (req, res) => {
    try {
      const body = req.body || {};
      const userId = extractUserId(req);
      const clientId = String(req.headers['x-client-id'] || body.client_id || '').trim().slice(0, 120);
      const tabId = String(body.tab_id || '').trim().slice(0, 80);
      const ip = String(req.ip || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const userAgent = String(req.headers['user-agent'] || '');
      const sockMap = typeof getOnlineUsers === 'function' ? getOnlineUsers() : null;

      const stats = recordSiteVisitPing(db, {
        userId,
        clientId,
        tabId,
        ip,
        userAgent,
        socketOnlineUsers: sockMap
      });

      if (stats.changed) {
        emitSiteStatsThrottled(stats);
      }

      res.json({
        success: true,
        online: stats.online,
        today: stats.today,
        total: stats.total,
        day_key: stats.dayKey
      });
    } catch (err) {
      console.error('Site stats ping error:', err);
      res.status(500).json({ success: false, error: 'هەڵە لە نوێکردنەوەی ئاماری سەردان' });
    }
  });

  // Tab unload presence cleanup (navigator.sendBeacon): POST /api/site-stats/leave
  app.post('/api/site-stats/leave', (req, res) => {
    try {
      let body = req.body || {};
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (e) { body = {}; }
      }
      const userId = extractUserId(req);
      const clientId = String(req.headers['x-client-id'] || body.client_id || '').trim().slice(0, 120);
      const tabId = String(body.tab_id || '').trim().slice(0, 80);
      const ip = String(req.ip || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const sockMap = typeof getOnlineUsers === 'function' ? getOnlineUsers() : null;

      const resLeave = recordSiteVisitLeave({
        userId,
        clientId,
        tabId,
        ip,
        socketOnlineUsers: sockMap
      });

      if (resLeave.changed) {
        const stats = getSiteVisitorStats(db, sockMap);
        emitSiteStatsThrottled(stats);
      }

      res.json({ success: true });
    } catch (err) {
      res.status(200).json({ success: true });
    }
  });
}

module.exports = { registerPublicViewsRoutes };
