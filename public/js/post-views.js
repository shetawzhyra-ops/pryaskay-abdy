/**
 * Unified Real Post Views Tracker — ژمارەی بینەری حەقیقی
 * Tracks unique viewport-verified views across:
 *   - /articles (پریاسکەی وتار -> 'article')
 *   - /poems    (پریاسکەی عەبدی -> 'poem')
 *   - /faq      (وەڵامی پرسیارە باوەکان -> 'faq')
 *   - /dreams   (خەونە لێکدراوەکان -> 'dream')
 */
(function () {
  'use strict';

  if (window.__pryaskaPostViewsInit) return;
  window.__pryaskaPostViewsInit = true;

  const FEED_CONFIG = [
    { feedId: 'articlesFeed', type: 'article' },
    { feedId: 'poemsFeed', type: 'poem' },
    { feedId: 'faqFeed', type: 'faq' },
    { feedId: 'feedbackFeed', type: 'feedback' },
    { feedId: 'dreamPostsFeed', type: 'dream' }
  ];

  const DWELL_MS = 650;
  const SESSION_KEY = 'pryaska_seen_post_views_v1';

  const seenInSession = new Set();
  const knownCounts = new Map();
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]');
    if (Array.isArray(saved)) saved.forEach((k) => seenInSession.add(String(k)));
  } catch (e) {}

  function persistSeen() {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(Array.from(seenInSession).slice(-300)));
    } catch (e) {}
  }

  function getClientId() {
    let cid = '';
    try {
      cid = localStorage.getItem('pryaska_public_client_id')
        || localStorage.getItem('ferga_client_device_id')
        || localStorage.getItem('client_id')
        || '';
      if (!cid) {
        cid = 'visitor_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        localStorage.setItem('pryaska_public_client_id', cid);
      }
    } catch (e) {}
    return cid;
  }

  function getAuthToken() {
    try {
      return localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token') || '';
    } catch (e) {
      return '';
    }
  }

  function updateViewCountUI(key, count) {
    if (typeof count !== 'number' || Number.isNaN(count)) return;
    knownCounts.set(key, count);
    document.querySelectorAll(`[data-view-count="${key}"]`).forEach((el) => {
      el.textContent = String(count);
    });
  }

  const pendingBatch = new Map(); // key -> { type, id }
  let batchTimer = null;

  async function flushBatch() {
    batchTimer = null;
    if (pendingBatch.size === 0) return;

    const items = Array.from(pendingBatch.values()).slice(0, 20);
    items.forEach((it) => pendingBatch.delete(`${it.type}:${it.id}`));

    try {
      const headers = {
        'Content-Type': 'application/json',
        'x-client-id': getClientId()
      };
      const tok = getAuthToken();
      if (tok) headers['Authorization'] = `Bearer ${tok}`;

      const res = await fetch('/api/views/track', {
        method: 'POST',
        headers,
        body: JSON.stringify({ items, client_id: getClientId() })
      });
      const data = await res.json();
      if (data && data.success && data.views) {
        Object.entries(data.views).forEach(([key, count]) => {
          seenInSession.add(key);
          updateViewCountUI(key, count);
        });
        persistSeen();
      }
    } catch (e) {}

    if (pendingBatch.size > 0) {
      batchTimer = setTimeout(flushBatch, 300);
    }
  }

  function enqueueView(type, id) {
    const key = `${type}:${id}`;
    if (seenInSession.has(key) || pendingBatch.has(key)) return;
    seenInSession.add(key);
    pendingBatch.set(key, { type, id: Number(id) });
    if (!batchTimer) {
      batchTimer = setTimeout(flushBatch, 250);
    }
  }

  const dwellTimers = new Map();
  let intersectionObs = null;

  function ensureIntersectionObserver() {
    if (intersectionObs || typeof IntersectionObserver === 'undefined') return intersectionObs;
    intersectionObs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const el = entry.target;
        const spec = el.getAttribute('data-view-entity') || '';
        const parts = spec.split(':');
        if (parts.length !== 2) return;
        const type = parts[0];
        const id = Number(parts[1]);
        if (!type || !id) return;
        const key = `${type}:${id}`;

        const visibleHeight = entry.intersectionRect ? entry.intersectionRect.height : 0;
        if (entry.isIntersecting && (entry.intersectionRatio >= 0.35 || visibleHeight >= 200)) {
          if (seenInSession.has(key) || dwellTimers.has(key)) return;
          const t = setTimeout(() => {
            dwellTimers.delete(key);
            enqueueView(type, id);
          }, DWELL_MS);
          dwellTimers.set(key, t);
        } else {
          const existing = dwellTimers.get(key);
          if (existing) {
            clearTimeout(existing);
            dwellTimers.delete(key);
          }
        }
      });
    }, { threshold: [0.1, 0.25, 0.4] });
    return intersectionObs;
  }

  function observeFeed(feedEl) {
    if (!feedEl) return;
    const obs = ensureIntersectionObserver();
    feedEl.querySelectorAll('article[data-view-entity]').forEach((card) => {
      const rawSpec = card.getAttribute('data-view-entity') || '';
      if (knownCounts.has(rawSpec)) {
        updateViewCountUI(rawSpec, knownCounts.get(rawSpec));
      }
      if (card.dataset.pvObserved === '1') return;
      card.dataset.pvObserved = '1';
      if (obs) {
        obs.observe(card);
      } else {
        const spec = (card.getAttribute('data-view-entity') || '').split(':');
        if (spec.length === 2 && Number(spec[1])) {
          enqueueView(spec[0], Number(spec[1]));
        }
      }
    });
  }

  function init() {
    for (const cfg of FEED_CONFIG) {
      const feedEl = document.getElementById(cfg.feedId);
      if (!feedEl) continue;
      observeFeed(feedEl);
      const mut = new MutationObserver(() => observeFeed(feedEl));
      mut.observe(feedEl, { childList: true });
    }

    try {
      if (typeof io !== 'undefined') {
        const socket = window.__pryaskaPublicCommentsSocket || io();
        window.__pryaskaPublicCommentsSocket = socket;
        socket.on('post_views_updated', (payload) => {
          if (!payload || !payload.type || !payload.entityId) return;
          updateViewCountUI(`${payload.type}:${payload.entityId}`, payload.views);
        });
      }
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
