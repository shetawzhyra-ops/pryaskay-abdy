/**
 * Unified Native OS Share Sheet (Web Share API) + Cross-Platform Fallback Sheet
 * Opens the phone's native Share Sheet (WhatsApp, Messenger, Snapchat, Quick Share, etc.)
 * on mobile browsers, with a crisp platform picker modal fallback on desktop/unsupported WebViews.
 */
(() => {
  'use strict';

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function ensureStyles() {
    if (document.getElementById('pryaskaShareSheetStyles')) return;
    const style = document.createElement('style');
    style.id = 'pryaskaShareSheetStyles';
    style.textContent = `
      #pryaskaShareOverlay {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(10, 18, 14, 0.65);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding: 0;
      }
      @media (min-width: 640px) {
        #pryaskaShareOverlay {
          align-items: center;
          padding: 1rem;
        }
      }
      #pryaskaShareCard {
        width: 100%;
        max-width: 440px;
        border-radius: 1.5rem 1.5rem 0 0;
        background: linear-gradient(166deg, #f9f3e8 0%, #eadbc3 100%);
        border: 1px solid rgba(156, 120, 78, 0.38);
        color: #361c0c;
        padding: 1.15rem 1.15rem calc(1.25rem + env(safe-area-inset-bottom));
        box-shadow: 0 -10px 35px rgba(0, 0, 0, 0.28);
        direction: rtl;
        font-family: inherit;
      }
      @media (min-width: 640px) {
        #pryaskaShareCard {
          border-radius: 1.5rem;
          padding: 1.25rem;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
        }
      }
      html.dark #pryaskaShareCard,
      body.dark-theme #pryaskaShareCard {
        background: linear-gradient(166deg, #13221a 0%, #0b1610 100%);
        border-color: rgba(245, 158, 11, 0.32);
        color: #fff8eb;
      }
      .ps-preview-box {
        background: rgba(255, 252, 246, 0.9);
        border: 1px solid rgba(156, 120, 78, 0.28);
        border-radius: 1rem;
        padding: 0.7rem 0.85rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.65rem;
      }
      html.dark .ps-preview-box,
      body.dark-theme .ps-preview-box {
        background: rgba(20, 35, 27, 0.94);
        border-color: rgba(245, 158, 11, 0.25);
      }
      .ps-apps-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.65rem;
        margin-top: 0.95rem;
      }
      .ps-app-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.38rem;
        padding: 0.55rem 0.25rem;
        border-radius: 0.95rem;
        background: rgba(255, 252, 246, 0.82);
        border: 1px solid rgba(156, 120, 78, 0.24);
        color: #361c0c;
        font-size: 11px;
        font-weight: 800;
        text-decoration: none;
        cursor: pointer;
        transition: transform 0.14s ease, border-color 0.14s ease;
      }
      .ps-app-btn:hover {
        transform: translateY(-1px);
        border-color: rgba(217, 119, 6, 0.55);
      }
      html.dark .ps-app-btn,
      body.dark-theme .ps-app-btn {
        background: rgba(20, 35, 27, 0.92);
        border-color: rgba(245, 158, 11, 0.22);
        color: #fef3c7;
      }
      .ps-app-icon {
        width: 44px;
        height: 44px;
        border-radius: 14px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #ffffff;
        font-size: 1.2rem;
        box-shadow: 0 6px 14px -4px rgba(0, 0, 0, 0.25);
      }
    `;
    document.head.appendChild(style);
  }

  function closeShareSheet() {
    const el = document.getElementById('pryaskaShareOverlay');
    if (el) el.remove();
  }

  async function copyTextSafe(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }

  function openFallbackShareSheet({ title, text, url, fullText, onCopied }) {
    ensureStyles();
    closeShareSheet();

    const encodedUrl = encodeURIComponent(url || window.location.href);
    const encodedFull = encodeURIComponent(fullText);
    const encodedShort = encodeURIComponent(text || title || '');

    const overlay = document.createElement('div');
    overlay.id = 'pryaskaShareOverlay';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeShareSheet();
    });

    const previewSnippet = (text || title || '').replace(/\s+/g, ' ').trim();

    overlay.innerHTML = `
      <div id="pryaskaShareCard" role="dialog" aria-modal="true" aria-label="هاوبەشکردن">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-black text-sm sm:text-base flex items-center gap-2">
            <i class="fa-solid fa-share-nodes text-amber-600"></i>
            <span>هاوبەشکردن</span>
          </h3>
          <button type="button" id="psCloseBtn" class="w-8 h-8 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 flex items-center justify-center text-xs cursor-pointer" title="داخستن">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="ps-preview-box">
          <div class="min-w-0 flex-1">
            <div class="font-black text-xs truncate">${esc(title || 'پریاسکە')}</div>
            <div class="text-[11px] opacity-80 truncate mt-0.5">${esc(previewSnippet || url)}</div>
            <div class="text-[10px] opacity-65 truncate mt-0.5 font-latin" dir="ltr">${esc(url)}</div>
          </div>
          <button type="button" id="psCopyAllBtn" class="px-2.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black shrink-0 inline-flex items-center gap-1 cursor-pointer shadow-sm" title="کۆپیکردن">
            <i class="fa-regular fa-copy"></i>
            <span>کۆپی</span>
          </button>
        </div>

        <div class="ps-apps-grid">
          <a href="https://wa.me/?text=${encodedFull}" target="_blank" rel="noopener noreferrer" class="ps-app-btn">
            <span class="ps-app-icon" style="background:linear-gradient(135deg,#25D366,#128C7E);"><i class="fa-brands fa-whatsapp"></i></span>
            <span>واتسئەپ</span>
          </a>
          <a href="https://t.me/share/url?url=${encodedUrl}&text=${encodedShort}" target="_blank" rel="noopener noreferrer" class="ps-app-btn">
            <span class="ps-app-icon" style="background:linear-gradient(135deg,#2AABEE,#229ED9);"><i class="fa-brands fa-telegram"></i></span>
            <span>تێلێگرام</span>
          </a>
          <a href="https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}" target="_blank" rel="noopener noreferrer" class="ps-app-btn">
            <span class="ps-app-icon" style="background:linear-gradient(135deg,#1877F2,#0C52B5);"><i class="fa-brands fa-facebook-f"></i></span>
            <span>فەیسبووک</span>
          </a>
          <a href="https://twitter.com/intent/tweet?text=${encodedShort}&url=${encodedUrl}" target="_blank" rel="noopener noreferrer" class="ps-app-btn">
            <span class="ps-app-icon" style="background:linear-gradient(135deg,#1e293b,#020617);"><i class="fa-brands fa-x-twitter"></i></span>
            <span>ئێکس</span>
          </a>
          <a href="sms:?body=${encodedFull}" class="ps-app-btn">
            <span class="ps-app-icon" style="background:linear-gradient(135deg,#10b981,#047857);"><i class="fa-solid fa-comment-sms"></i></span>
            <span>نامەی SMS</span>
          </a>
          <a href="mailto:?subject=${encodeURIComponent(title || 'پریاسکە')}&body=${encodedFull}" class="ps-app-btn">
            <span class="ps-app-icon" style="background:linear-gradient(135deg,#f59e0b,#b45309);"><i class="fa-solid fa-envelope"></i></span>
            <span>ئیمەیڵ</span>
          </a>
          <button type="button" id="psCopyLinkOnlyBtn" class="ps-app-btn">
            <span class="ps-app-icon" style="background:linear-gradient(135deg,#6366f1,#4338ca);"><i class="fa-solid fa-link"></i></span>
            <span>لینکەکە</span>
          </button>
          <button type="button" id="psCopyTextOnlyBtn" class="ps-app-btn">
            <span class="ps-app-icon" style="background:linear-gradient(135deg,#8b5cf6,#6d28d9);"><i class="fa-regular fa-clipboard"></i></span>
            <span>تەواوی دەق</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    overlay.querySelector('#psCloseBtn')?.addEventListener('click', closeShareSheet);
    overlay.querySelector('#psCopyAllBtn')?.addEventListener('click', async () => {
      try {
        await copyTextSafe(fullText);
        closeShareSheet();
        if (typeof onCopied === 'function') onCopied('تەواوی دەق و لینکەکە کۆپی کرا 📋');
      } catch (e) {}
    });
    overlay.querySelector('#psCopyLinkOnlyBtn')?.addEventListener('click', async () => {
      try {
        await copyTextSafe(url);
        closeShareSheet();
        if (typeof onCopied === 'function') onCopied('لینکەکە کۆپی کرا 🔗');
      } catch (e) {}
    });
    overlay.querySelector('#psCopyTextOnlyBtn')?.addEventListener('click', async () => {
      try {
        await copyTextSafe(fullText);
        closeShareSheet();
        if (typeof onCopied === 'function') onCopied('دەق و لینک کۆپی کرا 📋');
      } catch (e) {}
    });
  }

  window.pryaskaShare = function pryaskaShare({ title = '', text = '', url = window.location.href, copyText = '', onCopied = null } = {}) {
    const cleanUrl = String(url || window.location.href).trim();
    const cleanTitle = String(title || '').trim();
    const cleanText = String(text || '').trim();
    const fullCopy = String(copyText || `${cleanTitle ? cleanTitle + '\n\n' : ''}${cleanText ? cleanText + '\n\n' : ''}${cleanUrl}`).trim();

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        navigator.share({
          title: cleanTitle || document.title,
          text: cleanText || cleanTitle,
          url: cleanUrl
        }).catch((err) => {
          if (err && err.name === 'AbortError') return;
          openFallbackShareSheet({ title: cleanTitle, text: cleanText, url: cleanUrl, fullText: fullCopy, onCopied });
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    openFallbackShareSheet({ title: cleanTitle, text: cleanText, url: cleanUrl, fullText: fullCopy, onCopied });
  };
})();
