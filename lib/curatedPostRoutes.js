const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

/**
 * Shared REST & media route builder for curated rich-post sections managed by Mamosta Azad
 * (such as /api/faq and /api/feedback). Supports audio/image/video media, alignment, and public likes.
 */
function registerCuratedPostRoutes(app, {
  basePath,
  listKey,
  itemKey,
  socketPrefix,
  fetchError,
  forbiddenError,
  createError,
  reactError
}, {
  model,
  users,
  jwtSecret,
  upload,
  optimizeSingleFile,
  scheduleSearchReindex,
  io
}) {
  function resolveAuth(req) {
    let authedUser = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.split(' ')[1], jwtSecret);
        if (decoded && decoded.id) {
          authedUser = users.findById(decoded.id);
        }
      } catch (e) {}
    }
    const uname = String(authedUser?.username || '').toLowerCase().trim();
    const isManager = Boolean(
      authedUser && (uname === 'azad' || Number(authedUser.id) === 6)
    );
    return { authedUser, isManager };
  }

  function requireManager(req, res) {
    const { authedUser, isManager } = resolveAuth(req);
    if (!authedUser) {
      res.status(401).json({ success: false, error: 'تکایە سەرەتا بچۆ ژوورەوە' });
      return null;
    }
    if (!isManager) {
      res.status(403).json({ success: false, error: forbiddenError });
      return null;
    }
    return authedUser;
  }

  // Public list
  app.get(basePath, (req, res) => {
    try {
      const clientId = req.headers['x-client-id'] || '';
      const list = model.getAll(clientId);
      res.json({ success: true, [listKey]: list });
    } catch (err) {
      res.status(500).json({ success: false, error: fetchError });
    }
  });

  // Media upload (audio / image / video) for Mamosta Azad
  app.post(`${basePath}/upload-media`, (req, res) => {
    const authedUser = requireManager(req, res);
    if (!authedUser) return;

    upload.single('media')(req, res, async (err) => {
      if (err) {
        return res.status(400).json({ success: false, error: err.message || 'هەڵە لە بارکردنی فایل' });
      }
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'هیچ فایلێک دیاری نەکراوە' });
      }
      const mime = String(req.file.mimetype || '').toLowerCase();
      const ext = path.extname(req.file.originalname || req.file.filename || '').toLowerCase();
      const isAudio = mime.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.opus', '.flac', '.oga'].includes(ext);
      const isVideo = mime.startsWith('video/') || (!isAudio && ['.mp4', '.mov', '.mkv', '.m4v', '.ogv'].includes(ext)) || (mime === 'video/webm' || (ext === '.webm' && mime.startsWith('video/')));
      const isImage = mime.startsWith('image/') || ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp'].includes(ext);
      if (!isAudio && !isVideo && !isImage) {
        try { fs.unlinkSync(req.file.path); } catch (e) {}
        return res.status(400).json({ success: false, error: 'تەنها دەنگ، وێنە، یان ڤیدیۆ ڕێگەپێدراوە' });
      }
      if (isImage && typeof optimizeSingleFile === 'function') {
        await optimizeSingleFile(req.file);
      }
      const fileUrl = `/uploads/${req.file.filename}`;
      const mediaType = isVideo ? 'video' : (isAudio ? 'audio' : 'image');
      res.json({ success: true, url: fileUrl, file_url: fileUrl, media_type: mediaType, filename: req.file.filename });
    });
  });

  // Create post
  app.post(basePath, (req, res) => {
    try {
      const authedUser = requireManager(req, res);
      if (!authedUser) return;

      const { title, content, author, image_url, video_url, audio_url, audio_duration, text_align } = req.body || {};
      const cleanTitle = String(title || '').trim();
      const cleanContent = String(content || '').trim();
      const cleanImage = String(image_url || '').trim();
      const cleanVideo = String(video_url || '').trim();
      const cleanAudio = String(audio_url || '').trim();

      if (!cleanTitle || (!cleanContent && !cleanImage && !cleanVideo && !cleanAudio)) {
        return res.status(400).json({
          success: false,
          error: 'تکایە ناونیشان و دەق یان میدیایەک (دەنگ/وێنە/ڤیدیۆ) بنووسە یان هەڵبژێرە'
        });
      }

      const defaultAuthor = authedUser.full_name || authedUser.username || 'م. ئازاد';
      const resolvedAuthor = (author && String(author).trim()) ? String(author).trim() : defaultAuthor;

      const post = model.create(cleanTitle, cleanContent, resolvedAuthor, {
        image_url: cleanImage,
        video_url: cleanVideo,
        audio_url: cleanAudio,
        audio_duration: Number(audio_duration || 0),
        text_align
      });

      if (typeof scheduleSearchReindex === 'function') scheduleSearchReindex();
      if (io) io.emit(`${socketPrefix}_created`, post);
      res.json({ success: true, [itemKey]: post });
    } catch (err) {
      console.error(`Error creating ${itemKey}:`, err);
      res.status(500).json({ success: false, error: createError });
    }
  });

  // Update post
  app.put(`${basePath}/:id`, (req, res) => {
    try {
      const authedUser = requireManager(req, res);
      if (!authedUser) return;

      const existing = model.getById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, error: 'پۆستەکە نەدۆزرایەوە' });
      }

      const { title, content, author, image_url, video_url, audio_url, audio_duration, text_align } = req.body || {};
      const cleanTitle = title !== undefined ? String(title).trim() : existing.title;
      const cleanContent = content !== undefined ? String(content).trim() : (existing.content || '');
      const cleanImage = image_url !== undefined ? String(image_url || '').trim() : (existing.image_url || '');
      const cleanVideo = video_url !== undefined ? String(video_url || '').trim() : (existing.video_url || '');
      const cleanAudio = audio_url !== undefined ? String(audio_url || '').trim() : (existing.audio_url || '');

      if (!cleanTitle || (!cleanContent && !cleanImage && !cleanVideo && !cleanAudio)) {
        return res.status(400).json({
          success: false,
          error: 'تکایە ناونیشان و دەق یان میدیایەک (دەنگ/وێنە/ڤیدیۆ) بهێڵەرەوە'
        });
      }

      const updated = model.update(req.params.id, {
        title: cleanTitle,
        content: cleanContent,
        author,
        image_url: cleanImage,
        video_url: cleanVideo,
        audio_url: cleanAudio,
        audio_duration,
        text_align
      });

      if (!updated) {
        return res.status(404).json({ success: false, error: 'پۆستەکە نەدۆزرایەوە' });
      }
      if (typeof scheduleSearchReindex === 'function') scheduleSearchReindex();
      if (io) io.emit(`${socketPrefix}_updated`, updated);
      res.json({ success: true, [itemKey]: updated });
    } catch (err) {
      console.error(`Error updating ${itemKey}:`, err);
      res.status(500).json({ success: false, error: 'هەڵە لە دەستکاریکردنی پۆست' });
    }
  });

  // Delete post
  app.delete(`${basePath}/:id`, (req, res) => {
    try {
      const authedUser = requireManager(req, res);
      if (!authedUser) return;

      model.delete(req.params.id);
      if (typeof scheduleSearchReindex === 'function') scheduleSearchReindex();
      if (io) io.emit(`${socketPrefix}_deleted`, { id: Number(req.params.id) });
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ success: false, error: 'هەڵە لە سڕینەوەی پۆست' });
    }
  });

  // Public like/unlike reaction
  app.post(`${basePath}/:id/react`, (req, res) => {
    try {
      const clientId = req.headers['x-client-id'] || req.ip || 'anon_' + Date.now();
      const result = model.like(req.params.id, clientId);
      if (io) io.emit(`${socketPrefix}_liked`, { id: Number(req.params.id), likes: result.likes });
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, error: reactError });
    }
  });
}

module.exports = { registerCuratedPostRoutes };
