const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function registerPublicPlatformRoutes(app, { db, dbPath, jwtSecret, searchEngine, publicDir }) {
  // 1. Health Check Endpoint (DB connectivity, WAL mode, disk size, uptime)
  app.get('/api/health', (req, res) => {
    try {
      const check = db.prepare('SELECT 1 AS ok').get();
      let journalMode = 'unknown';
      try {
        const jm = db.prepare('PRAGMA journal_mode').get();
        journalMode = jm ? Object.values(jm)[0] : 'unknown';
      } catch (e) {}

      let dbSizeKB = 0;
      try {
        if (dbPath && fs.existsSync(dbPath)) {
          dbSizeKB = Number((fs.statSync(dbPath).size / 1024).toFixed(1));
        }
      } catch (e) {}

      res.json({
        ok: Boolean(check && check.ok === 1),
        service: 'pryaskay-abdy',
        status: 'healthy',
        uptimeSec: Math.round(process.uptime()),
        db: {
          connected: true,
          journalMode,
          sizeKB: dbSizeKB
        },
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      res.status(503).json({
        ok: false,
        status: 'unhealthy',
        error: err.message
      });
    }
  });

  // 2. Global Full-Text Search Endpoint (SQLite FTS5 + Kurdish normalization)
  app.get('/api/search', (req, res) => {
    try {
      const q = String(req.query.q || '').trim();
      const type = String(req.query.type || 'all').trim();
      const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);

      // Detect authenticated members cleanly without requiring login for public content
      let includePrivate = false;
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          const decoded = jwt.verify(authHeader.split(' ')[1], jwtSecret);
          if (decoded && decoded.id) includePrivate = true;
        } catch (e) {}
      }

      if (!q) {
        return res.json({ success: true, query: '', results: [], includePrivate });
      }

      const data = searchEngine.searchAll({ query: q, includePrivate, type, limit });
      res.json({
        success: true,
        query: data.query,
        ftsEnabled: data.ftsEnabled,
        includePrivate,
        count: data.results.length,
        results: data.results
      });
    } catch (err) {
      console.error('Global search error:', err);
      res.status(500).json({ success: false, error: 'هەڵە لە گەڕانی گشتیدا' });
    }
  });

  function getRequestBaseUrl(req) {
    const rawProto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const proto = String(rawProto).split(',')[0].trim() || 'https';
    const host = String(req.get('host') || 'pryaska.net').trim();
    return `${proto}://${host}`;
  }

  const CANONICAL_ORIGIN = 'https://pryaska.net';

  // 3. SEO: robots.txt
  app.get('/robots.txt', (req, res) => {
    const baseUrl = getRequestBaseUrl(req);
    const sitemapHost = baseUrl.includes('pryaska.net') ? CANONICAL_ORIGIN : baseUrl;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nAllow: /dreams\nAllow: /articles\nAllow: /poems\nAllow: /faq\nAllow: /feedback\nAllow: /hezara\nAllow: /exams\nAllow: /privacy\nAllow: /terms\nDisallow: /api/\n\nSitemap: ${sitemapHost}/sitemap.xml\n`
    );
  });

  // 4. SEO: Dynamic XML Sitemap
  app.get('/sitemap.xml', (req, res) => {
    try {
      const reqBase = getRequestBaseUrl(req);
      const baseUrl = reqBase.includes('pryaska.net') ? CANONICAL_ORIGIN : reqBase;
      const urls = [
        { loc: `${baseUrl}/`, priority: '1.0', changefreq: 'daily' },
        { loc: `${baseUrl}/dreams`, priority: '0.95', changefreq: 'daily' },
        { loc: `${baseUrl}/poems`, priority: '0.9', changefreq: 'weekly' },
        { loc: `${baseUrl}/articles`, priority: '0.9', changefreq: 'weekly' },
        { loc: `${baseUrl}/faq`, priority: '0.9', changefreq: 'weekly' },
        { loc: `${baseUrl}/feedback`, priority: '0.9', changefreq: 'weekly' },
        { loc: `${baseUrl}/hezara`, priority: '0.9', changefreq: 'weekly' },
        { loc: `${baseUrl}/exams`, priority: '0.7', changefreq: 'monthly' },
        { loc: `${baseUrl}/privacy`, priority: '0.5', changefreq: 'monthly' },
        { loc: `${baseUrl}/terms`, priority: '0.5', changefreq: 'monthly' }
      ];

      try {
        const dreams = db.prepare('SELECT id, created_at FROM dream_posts ORDER BY created_at DESC LIMIT 100').all();
        for (const d of dreams) {
          urls.push({
            loc: `${baseUrl}/dreams?id=${d.id}`,
            lastmod: d.created_at ? new Date(d.created_at).toISOString().slice(0, 10) : undefined,
            priority: '0.8',
            changefreq: 'monthly'
          });
        }
      } catch (e) {}

      try {
        const articles = db.prepare("SELECT id, created_at FROM articles WHERE status = 'approved' ORDER BY created_at DESC LIMIT 100").all();
        for (const a of articles) {
          urls.push({
            loc: `${baseUrl}/articles?id=${a.id}`,
            lastmod: a.created_at ? new Date(a.created_at).toISOString().slice(0, 10) : undefined,
            priority: '0.8',
            changefreq: 'monthly'
          });
        }
      } catch (e) {}

      try {
        const poems = db.prepare('SELECT id, created_at FROM poems ORDER BY created_at DESC LIMIT 100').all();
        for (const p of poems) {
          urls.push({
            loc: `${baseUrl}/poems?id=${p.id}`,
            lastmod: p.created_at ? new Date(p.created_at).toISOString().slice(0, 10) : undefined,
            priority: '0.8',
            changefreq: 'monthly'
          });
        }
      } catch (e) {}

      try {
        const faqs = db.prepare('SELECT id, created_at FROM faq_posts ORDER BY created_at DESC LIMIT 100').all();
        for (const f of faqs) {
          urls.push({
            loc: `${baseUrl}/faq?id=${f.id}`,
            lastmod: f.created_at ? new Date(f.created_at).toISOString().slice(0, 10) : undefined,
            priority: '0.8',
            changefreq: 'monthly'
          });
        }
      } catch (e) {}

      try {
        const feedbacks = db.prepare('SELECT id, created_at FROM feedback_posts ORDER BY created_at DESC LIMIT 100').all();
        for (const fb of feedbacks) {
          urls.push({
            loc: `${baseUrl}/feedback?id=${fb.id}`,
            lastmod: fb.created_at ? new Date(fb.created_at).toISOString().slice(0, 10) : undefined,
            priority: '0.8',
            changefreq: 'monthly'
          });
        }
      } catch (e) {}

      const xmlItems = urls.map((u) => {
        const lastmodTag = u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : '';
        return `  <url><loc>${escapeHtmlAttr(u.loc)}</loc>${lastmodTag}<changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`;
      }).join('\n');

      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlItems}\n</urlset>`);
    } catch (err) {
      res.status(500).type('text/plain').send('Error generating sitemap');
    }
  });

  // 5. Dynamic SEO, Canonical, Open Graph & Schema.org JSON-LD Server for Public Pages
  function buildSeoMeta(req, pageKey) {
    const reqBase = getRequestBaseUrl(req);
    const baseUrl = CANONICAL_ORIGIN;
    const id = Number(req.query.id) || 0;
    const defaultImage = `${baseUrl}/images/logo.jpg`;

    const defaults = {
      home: {
        title: 'پریاسکەی عەبدی | ئازاد عەبدی (ئازادی معەبیر) — تەعبیری خەون و زانست',
        description: 'پێگەی فەرمی پریاسکە (پریاسکەی عەبدی) تایبەت بە مامۆستا ئازاد عەبدی (ئازادی معەبیر / ئازادی موعەبیر) بۆ زانستی تەعبیری خەون، لێکدانەوەی خەون، وانە، شیعر و وتارەکان.',
        keywords: 'پریاسکە, پریاسکەی عەبدی, ئازاد عەبدی, مامۆستا ئازاد عەبدی, ئازادی معەبیر, ئازادی موعەبیر, تەعبیری خەون, لێکدانەوەی خەون, تەئویلی خەون, هەزارەی عەبدی, pryaska',
        image: defaultImage,
        url: `${baseUrl}/`
      },
      dreams: {
        title: 'خەونە لێکدراوەکان | تەعبیری خەون — ئازاد عەبدی (ئازادی معەبیر) | پریاسکە',
        description: 'ئەرشیفی خەونە لێکدراوەکان و تەعبیری خەون بە ڕاڤەی زانستی و شەرعی لەلایەن ئازاد عەبدی (ئازادی معەبیر) لە پێگەی پریاسکەی عەبدی.',
        keywords: 'تەعبیری خەون, لێکدانەوەی خەون, خەونە لێکدراوەکان, ئازادی معەبیر, ئازادی موعەبیر, ئازاد عەبدی, پریاسکە, پریاسکەی عەبدی',
        image: defaultImage,
        url: `${baseUrl}/dreams`
      },
      articles: {
        title: 'پریاسکەی وتار — بابەتە زانستی و ئەدەبییەکان | پریاسکەی عەبدی',
        description: 'وتار و نووسینە زانستی، ئەدەبی و فیکرییەکان دەربارەی زانستی تەعبیری خەون و پەروەردە لە پریاسکەی عەبدی (ئازاد عەبدی).',
        keywords: 'پریاسکەی وتار, پریاسکە, پریاسکەی عەبدی, ئازاد عەبدی, تەعبیری خەون, وتار',
        image: defaultImage,
        url: `${baseUrl}/articles`
      },
      poems: {
        title: 'پریاسکەی عەبدی — دیوانی شیعرەکانی ئازاد عەبدی | پریاسکە',
        description: 'دیوان و کۆمەڵە شیعرە ڕوحانی و ئەدەبییەکانی ئازاد عەبدی (ئازادی معەبیر / م. ئازاد) لە پلاتفۆرمی پریاسکەی عەبدی.',
        keywords: 'پریاسکەی عەبدی, شیعری ئازاد عەبدی, ئازاد عەبدی, ئازادی معەبیر, پریاسکەی ئەدەبی, پریاسکە',
        image: defaultImage,
        url: `${baseUrl}/poems`
      },
      faq: {
        title: 'وەڵامی پرسیارە باوەکان | پریاسکە — ئازاد عەبدی',
        description: 'وەڵامی پرسیارە باوەکان دەربارەی تەعبیری خەون، زانست، شەرع و ڕێنماییەکانی ئازاد عەبدی (ئازادی معەبیر) لە پلاتفۆرمی پریاسکە.',
        keywords: 'وەڵامی پرسیارە باوەکان, پرسیارە باوەکان, پریاسکە, پریاسکەی عەبدی, ئازاد عەبدی, ئازادی معەبیر, تەعبیری خەون',
        image: defaultImage,
        url: `${baseUrl}/faq`
      },
      feedback: {
        title: 'ڕاو سەرنجی بەشداربوانی خولەکانی زانستی تەعبیر | پریاسکە — ئازاد عەبدی',
        description: 'ڕاو سەرنج و ئەزموونی بەشداربوانی خولەکانی زانستی تەعبیری خەون لەگەڵ مامۆستا ئازاد عەبدی (ئازادی معەبیر) لە پریاسکەی عەبدی.',
        keywords: 'ڕاو سەرنجی بەشداربوان, خولەکانی زانستی تەعبیر, تەعبیری خەون, ئازاد عەبدی, پریاسکە, پریاسکەی عەبدی',
        image: defaultImage,
        url: `${baseUrl}/feedback`
      }
    };

    const meta = { ...(defaults[pageKey] || defaults.home) };

    if (id > 0) {
      try {
        if (pageKey === 'dreams') {
          const d = db.prepare('SELECT id, title, dream_text, interpretation, image_url FROM dream_posts WHERE id = ?').get(id);
          if (d) {
            meta.title = `${d.title} | تەعبیری خەون — پریاسکەی عەبدی`;
            meta.description = String(d.interpretation || d.dream_text || meta.description).replace(/\s+/g, ' ').slice(0, 170);
            if (d.image_url) meta.image = d.image_url.startsWith('http') ? d.image_url : `${reqBase}${d.image_url}`;
            meta.url = `${baseUrl}/dreams?id=${d.id}`;
          }
        } else if (pageKey === 'articles') {
          const a = db.prepare("SELECT id, title, content FROM articles WHERE id = ? AND status = 'approved'").get(id);
          if (a) {
            meta.title = `${a.title} | پریاسکەی وتار — پریاسکەی عەبدی`;
            meta.description = String(a.content || meta.description).replace(/\s+/g, ' ').slice(0, 170);
            meta.url = `${baseUrl}/articles?id=${a.id}`;
          }
        } else if (pageKey === 'poems') {
          const p = db.prepare('SELECT id, title, content FROM poems WHERE id = ?').get(id);
          if (p) {
            meta.title = `${p.title} | پریاسکەی عەبدی — ئازاد عەبدی`;
            meta.description = String(p.content || meta.description).replace(/\s+/g, ' ').slice(0, 170);
            meta.url = `${baseUrl}/poems?id=${p.id}`;
          }
        } else if (pageKey === 'faq') {
          const f = db.prepare('SELECT id, title, content, image_url FROM faq_posts WHERE id = ?').get(id);
          if (f) {
            meta.title = `${f.title} | وەڵامی پرسیارە باوەکان — پریاسکەی عەبدی`;
            meta.description = String(f.content || meta.description).replace(/\s+/g, ' ').slice(0, 170);
            if (f.image_url) meta.image = f.image_url.startsWith('http') ? f.image_url : `${reqBase}${f.image_url}`;
            meta.url = `${baseUrl}/faq?id=${f.id}`;
          }
        } else if (pageKey === 'feedback') {
          const fb = db.prepare('SELECT id, title, content, image_url FROM feedback_posts WHERE id = ?').get(id);
          if (fb) {
            meta.title = `${fb.title} | ڕاو سەرنجی بەشداربوان — پریاسکەی عەبدی`;
            meta.description = String(fb.content || meta.description).replace(/\s+/g, ' ').slice(0, 170);
            if (fb.image_url) meta.image = fb.image_url.startsWith('http') ? fb.image_url : `${reqBase}${fb.image_url}`;
            meta.url = `${baseUrl}/feedback?id=${fb.id}`;
          }
        }
      } catch (e) {}
    }

    return meta;
  }

  function buildJsonLd(meta) {
    const graph = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          '@id': `${CANONICAL_ORIGIN}/#website`,
          url: `${CANONICAL_ORIGIN}/`,
          name: 'پریاسکەی عەبدی',
          alternateName: ['پریاسکە', 'Pryaska', 'پریاسکەی ئازادی معەبیر', 'پریاسکەی ئازادی موعەبیر'],
          inLanguage: 'ckb',
          description: 'پێگەی فەرمی پریاسکەی عەبدی تایبەت بە مامۆستا ئازاد عەبدی (ئازادی معەبیر) بۆ فێربوونی زانستی تەعبیری خەون، لێکدانەوەی خەون، شیعر و وتار.',
          potentialAction: {
            '@type': 'SearchAction',
            target: `${CANONICAL_ORIGIN}/?q={search_term_string}`,
            'query-input': 'required name=search_term_string'
          }
        },
        {
          '@type': 'Person',
          '@id': `${CANONICAL_ORIGIN}/#azad-abdy`,
          name: 'ئازاد عەبدی',
          alternateName: ['ئازادی معەبیر', 'ئازادی موعەبیر', 'مامۆستا ئازاد عەبدی', 'م. ئازاد'],
          jobTitle: 'معەبیر و مامۆستای زانستی تەعبیری خەون',
          knowsAbout: ['تەعبیری خەون', 'لێکدانەوەی خەون', 'تەئویلی خەون', 'ئەدەب و شیعری کوردی'],
          url: `${CANONICAL_ORIGIN}/`
        },
        {
          '@type': 'EducationalOrganization',
          '@id': `${CANONICAL_ORIGIN}/#organization`,
          name: 'پریاسکەی عەبدی',
          alternateName: ['پریاسکە', 'پلاتفۆرمی پریاسکە'],
          url: `${CANONICAL_ORIGIN}/`,
          logo: `${CANONICAL_ORIGIN}/images/logo.jpg`,
          founder: { '@id': `${CANONICAL_ORIGIN}/#azad-abdy` }
        },
        {
          '@type': 'WebPage',
          url: meta.url,
          name: meta.title,
          description: meta.description,
          inLanguage: 'ckb',
          isPartOf: { '@id': `${CANONICAL_ORIGIN}/#website` }
        }
      ]
    };
    return JSON.stringify(graph).replace(/<\//g, '<\\/');
  }

  const htmlSeoCache = new Map();

  function buildRenderedHtml(filePath, req, pageKey) {
    let html = fs.readFileSync(filePath, 'utf8');
    const meta = buildSeoMeta(req, pageKey);
    const seoBlock = [
      `  <link rel="canonical" href="${escapeHtmlAttr(meta.url)}">`,
      `  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">`,
      `  <meta name="author" content="ئازاد عەبدی — پریاسکەی عەبدی">`,
      `  <meta name="keywords" content="${escapeHtmlAttr(meta.keywords)}">`,
      `  <meta name="description" content="${escapeHtmlAttr(meta.description)}">`,
      `  <meta property="og:locale" content="ckb_IQ">`,
      `  <meta property="og:site_name" content="پریاسکەی عەبدی">`,
      `  <meta property="og:type" content="${req.query && req.query.id ? 'article' : 'website'}">`,
      `  <meta property="og:title" content="${escapeHtmlAttr(meta.title)}">`,
      `  <meta property="og:description" content="${escapeHtmlAttr(meta.description)}">`,
      `  <meta property="og:image" content="${escapeHtmlAttr(meta.image)}">`,
      `  <meta property="og:url" content="${escapeHtmlAttr(meta.url)}">`,
      `  <meta name="twitter:card" content="summary_large_image">`,
      `  <meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}">`,
      `  <meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}">`,
      `  <meta name="twitter:image" content="${escapeHtmlAttr(meta.image)}">`,
      `  <script type="application/ld+json">${buildJsonLd(meta)}</script>`
    ].join('\n');

    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtmlAttr(meta.title)}</title>`);
    if (!html.includes('property="og:title"')) {
      html = html.replace('</head>', `${seoBlock}\n</head>`);
    }
    const etag = `"seo-${crypto.createHash('sha1').update(html).digest('hex').slice(0, 16)}"`;
    return { html, etag };
  }

  function serveHtmlWithSeo(req, res, filename, pageKey) {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    const filePath = path.join(publicDir, filename);
    try {
      const hasItemQuery = Boolean(req.query && req.query.id);
      let entry = null;

      if (!hasItemQuery) {
        const stat = fs.statSync(filePath);
        const cached = htmlSeoCache.get(pageKey);
        if (cached && cached.mtimeMs === stat.mtimeMs) {
          entry = cached;
        } else {
          const built = buildRenderedHtml(filePath, req, pageKey);
          entry = { html: built.html, etag: built.etag, mtimeMs: stat.mtimeMs };
          htmlSeoCache.set(pageKey, entry);
        }
      } else {
        entry = buildRenderedHtml(filePath, req, pageKey);
      }

      res.setHeader('ETag', entry.etag);
      const ifNoneMatch = req.headers['if-none-match'];
      if (ifNoneMatch && ifNoneMatch === entry.etag) {
        return res.status(304).end();
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(entry.html);
    } catch (err) {
      return res.sendFile(filePath);
    }
  }

  app.get('/dreams', (req, res) => serveHtmlWithSeo(req, res, 'dreams.html', 'dreams'));
  app.get('/poems', (req, res) => serveHtmlWithSeo(req, res, 'poems.html', 'poems'));
  app.get('/articles', (req, res) => serveHtmlWithSeo(req, res, 'articles.html', 'articles'));
  app.get('/faq', (req, res) => serveHtmlWithSeo(req, res, 'faq.html', 'faq'));
  app.get('/feedback', (req, res) => serveHtmlWithSeo(req, res, 'feedback.html', 'feedback'));
  app.get('/', (req, res) => serveHtmlWithSeo(req, res, 'index.html', 'home'));
}

module.exports = { registerPublicPlatformRoutes };
