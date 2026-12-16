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
      /* Prevent two-finger pinch-zoom across mobile browsers & WebViews while keeping smooth scrolling */
      html, body {
        touch-action: pan-x pan-y;
        -ms-touch-action: pan-x pan-y;
      }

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
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader #btnLoginPublic,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader #btnLandingThemeToggle,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader #btnDialectDropdown {
          height: 36px !important;
          min-height: 36px !important;
          min-width: 36px !important;
          width: 36px !important;
          padding: 0 !important;
          font-size: 14px !important;
        }
        @media (orientation: landscape) and (min-width: 520px) {
          html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader #btnLoginPublic {
            width: auto !important;
            min-width: auto !important;
            padding: 0 14px !important;
            font-size: 12.5px !important;
            gap: 6px !important;
          }
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingHeader i {
          font-size: 14px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #landingPage main {
          padding-top: calc(68px + env(safe-area-inset-top, 0px)) !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #feedbackHeader,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader {
          padding-top: env(safe-area-inset-top, 0px) !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader > div,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader > div,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader > div,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #feedbackHeader > div,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader > div {
          height: 56px !important;
          padding-left: 10px !important;
          padding-right: 10px !important;
          gap: 6px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader + div[aria-hidden="true"],
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader + div[aria-hidden="true"],
        html:not(.in-app-mode)[data-public-font-scaled="1"] #feedbackHeader + div[aria-hidden="true"],
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader + div[aria-hidden="true"] {
          height: calc(56px + env(safe-area-inset-top, 0px)) !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader + main {
          padding-top: calc(74px + env(safe-area-inset-top, 0px)) !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader .brand-title,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader .brand-title,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader .brand-title,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #feedbackHeader .brand-title,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader .brand-title {
          font-size: 14px !important;
        }
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #feedbackHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader button,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #poemsHeader #btnBackToHome,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #articlesHeader #btnBackToHome,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #faqHeader #btnBackToHome,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #feedbackHeader #btnBackToHome,
        html:not(.in-app-mode)[data-public-font-scaled="1"] #dreamsHeader #btnBackToHome {
          font-size: 12px !important;
          height: 32px !important;
        }
      }

      /* Self-contained px styling for the +/- Font Control Pill */
      #publicFontControlBar {
        font-size: 12px !important;
        line-height: 1 !important;
      }
      #publicFontControlBar.pfc-section-bar {
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 100%;
        min-height: 44px;
      }
      #publicFontControlBar .pfc-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 8px;
        border-radius: 14px;
        background: linear-gradient(160deg, rgba(252, 246, 236, 0.78) 0%, rgba(240, 226, 204, 0.68) 100%);
        backdrop-filter: blur(16px) saturate(155%);
        -webkit-backdrop-filter: blur(16px) saturate(155%);
        border: 1px solid rgba(255, 250, 240, 0.66);
        box-shadow:
          0 8px 20px -8px rgba(24, 48, 34, 0.20),
          inset 0 1px 0 rgba(255, 255, 255, 0.88),
          inset 0 0 0 1px rgba(156, 120, 78, 0.18);
        max-width: 100%;
      }
      #publicFontControlBar.pfc-section-bar .pfc-pill {
        border-radius: 9999px;
        padding: 5px 7px 5px 11px;
        gap: 6px;
        box-shadow:
          0 10px 24px -10px rgba(42, 24, 10, 0.22),
          inset 0 1px 0 rgba(255, 255, 255, 0.92),
          inset 0 -1px 0 rgba(156, 120, 78, 0.14);
      }
      @media (max-width: 639px) {
        #publicFontControlBar:not(.pfc-section-bar) .pfc-label-text {
          display: none;
        }
      }
      html.dark #publicFontControlBar .pfc-pill,
      body.dark-theme #publicFontControlBar .pfc-pill,
      body.dark-mode #publicFontControlBar .pfc-pill {
        background: linear-gradient(160deg, rgba(22, 39, 29, 0.76) 0%, rgba(13, 24, 18, 0.68) 100%);
        backdrop-filter: blur(16px) saturate(155%);
        -webkit-backdrop-filter: blur(16px) saturate(155%);
        border-color: rgba(245, 158, 11, 0.36);
        box-shadow:
          0 10px 24px -8px rgba(0, 0, 0, 0.58),
          inset 0 1px 0 rgba(255, 255, 255, 0.08);
      }
      #publicFontControlBar .pfc-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 0 4px;
        color: #4a2d15;
        font-size: 12.5px;
        font-weight: 800;
        white-space: nowrap;
      }
      html.dark #publicFontControlBar .pfc-label,
      body.dark-theme #publicFontControlBar .pfc-label,
      body.dark-mode #publicFontControlBar .pfc-label {
        color: #f8eed8;
      }
      #publicFontControlBar .pfc-icon {
        color: #b45309;
        font-size: 13px;
      }
      html.dark #publicFontControlBar .pfc-icon,
      body.dark-theme #publicFontControlBar .pfc-icon,
      body.dark-mode #publicFontControlBar .pfc-icon {
        color: #fbbf24;
      }
      #publicFontControlBar .pfc-divider {
        width: 1px;
        height: 18px;
        background: rgba(156, 120, 78, 0.30);
        flex-shrink: 0;
      }
      html.dark #publicFontControlBar .pfc-divider,
      body.dark-theme #publicFontControlBar .pfc-divider,
      body.dark-mode #publicFontControlBar .pfc-divider {
        background: rgba(245, 158, 11, 0.28);
      }
      #publicFontControlBar .pfc-btn {
        width: 32px;
        height: 32px;
        border-radius: 9999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 900;
        border: 1px solid rgba(156, 120, 78, 0.36);
        background: linear-gradient(180deg, #fffdf9 0%, #f5ebd9 100%);
        color: #361c0c;
        cursor: pointer;
        transition: transform 0.14s ease, background 0.18s ease, border-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease, opacity 0.18s ease;
        box-shadow: 0 2px 6px -2px rgba(42, 24, 10, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.9);
        flex-shrink: 0;
      }
      #publicFontControlBar .pfc-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        border-color: rgba(180, 83, 9, 0.65);
        color: #ffffff;
        box-shadow: 0 6px 14px -4px rgba(217, 119, 6, 0.45);
        transform: translateY(-1px);
      }
      #publicFontControlBar .pfc-btn:active:not(:disabled) {
        transform: scale(0.92);
      }
      #publicFontControlBar .pfc-btn:disabled {
        opacity: 0.40;
        cursor: not-allowed;
      }
      html.dark #publicFontControlBar .pfc-btn,
      body.dark-theme #publicFontControlBar .pfc-btn,
      body.dark-mode #publicFontControlBar .pfc-btn {
        background: linear-gradient(180deg, rgba(34, 57, 44, 0.96) 0%, rgba(22, 39, 29, 0.98) 100%);
        border-color: rgba(245, 158, 11, 0.34);
        color: #fef3c7;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.06);
      }
      #publicFontControlBar .pfc-percent {
        min-width: 48px;
        height: 32px;
        padding: 0 9px;
        border-radius: 9999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        color: #54371f;
        background: rgba(228, 212, 189, 0.68);
        border: 1px solid rgba(156, 120, 78, 0.28);
        cursor: pointer;
        transition: all 0.16s ease;
        flex-shrink: 0;
      }
      #publicFontControlBar .pfc-percent.is-custom {
        background: linear-gradient(135deg, rgba(245, 158, 11, 0.22) 0%, rgba(217, 119, 6, 0.18) 100%);
        border-color: rgba(180, 83, 9, 0.50);
        color: #92400e;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.55);
      }
      html.dark #publicFontControlBar .pfc-percent,
      body.dark-theme #publicFontControlBar .pfc-percent,
      body.dark-mode #publicFontControlBar .pfc-percent {
        background: rgba(18, 32, 24, 0.9);
        border-color: rgba(245, 158, 11, 0.28);
        color: #fde68a;
      }
      html.dark #publicFontControlBar .pfc-percent.is-custom,
      body.dark-theme #publicFontControlBar .pfc-percent.is-custom,
      body.dark-mode #publicFontControlBar .pfc-percent.is-custom {
        background: rgba(245, 158, 11, 0.22);
        border-color: rgba(251, 191, 36, 0.55);
        color: #fef3c7;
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

  function hydrateSectionFontBars() {
    if (typeof document === 'undefined') return;
    const targets = document.querySelectorAll('#publicFontControlBar[data-pfc-auto="1"]');
    if (!targets.length) return;
    const markup = `
      <div class="pfc-pill" role="group" aria-label="کۆنترۆڵی قەبارەی نووسین">
        <span class="pfc-label select-none">
          <i class="fa-solid fa-text-height pfc-icon" aria-hidden="true"></i>
          <span class="pfc-label-text">قەبارەی نووسین</span>
        </span>
        <div class="pfc-divider" aria-hidden="true"></div>
        <button type="button" id="btnPublicFontIncrease" onclick="adjustPublicFontScale(1)" class="pfc-btn pfc-btn-plus" title="گەورەکردنی نووسین" aria-label="گەورەکردنی نووسین">
          <i class="fa-solid fa-plus" aria-hidden="true"></i>
        </button>
        <button type="button" id="btnPublicFontReset" onclick="resetPublicFontScale()" class="pfc-percent font-latin" title="گەڕاندنەوە بۆ قەبارەی ئاسایی (100%)" aria-label="قەبارەی ئاسایی">
          <span id="publicFontPercentText">100%</span>
        </button>
        <button type="button" id="btnPublicFontDecrease" onclick="adjustPublicFontScale(-1)" class="pfc-btn pfc-btn-minus" title="بچووککردنەوەی نووسین" aria-label="بچووککردنەوەی نووسین">
          <i class="fa-solid fa-minus" aria-hidden="true"></i>
        </button>
      </div>
    `;
    targets.forEach((el) => {
      if (!el.querySelector('.pfc-pill')) {
        el.innerHTML = markup;
      }
    });
  }

  function installPinchZoomGuard() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__pryaskaPinchGuardInstalled) return;
    window.__pryaskaPinchGuardInstalled = true;

    const blockGesture = (e) => {
      if (e && e.cancelable) e.preventDefault();
    };
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('gestureend', blockGesture, { passive: false });

    document.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 1 && e.cancelable) {
        e.preventDefault();
      }
    }, { passive: false });

    document.addEventListener('touchmove', (e) => {
      if (((e.touches && e.touches.length > 1) || (typeof e.scale === 'number' && e.scale !== 1)) && e.cancelable) {
        e.preventDefault();
      }
    }, { passive: false });

    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey && e.cancelable) {
        e.preventDefault();
      }
    }, { passive: false });
  }

  // Apply immediately in <head> before first paint to prevent FOUC
  applyPublicFontScale(getSavedScale());
  installPinchZoomGuard();

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      hydrateSectionFontBars();
      updateControlUI(getSavedScale());
    });
  }
})();
