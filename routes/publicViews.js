const jwt = require('jsonwebtoken');
const { isValidViewType, recordUniqueView } = require('../lib/views');

function registerPublicViewsRoutes(app, { db, users, jwtSecret, io, publicWriteLimiter }) {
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
}

module.exports = { registerPublicViewsRoutes };
