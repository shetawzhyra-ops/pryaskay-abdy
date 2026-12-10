/**
 * Outer-Site Accessible Font Scale Controller (بۆ بەشی دەرەوەی سایت)
 * Safely scales typography across public pages (/, /dreams, /poems, /articles, /faq, /hezara, /exams)
 * without affecting #mainApp chat room typography or causing mobile navbar overflow.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'pryaska_public_font_scale';
  const STEPS = [0.84, 0.92, 1, 1.08, 1.16, 1.24, 1.32];

  function nearestStep(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 1;
    let best = 1;
    let minDiff = Infinity;
    for (const s of STEPS) {
      const diff = Math.abs(s - num);
      if (diff < minDiff) {
        minDiff = diff;
        best = s;
      }
    }
    return best;
  }

  function getSavedScale() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? nearestStep(raw) : 1;
    } catch (e) {
      return 1;
    }
  }

  function injectStyles() {
    if (typeof document === 'undefined' || document.getElementById('pryaskaPublicFontScaleStyles')) return;
    const style = document.createElement('style');
    style.id = 'pryaskaPublicFontScaleStyles';
    style.textContent = `
      /* Scale only outer/public pages (never logged-in #mainApp) */
      html:not(.in-app-mode)[data-public-font-scaled="1"] {
        font-size: calc(16px * var(--pryaska-public-scale, 1)) !important;
      }

      /* Guard fixed headers on narrow mobile screens so scaled rem text never overflows header */
      @media (max-width: 639px) {
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader {
          padding: calc(9px + env(safe-area-inset-top, 0px)) 12px 9px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader > div {
          height: 40px !important;
          gap: 6px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader .logo-brand-container {
          gap: 8px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader .landing-emblem-box {
          width: 36px !important;
          height: 36px !important;
          border-radius: 12px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader .landing-brand-word {
          font-size: 16px !important;
          line-height: 1.2 !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader #btnLoginPublic {
          height: 34px !important;
          padding: 0 12px !important;
          font-size: 12px !important;
          gap: 5px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader #btnLandingThemeToggle,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader #btnDialectDropdown {
          height: 34px !important;
          min-width: 34px !important;
          width: 34px !important;
          padding: 0 !important;
          font-size: 13px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader i {
          font-size: 13px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingPage main {
          padding-top: calc(68px + env(safe-area-inset-top, 0px)) !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader {
          padding-top: env(safe-area-inset-top, 0px) !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader > div,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader > div,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader > div,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader > div {
          height: 56px !important;
          padding-left: 10px !important;
          padding-right: 10px !important;
          gap: 6px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader + div[aria-hidden="true"],
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader + div[aria-hidden="true"],
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader + div[aria-hidden="true"] {
          height: calc(56px + env(safe-area-inset-top, 0px)) !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader + main {
          padding-top: calc(74px + env(safe-area-inset-top, 0px)) !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader .brand-title,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader .brand-title,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader .brand-title,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader .brand-title {
          font-size: 14px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader #btnBackToHome,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader #btnBackToHome,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader #btnBackToHome,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader #btnBackToHome {
          font-size: 12px !important;
          height: 32px !important;
        }
      }

      /* Self-contained px styling for the +/- Font Control Pill in Announcements Header */
      #publicFontControlBar {
        font-size: 12px !important;
        line-height: 1 !important;
      }
      #publicFontControlBar .pfc-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 7px;
        border-radius: 12px;
        background: linear-gradient(166deg, rgba(244, 233, 216, 0.96) 0%, rgba(231, 216, 194, 0.95) 100%);
        border: 1px solid rgba(156, 120, 78, 0.36);
        box-shadow: 0 4px 12px -4px rgba(34, 22, 10, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.78);
        max-width: 100%;
      }
      @media (max-width: 639px) {
        #publicFontControlBar .pfc-label-text {
          display: none;
        }
      }
      html.dark #publicFontControlBar .pfc-pill,
      body.dark-theme #publicFontControlBar .pfc-pill {
        background: linear-gradient(166deg, rgba(22, 38, 29, 0.95) 0%, rgba(15, 26, 20, 0.96) 100%);
        border-color: rgba(245, 158, 11, 0.34);
        box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.55);
      }
      #publicFontControlBar .pfc-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 0 4px;
        color: #54371f;
        font-size: 12px;
        font-weight: 800;
        white-space: nowrap;
      }
      html.dark #publicFontControlBar .pfc-label,
      body.dark-theme #publicFontControlBar .pfc-label {
        color: #e2e8f0;
      }
      #publicFontControlBar .pfc-icon {
        color: #b45309;
        font-size: 12px;
      }
      html.dark #publicFontControlBar .pfc-icon,
      body.dark-theme #publicFontControlBar .pfc-icon {
        color: #fbbf24;
      }
      #publicFontControlBar .pfc-divider {
        width: 1px;
        height: 18px;
        background: rgba(156, 120, 78, 0.28);
        flex-shrink: 0;
      }
      html.dark #publicFontControlBar .pfc-divider,
      body.dark-theme #publicFontControlBar .pfc-divider {
        background: rgba(245, 158, 11, 0.25);
      }
      #publicFontControlBar .pfc-btn {
        width: 30px;
        height: 30px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 900;
        border: 1px solid rgba(156, 120, 78, 0.34);
        background: rgba(252, 248, 241, 0.95);
        color: #361c0c;
        cursor: pointer;
        transition: transform 0.14s ease, background 0.18s ease, border-color 0.18s ease, color 0.18s ease, opacity 0.18s ease;
        box-shadow: 0 2px 5px -2px rgba(42, 24, 10, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.85);
        flex-shrink: 0;
      }
      #publicFontControlBar .pfc-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        border-color: rgba(180, 83, 9, 0.65);
        color: #ffffff;
        transform: translateY(-1px);
      }
      #publicFontControlBar .pfc-btn:active:not(:disabled) {
        transform: scale(0.93);
      }
      #publicFontControlBar .pfc-btn:disabled {
        opacity: 0.42;
        cursor: not-allowed;
      }
      html.dark #publicFontControlBar .pfc-btn,
      body.dark-theme #publicFontControlBar .pfc-btn {
        background: rgba(30, 50, 39, 0.95);
        border-color: rgba(245, 158, 11, 0.32);
        color: #fef3c7;
        box-shadow: none;
      }
      #publicFontControlBar .pfc-percent {
        min-width: 44px;
        height: 30px;
        padding: 0 7px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 11.5px;
        font-weight: 800;
        color: #54371f;
        background: rgba(228, 212, 189, 0.62);
        border: 1px solid rgba(156, 120, 78, 0.24);
        cursor: pointer;
        transition: all 0.16s ease;
        flex-shrink: 0;
      }
      #publicFontControlBar .pfc-percent.is-custom {
        background: rgba(217, 119, 6, 0.16);
        border-color: rgba(180, 83, 9, 0.44);
        color: #92400e;
      }
      html.dark #publicFontControlBar .pfc-percent,
      body.dark-theme #publicFontControlBar .pfc-percent {
        background: rgba(18, 32, 24, 0.85);
        border-color: rgba(245, 158, 11, 0.25);
        color: #fde68a;
      }
    `;
    document.head.appendChild(style);
  }

  function updateControlUI(scale) {
    const pct = Math.round(scale * 100);
    const pctEl = document.getElementById('publicFontPercentText');
    const resetBtn = document.getElementById('btnPublicFontReset');
    const plusBtn = document.getElementById('btnPublicFontIncrease');
    const minusBtn = document.getElementById('btnPublicFontDecrease');

    if (pctEl) pctEl.textContent = `${pct}%`;
    if (resetBtn) resetBtn.classList.toggle('is-custom', scale !== 1);
    if (plusBtn) plusBtn.disabled = scale >= STEPS[STEPS.length - 1];
    if (minusBtn) minusBtn.disabled = scale <= STEPS[0];
  }

  function applyPublicFontScale(scale) {
    const safe = nearestStep(scale);
    if (typeof document !== 'undefined' && document.documentElement) {
      injectStyles();
      if (safe === 1) {
        document.documentElement.style.removeProperty('--pryaska-public-scale');
        document.documentElement.removeAttribute('data-public-font-scaled');
      } else {
        document.documentElement.style.setProperty('--pryaska-public-scale', String(safe));
        document.documentElement.setAttribute('data-public-font-scaled', '1');
      }
      updateControlUI(safe);
    }
    return safe;
  }

  window.adjustPublicFontScale = function adjustPublicFontScale(direction) {
    const current = getSavedScale();
    const idx = STEPS.indexOf(current);
    const nextIdx = Math.max(0, Math.min(STEPS.length - 1, idx + (direction > 0 ? 1 : -1)));
    const next = STEPS[nextIdx];
    try { localStorage.setItem(STORAGE_KEY, String(next)); } catch (e) {}
    applyPublicFontScale(next);
  };

  window.resetPublicFontScale = function resetPublicFontScale() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    applyPublicFontScale(1);
  };

  window.applyPublicFontScale = applyPublicFontScale;

  // Apply immediately in <head> before first paint to prevent FOUC
  applyPublicFontScale(getSavedScale());

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      updateControlUI(getSavedScale());
    });
  }
})();
