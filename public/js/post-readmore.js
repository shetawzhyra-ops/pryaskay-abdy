/**
 * Unified 4-Line Collapse & "بینینی زیاتر" (Read More) Module
 * Automatically applies to:
 *   - /articles (#articlesFeed -> .article-body-text)
 *   - /poems    (#poemsFeed    -> .poem-verse-text)
 *   - /faq      (#faqFeed      -> .faq-body-text)
 */
(function () {
  'use strict';

  if (window.__pryaskaReadMoreInit) return;
  window.__pryaskaReadMoreInit = true;

  const TARGETS = [
    { feedId: 'articlesFeed', textSelector: '.article-body-text', prefix: 'article' },
    { feedId: 'poemsFeed', textSelector: '.poem-verse-text', prefix: 'poem' },
    { feedId: 'faqFeed', textSelector: '.faq-body-text', prefix: 'faq' }
  ];

  const MAX_LINES = 4;
  const expandedKeys = new Set();

  function injectStyles() {
    if (document.getElementById('pryaskaReadMoreStyles')) return;
    const style = document.createElement('style');
    style.id = 'pryaskaReadMoreStyles';
    style.textContent = `
      .prm-wrap {
        position: relative;
      }
      .prm-text-collapsed {
        overflow: hidden !important;
        position: relative;
      }
      .prm-fade {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 2.6rem;
        pointer-events: none;
        background: linear-gradient(to bottom, rgba(251, 247, 240, 0) 0%, rgba(251, 247, 240, 0.92) 68%, rgba(251, 247, 240, 1) 100%);
        border-bottom-left-radius: 0.75rem;
        border-bottom-right-radius: 0.75rem;
        transition: opacity 0.2s ease;
      }
      html.dark .prm-fade,
      body.dark-theme .prm-fade {
        background: linear-gradient(to bottom, rgba(16, 30, 22, 0) 0%, rgba(16, 30, 22, 0.94) 72%, rgba(16, 30, 22, 1) 100%);
      }
      .prm-btn-row {
        display: flex;
        align-items: center;
        justify-content: center;
        margin-top: 0.75rem;
        position: relative;
        z-index: 2;
      }
      .prm-toggle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        padding: 0.42rem 1.05rem;
        border-radius: 9999px;
        background: linear-gradient(135deg, #fbbf24 0%, #d97706 100%);
        border: 1px solid rgba(180, 83, 9, 0.45);
        color: #2b1406;
        font-size: 0.78rem;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 6px 16px -6px rgba(180, 83, 9, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.65);
        transition: transform 0.16s ease, box-shadow 0.2s ease, filter 0.2s ease;
      }
      .prm-toggle-btn:hover {
        filter: brightness(1.05);
        transform: translateY(-1px);
        box-shadow: 0 10px 20px -6px rgba(180, 83, 9, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.75);
      }
      .prm-toggle-btn:active {
        transform: scale(0.95);
      }
      .prm-toggle-btn.is-expanded {
        background: linear-gradient(145deg, #f4e9d8 0%, #e4d4bd 100%);
        border-color: rgba(156, 120, 78, 0.42);
        color: #54371f;
        box-shadow: 0 3px 10px -4px rgba(42, 24, 10, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.8);
      }
      .prm-toggle-btn i {
        font-size: 0.7rem;
        transition: transform 0.2s ease;
      }
      .prm-toggle-btn:hover i {
        transform: translateY(1.5px);
      }
      .prm-toggle-btn.is-expanded:hover i {
        transform: translateY(-1.5px);
      }
    `;
    document.head.appendChild(style);
  }

  function getPostKey(card, prefix, idx) {
    const viewEntity = card.getAttribute('data-view-entity');
    if (viewEntity) return viewEntity;
    const faqId = card.getAttribute('data-faq-id');
    if (faqId) return `${prefix}:${faqId}`;
    return `${prefix}:idx_${idx}`;
  }

  function computeFourLineHeight(textEl) {
    const cs = window.getComputedStyle(textEl);
    let lh = parseFloat(cs.lineHeight);
    if (!Number.isFinite(lh) || lh <= 0) {
      const fs = parseFloat(cs.fontSize) || 16;
      lh = fs * 1.9;
    }
    return lh * MAX_LINES;
  }

  function processCard(card, cfg, idx) {
    const textEl = card.querySelector(cfg.textSelector);
    if (!textEl) return;

    const existingWrap = textEl.closest('.prm-wrap');
    const hostBox = existingWrap ? existingWrap.parentElement : textEl.parentElement;
    if (!hostBox) return;

    // Guard against stale duplicate button rows inside wrapper
    if (existingWrap) {
      existingWrap.querySelectorAll('.prm-btn-row').forEach((n) => n.remove());
    }

    const key = getPostKey(card, cfg.prefix, idx);

    // Measure true full height cleanly before clamping
    const prevMaxHeight = textEl.style.maxHeight;
    const hadCollapsedClass = textEl.classList.contains('prm-text-collapsed');
    textEl.style.maxHeight = '';
    textEl.classList.remove('prm-text-collapsed');

    const fourLinePx = computeFourLineHeight(textEl);
    const fullHeight = textEl.scrollHeight;
    const needsClamp = fullHeight > fourLinePx + 14;

    if (!needsClamp) {
      textEl.classList.remove('prm-text-collapsed');
      textEl.style.maxHeight = '';
      hostBox.querySelectorAll('.prm-fade, .prm-btn-row').forEach((n) => n.remove());
      return;
    }

    // Wrap text + fade cleanly inside hostBox
    let textWrap = textEl.closest('.prm-wrap');
    if (!textWrap) {
      textWrap = document.createElement('div');
      textWrap.className = 'prm-wrap';
      textEl.parentNode.insertBefore(textWrap, textEl);
      textWrap.appendChild(textEl);
    }

    let fadeEl = textWrap.querySelector('.prm-fade');
    if (!fadeEl) {
      fadeEl = document.createElement('div');
      fadeEl.className = 'prm-fade';
      fadeEl.setAttribute('aria-hidden', 'true');
      textWrap.appendChild(fadeEl);
    }

    let btnRow = hostBox.querySelector('.prm-btn-row');
    let btn = btnRow ? btnRow.querySelector('.prm-toggle-btn') : null;
    if (!btnRow) {
      btnRow = document.createElement('div');
      btnRow.className = 'prm-btn-row';
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'prm-toggle-btn';
      btnRow.appendChild(btn);
      hostBox.appendChild(btnRow);
    }

    function applyState() {
      const isOpen = expandedKeys.has(key);
      if (isOpen) {
        textEl.classList.remove('prm-text-collapsed');
        textEl.style.maxHeight = '';
        fadeEl.style.display = 'none';
        btn.classList.add('is-expanded');
        btn.innerHTML = '<i class="fa-solid fa-angles-up"></i><span>کەمتر نیشان بدە</span>';
        btn.setAttribute('aria-expanded', 'true');
      } else {
        const limitPx = Math.round(computeFourLineHeight(textEl));
        textEl.classList.add('prm-text-collapsed');
        textEl.style.maxHeight = `${limitPx}px`;
        fadeEl.style.display = 'block';
        btn.classList.remove('is-expanded');
        btn.innerHTML = '<i class="fa-solid fa-angles-down"></i><span>بینینی زیاتر</span>';
        btn.setAttribute('aria-expanded', 'false');
      }
    }

    if (!btn.dataset.prmBound) {
      btn.dataset.prmBound = '1';
      btn.addEventListener('click', () => {
        if (expandedKeys.has(key)) {
          expandedKeys.delete(key);
        } else {
          expandedKeys.add(key);
        }
        applyState();
      });
    }

    // Restore visual state cleanly
    if (hadCollapsedClass && !expandedKeys.has(key) && prevMaxHeight) {
      textEl.style.maxHeight = prevMaxHeight;
    }
    applyState();
  }

  function scanAll() {
    injectStyles();
    for (const cfg of TARGETS) {
      const feedEl = document.getElementById(cfg.feedId);
      if (!feedEl) continue;
      feedEl.querySelectorAll('article').forEach((card, idx) => processCard(card, cfg, idx));
    }
  }

  function setupObservers() {
    injectStyles();
    let hasTarget = false;
    for (const cfg of TARGETS) {
      const feedEl = document.getElementById(cfg.feedId);
      if (!feedEl) continue;
      hasTarget = true;
      const mut = new MutationObserver(() => {
        // Re-scan after DOM finishes updating
        requestAnimationFrame(() => scanAll());
      });
      mut.observe(feedEl, { childList: true });
    }
    if (!hasTarget) return;

    scanAll();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        requestAnimationFrame(() => scanAll());
      }).catch(() => {});
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(scanAll, 180);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupObservers);
  } else {
    setupObservers();
  }
})();
