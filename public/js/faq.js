/**
 * Dedicated FAQ Page Script — وەڵامی پرسیارە باوەکان
 * Full rich post capabilities (text alignment, audio/image/video media, search, share, likes),
 * with public comments intentionally disabled for this section.
 */

(() => {
  'use strict';

  let allFaqs = [];
  let currentUser = null;
  let currentDialect = localStorage.getItem('pryaska_dialect') || 'sorani';
  let faqSortOrder = 'asc'; // 'asc' -> پرسیاری ١ بەرەو سەرەوە, 'desc' -> نوێترین سەرەتا
  const expandedFaqIds = new Set();

  const DIALECTS = {
    sorani: {
      label: 'شێوەزار: سۆرانی',
      back: 'گەڕانەوە بۆ سەرەکی',
      title: 'وەڵامی پرسیارە باوەکان',
      subtitle: 'وەڵامی ڕوون و زانستی بۆ گرنگترین پرسیارە دووبارەبووەکان دەربارەی تەعبیری خەون، شەرع و ڕێنماییەکانی پریاسکە.',
      countSuffix: 'پرسیار',
      qPrefix: 'پرسیاری'
    },
    kurmanji: {
      label: 'شێوەزار: کرمانجی',
      back: 'ڤەگەڕیان بۆ سەرەکی',
      title: 'بەرسڤێن پرسیارێن بەربەلاڤ',
      subtitle: 'بەرسڤێن زانستی و شەرعی بۆ گرنگترین پرسیارێن دووبارەبووی ل دۆر تەعبیرا خەونان و ڕێنمایێن پریاسکەیا عەبدی.',
      countSuffix: 'پرسیار',
      qPrefix: 'پرسیارا'
    },
    hawrami: {
      label: 'شێوەزار: هەورامی',
      back: 'گێڵایۆ پەی سەرەکی',
      title: 'جەوابوو پەرسە باوەکا',
      subtitle: 'جەوابی زانستی و ڕۆشن پەی گرنگتەرین پەرسە دووبارەبییەکا دەربارەو تەعبیرو خەونی و ڕێنماییەکاو پریاسکەو عەبدی.',
      countSuffix: 'پەرسێ',
      qPrefix: 'پەرسەو'
    }
  };

  function toKurdishDigits(num) {
    const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    return String(num).replace(/\d/g, d => digits[Number(d)]);
  }

  function toAsciiDigits(str) {
    return String(str || '')
      .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0));
  }

  function formatCleanFaqTitle(rawTitle) {
    const raw = String(rawTitle || '').trim();
    if (!raw) return '';
    // Strip legacy manual numbering prefixes like "پرسیار۲۲ ..." or "پرسیاری ۱..." for display
    const stripped = raw
      .replace(/^[\s"'«»]*پرسیار(?:ی)?\s*[٠-٩۰-۹0-9]+\s*[\.\-:،…]*\s*/u, '')
      .trim();
    return stripped || raw;
  }

  function buildFaqNumberMap() {
    const chrono = [...allFaqs].sort((a, b) => {
      const ca = Number(a.created_at || 0);
      const cb = Number(b.created_at || 0);
      if (ca !== cb) return ca - cb;
      return Number(a.id || 0) - Number(b.id || 0);
    });
    const map = new Map();
    chrono.forEach((f, idx) => map.set(Number(f.id), idx + 1));
    return map;
  }

  function sortFaqsForDisplay(list) {
    return [...(list || [])].sort((a, b) => {
      const ca = Number(a.created_at || 0);
      const cb = Number(b.created_at || 0);
      const diff = faqSortOrder === 'asc' ? (ca - cb) : (cb - ca);
      if (diff !== 0) return diff;
      return faqSortOrder === 'asc' ? (Number(a.id) - Number(b.id)) : (Number(b.id) - Number(a.id));
    });
  }

  function syncSortOrderButtonUi() {
    const iconEl = document.getElementById('faqSortOrderIcon');
    const labelEl = document.getElementById('faqSortOrderLabel');
    if (faqSortOrder === 'asc') {
      if (iconEl) iconEl.className = 'fa-solid fa-arrow-down-1-9 text-[#b45309] text-[11px]';
      if (labelEl) labelEl.innerText = 'پرسیاری ١ بەرەو سەرەوە';
    } else {
      if (iconEl) iconEl.className = 'fa-solid fa-arrow-down-9-1 text-[#b45309] text-[11px]';
      if (labelEl) labelEl.innerText = 'نوێترین سەرەتا';
    }
  }

  window.toggleFaqSortOrder = function() {
    faqSortOrder = faqSortOrder === 'asc' ? 'desc' : 'asc';
    syncSortOrderButtonUi();
    const searchVal = document.getElementById('faqSearchInput')?.value || '';
    if (searchVal.trim()) window.filterFaqs(searchVal);
    else renderFaqs(allFaqs);
  };

  window.toggleFaqItem = function(id) {
    const numId = Number(id);
    if (!numId) return;
    if (expandedFaqIds.has(numId)) expandedFaqIds.delete(numId);
    else expandedFaqIds.add(numId);

    const card = document.getElementById(`faqCard_${numId}`);
    const panel = document.getElementById(`faqPanel_${numId}`);
    const trigger = document.getElementById(`faqTrigger_${numId}`);
    const isOpen = expandedFaqIds.has(numId);

    if (isOpen && panel && panel.dataset.faqHydrated !== '1') {
      const faq = allFaqs.find(f => Number(f.id) === numId);
      if (faq) {
        panel.innerHTML = buildFaqPanelInnerHtml(faq);
        panel.dataset.faqHydrated = '1';
      }
    }

    if (card) card.classList.toggle('is-open', isOpen);
    if (panel) panel.classList.toggle('hidden', !isOpen);
    if (trigger) trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  };

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showToast(msg) {
    const toast = document.getElementById('faqToast');
    const toastText = document.getElementById('faqToastText');
    if (!toast || !toastText) return;
    toastText.innerText = msg;
    toast.classList.remove('hidden');
    clearTimeout(window._faqToastTimer);
    window._faqToastTimer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 3200);
  }

  function canManageFaq(u) {
    if (!u) return false;
    const uname = String(u.username || '').toLowerCase().trim();
    return uname === 'azad' || Number(u.id) === 6;
  }

  function updateFaqPublisherUI() {
    const allowed = canManageFaq(currentUser);
    const adminBtn = document.getElementById('adminFaqActionContainer');
    const heroBtn = document.getElementById('heroFaqPublishContainer');
    if (adminBtn) adminBtn.classList.toggle('hidden', !allowed);
    if (heroBtn) heroBtn.classList.toggle('hidden', !allowed);
  }

  try {
    const cached = localStorage.getItem('ferga_user');
    if (cached) currentUser = JSON.parse(cached);
  } catch (e) {}

  async function checkUserAuth() {
    updateFaqPublisherUI();
    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    if (!token) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        currentUser = (data && data.user) ? data.user : data;
        try { localStorage.setItem('ferga_user', JSON.stringify(currentUser)); } catch (e) {}
        updateFaqPublisherUI();
        renderFaqs(allFaqs);
      }
    } catch (e) {
      console.warn('Auth check failed:', e);
    }
  }

  function scrollToRequestedFaq() {
    try {
      const params = new URLSearchParams(window.location.search);
      const targetId = Number(params.get('id'));
      if (!targetId) return;
      if (!expandedFaqIds.has(targetId)) {
        expandedFaqIds.add(targetId);
        renderFaqs(allFaqs);
      }
      const card = document.getElementById(`faqCard_${targetId}`);
      if (card) {
        setTimeout(() => {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.add('faq-highlight-card');
          setTimeout(() => card.classList.remove('faq-highlight-card'), 2600);
        }, 120);
      }
    } catch (e) {}
  }

  function getFaqClientId() {
    let cid = localStorage.getItem('client_id');
    if (!cid) {
      cid = 'client_' + Math.random().toString(36).substring(2) + Date.now();
      try { localStorage.setItem('client_id', cid); } catch (e) {}
    }
    return cid;
  }

  function getFaqLikeBtnClass(isLiked) {
    return isLiked
      ? 'post-like-btn is-liked px-3 py-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/55 text-rose-700 font-black ring-1 ring-rose-400/40 transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm group'
      : 'post-like-btn px-3 py-1 rounded-xl bg-[#fbf7f0]/90 hover:bg-rose-500/10 border border-[#9c784e]/30 hover:border-rose-400/50 text-[#54371f] hover:text-rose-700 font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm group';
  }

  function syncFaqLikeBtnVisual(btn, isLiked, likesCount) {
    if (!btn) return;
    btn.className = getFaqLikeBtnClass(Boolean(isLiked));
    btn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
    btn.title = isLiked ? 'دڵت لێداوە (کلیک بکە بۆ لابردن)' : 'بەدڵمە';
    const icon = btn.querySelector('i');
    if (icon) {
      icon.className = isLiked
        ? 'fa-solid fa-heart text-[12px] text-rose-600 group-hover:scale-125 transition-transform'
        : 'fa-regular fa-heart text-[12px] text-[#785336] group-hover:text-rose-600 group-hover:scale-125 transition-transform';
    }
    if (typeof likesCount === 'number') {
      const span = btn.querySelector('[id^="faqLikes_"]');
      if (span) span.innerText = likesCount;
    }
  }

  async function loadFaqs() {
    try {
      let data = null;
      if (window.__earlyFaqPromise) {
        data = await window.__earlyFaqPromise;
        window.__earlyFaqPromise = null;
      }
      if (!data) {
        const res = await fetch('/api/faq', {
          headers: { 'x-client-id': getFaqClientId() }
        });
        data = await res.json();
      }
      if (data && data.success && Array.isArray(data.faqs)) {
        allFaqs = data.faqs;
        updateFaqCount(allFaqs.length);
        renderFaqs(allFaqs);
        scrollToRequestedFaq();
      }
    } catch (err) {
      console.error('Error loading FAQs:', err);
      const container = document.getElementById('faqFeed');
      if (container) {
        container.innerHTML = `
          <div class="glass-card p-8 rounded-3xl text-center text-rose-500 font-bold text-sm">
            هەڵەیەک ڕوویدا لە بارکردنی پرسیارە باوەکان. تکایە دواتر تاقی بکەرەوە.
          </div>
        `;
      }
    }
  }

  function updateFaqCount(count) {
    const textEl = document.getElementById('faqCountText');
    if (!textEl) return;
    const d = DIALECTS[currentDialect] || DIALECTS.sorani;
    if (count === 1) {
      textEl.innerText = (currentDialect === 'sorani') ? 'یەک بابەت بڵاوکراوەتەوە' : `1 ${d.countSuffix}`;
    } else {
      textEl.innerText = `${count} ${d.countSuffix}`;
    }
  }

  function normalizeFaqAlign(val) {
    const s = String(val || '').toLowerCase().trim();
    return (s === 'right' || s === 'left' || s === 'center') ? s : 'right';
  }

  const renderFaqMediaHtml = window.renderPoemMediaHtml || (() => '');

  function buildFaqPanelInnerHtml(faq) {
    const d = new Date(faq.created_at || Date.now());
    const dateStr = d.toLocaleDateString('ckb-IQ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const mediaHtml = (window.renderPoemMediaHtml || (() => ''))(faq);
    const hasContent = Boolean(faq.content && String(faq.content).trim());
    const safeAlign = normalizeFaqAlign(faq.text_align);
    const alignClass = safeAlign === 'center' ? 'text-center' : (safeAlign === 'left' ? 'text-left' : 'text-right');
    const formattedFaqHtml = hasContent
      ? (typeof window.formatSacredPostHtml === 'function'
          ? window.formatSacredPostHtml(String(faq.content).trim())
          : escapeHtml(String(faq.content).trim()))
      : '';
    const contentHtml = hasContent ? `
        <div class="p-4 sm:p-5 rounded-2xl bg-[#fbf7f0]/90 border border-[#9c784e]/25 shadow-inner">
          <div style="text-align: ${safeAlign};" class="faq-body-text ${alignClass} font-serif text-sm sm:text-base text-[#361c0c] leading-[2.05] whitespace-pre-line select-text font-medium">${formattedFaqHtml}</div>
        </div>` : '';

    return `
      <!-- Author & Date Meta Strip -->
      <div class="flex items-center justify-between gap-2 flex-wrap pt-2 text-[11px] text-[#785336] font-bold">
        ${faq.author ? `<span class="inline-flex items-center gap-1 text-[#78350f]"><i class="fa-solid fa-user-check text-[10px] text-[#b45309]"></i> ${escapeHtml(faq.author)}</span>` : '<span></span>'}
        <span class="inline-flex items-center gap-1">
          <i class="fa-regular fa-calendar-days text-[10px] text-[#b45309]"></i>
          <span>${dateStr}</span>
        </span>
      </div>

      ${contentHtml}
      ${mediaHtml}

      <!-- Card Footer: Views, Share & Like -->
      <div class="pt-2.5 border-t border-[#9c784e]/20 flex items-center justify-between gap-2 flex-wrap text-xs">
        <span
          class="px-2.5 py-1 rounded-xl bg-[#fbf7f0]/90 border border-[#9c784e]/30 text-[#54371f] font-bold flex items-center gap-1.5 shadow-sm"
          title="ژمارەی بینەرانی ڕاستەقینە"
        >
          <i class="fa-regular fa-eye text-[11px] text-[#b45309]"></i>
          <span data-view-count="faq:${faq.id}" class="font-latin text-xs">${faq.views || 0}</span>
          <span>بینەر</span>
        </span>

        <div class="flex items-center gap-2">
          <button
            type="button"
            onclick="shareFaq(${faq.id})"
            class="px-3 py-1 rounded-xl bg-[#e4d4bd]/85 hover:bg-[#d9c4a6] border border-[#9c784e]/30 text-[#361c0c] font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm"
            title="هاوبەشکردن یان لەبەرگرتنەوەی وەڵامەکە"
          >
            <i class="fa-solid fa-share-nodes text-[11px] text-[#b45309]"></i>
            <span>هاوبەشکردن</span>
          </button>

          <button
            type="button"
            onclick="reactToFaq(${faq.id})"
            id="btnLikeFaq_${faq.id}"
            aria-pressed="${faq.user_liked ? 'true' : 'false'}"
            class="${getFaqLikeBtnClass(Boolean(faq.user_liked))}"
            title="${faq.user_liked ? 'دڵت لێداوە (کلیک بکە بۆ لابردن)' : 'بەدڵمە'}"
          >
            <i class="${faq.user_liked ? 'fa-solid fa-heart text-rose-600' : 'fa-regular fa-heart text-[#785336] group-hover:text-rose-600'} text-[12px] group-hover:scale-125 transition-transform"></i>
            <span id="faqLikes_${faq.id}" class="font-latin text-xs">${faq.likes || 0}</span>
          </button>
        </div>
      </div>
    `;
  }

  function renderFaqs(list) {
    const container = document.getElementById('faqFeed');
    if (!container) return;

    if (!list || list.length === 0) {
      container.innerHTML = `
        <div class="glass-card p-10 text-center text-[#54371f] rounded-3xl space-y-3">
          <i class="fa-solid fa-circle-question text-3xl text-amber-500/60 block"></i>
          <p class="font-bold text-sm">هیچ پرسیارێک نەدۆزرایەوە</p>
        </div>
      `;
      return;
    }

    const canManage = canManageFaq(currentUser);
    const numMap = buildFaqNumberMap();
    const sorted = sortFaqsForDisplay(list);
    const dConf = DIALECTS[currentDialect] || DIALECTS.sorani;
    const qWord = dConf.qPrefix || 'پرسیاری';

    container.innerHTML = sorted.map((faq, idx) => {
      const qNum = numMap.get(Number(faq.id)) || (idx + 1);
      const qNumLabel = `${qWord} ${toKurdishDigits(qNum)}`;
      const cleanTitle = formatCleanFaqTitle(faq.title);
      const isOpen = expandedFaqIds.has(Number(faq.id));

      const editBtn = canManage ? `
        <button
          type="button"
          onclick="event.stopPropagation(); openEditFaqModal(${faq.id})"
          class="w-7 h-7 rounded-lg bg-amber-500/10 hover:bg-amber-500/25 text-[#785336] hover:text-[#b45309] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="دەستکاریکردنی وەڵام"
        >
          <i class="fa-solid fa-pen-to-square text-[11px]"></i>
        </button>
      ` : '';

      const deleteBtn = canManage ? `
        <button
          type="button"
          onclick="event.stopPropagation(); deleteFaq(${faq.id})"
          class="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-[#785336] hover:text-rose-700 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="سڕینەوەی پۆست"
        >
          <i class="fa-solid fa-trash-can text-[11px]"></i>
        </button>
      ` : '';

      const hasAudio = Boolean(faq.audio_url);
      const hasVisualMedia = Boolean(faq.image_url || faq.video_url);
      const mediaHintIcons = `
        ${hasAudio ? '<span class="text-[#b45309] text-[10px]" title="فایلی دەنگی تێدایە"><i class="fa-solid fa-volume-high"></i></span>' : ''}
        ${hasVisualMedia ? '<span class="text-[#b45309] text-[10px]" title="وێنە یان ڤیدیۆی تێدایە"><i class="fa-regular fa-image"></i></span>' : ''}
      `;

      return `
        <article id="faqCard_${faq.id}" data-faq-id="${faq.id}" data-view-entity="faq:${faq.id}" class="faq-index-item ${isOpen ? 'is-open' : ''} rounded-2xl overflow-hidden relative group">
          <!-- Compact Index Title Row (Only Number Badge + Question Title Visible When Collapsed) -->
          <div
            id="faqTrigger_${faq.id}"
            role="button"
            tabindex="0"
            aria-expanded="${isOpen ? 'true' : 'false'}"
            onclick="toggleFaqItem(${faq.id})"
            onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleFaqItem(${faq.id});}"
            class="faq-index-trigger w-full px-3.5 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-3 cursor-pointer select-none text-right"
          >
            <div class="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <span class="faq-num-pill px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-black tracking-wide shrink-0">
                ${escapeHtml(qNumLabel)}
              </span>
              <h2 class="faq-row-title font-bold text-sm sm:text-[15.5px] text-[#361c0c] leading-snug break-words min-w-0">
                ${escapeHtml(cleanTitle)}
              </h2>
            </div>

            <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
              ${mediaHintIcons}
              ${editBtn}
              ${deleteBtn}
              <span class="w-7 h-7 rounded-lg bg-[#e4d4bd]/70 border border-[#9c784e]/25 text-[#78350f] inline-flex items-center justify-center shrink-0">
                <i class="fa-solid fa-chevron-down faq-chevron text-[10px]"></i>
              </span>
            </div>
          </div>

          <!-- Collapsible Answer Body Panel (Hydrated lazily on first open) -->
          <div id="faqPanel_${faq.id}" data-faq-hydrated="${isOpen ? '1' : '0'}" class="faq-answer-drawer ${isOpen ? '' : 'hidden'} px-3.5 sm:px-5 pb-4 pt-1 border-t border-[#9c784e]/20 space-y-3">
            ${isOpen ? buildFaqPanelInnerHtml(faq) : ''}
          </div>
        </article>
      `;
    }).join('');
  }

  window.filterFaqs = function(q) {
    const clean = toAsciiDigits((q || '').trim().toLowerCase());
    if (!clean) {
      renderFaqs(allFaqs);
      return;
    }
    const numMap = buildFaqNumberMap();
    const filtered = allFaqs.filter(f => {
      const qNum = String(numMap.get(Number(f.id)) || '');
      const t = toAsciiDigits((f.title || '').toLowerCase());
      const c = toAsciiDigits((f.content || '').toLowerCase());
      const a = (f.author || '').toLowerCase();
      return t.includes(clean) || c.includes(clean) || a.includes(clean) || qNum === clean || (`پرسیاری ${qNum}`).includes(clean);
    });
    renderFaqs(filtered);
  };

  window.reactToFaq = async function(id) {
    try {
      const res = await fetch(`/api/faq/${id}/react`, {
        method: 'POST',
        headers: { 'x-client-id': getFaqClientId() }
      });
      const data = await res.json();
      if (data && typeof data.likes === 'number') {
        const btn = document.getElementById(`btnLikeFaq_${id}`);
        const faq = allFaqs.find(f => Number(f.id) === Number(id));
        const isLiked = typeof data.liked === 'boolean' ? data.liked : !Boolean(faq && faq.user_liked);
        if (faq) {
          faq.likes = data.likes;
          faq.user_liked = isLiked ? 1 : 0;
        }
        syncFaqLikeBtnVisual(btn, isLiked, data.likes);
      }
    } catch (e) {
      console.error('Error liking FAQ:', e);
    }
  };

  window.shareFaq = function(id) {
    const faq = allFaqs.find(f => Number(f.id) === Number(id));
    if (!faq) return;
    const directUrl = `${window.location.origin}/faq?id=${faq.id}`;
    const cleanTitle = formatCleanFaqTitle(faq.title || 'وەڵامی پرسیارە باوەکان');
    const bodySnippet = faq.content ? String(faq.content).trim() : '';
    const fullText = `❓ ${cleanTitle}${bodySnippet ? `\n\n${bodySnippet}` : ''}\n\n✍️ ${faq.author || 'م. ئازاد'}\n🌐 پریاسکە: ${directUrl}`;
    if (typeof window.pryaskaShare === 'function') {
      window.pryaskaShare({
        title: cleanTitle,
        text: `❓ ${cleanTitle}${bodySnippet ? `\n\n${bodySnippet.slice(0, 260)}${bodySnippet.length > 260 ? '...' : ''}` : ''}\n✍️ ${faq.author || 'م. ئازاد'}`,
        url: directUrl,
        copyText: fullText,
        onCopied: (msg) => showToast(msg || 'دەق و لینکی وەڵامەکە کۆپی کرا بۆ کلیپبۆرد 📋')
      });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(fullText).then(() => {
        showToast('دەق و لینکی وەڵامەکە کۆپی کرا بۆ کلیپبۆرد 📋');
      }).catch(() => {
        alert(fullText);
      });
    }
  };

  window.setFaqAlign = function(scope, align) {
    const safe = normalizeFaqAlign(align);
    const isEdit = scope === 'editFaq';
    const hiddenEl = document.getElementById(isEdit ? 'editFaqInputAlign' : 'faqInputAlign');
    const textareaEl = document.getElementById(isEdit ? 'editFaqInputContent' : 'faqInputContent');
    const groupEl = document.getElementById(isEdit ? 'editFaqAlignGroup' : 'newFaqAlignGroup');
    if (hiddenEl) hiddenEl.value = safe;
    if (textareaEl) textareaEl.style.textAlign = safe;
    if (groupEl) {
      groupEl.querySelectorAll('button[data-align]').forEach((btn) => {
        const isActive = btn.dataset.align === safe;
        btn.className = isActive
          ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 bg-amber-600 text-white shadow-sm transition cursor-pointer'
          : 'px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 text-[#54371f] hover:bg-amber-500/15 transition cursor-pointer';
      });
    }
  };

  const noopMedia = { reset() {}, loadExisting() {}, async resolvePayload() { return {}; } };
  const newFaqMedia = typeof window.createPoemMediaController === 'function'
    ? window.createPoemMediaController('newFaq', 'newFaqMediaHost', { uploadUrl: '/api/faq/upload-media' })
    : noopMedia;
  const editFaqMedia = typeof window.createPoemMediaController === 'function'
    ? window.createPoemMediaController('editFaq', 'editFaqMediaHost', { uploadUrl: '/api/faq/upload-media' })
    : noopMedia;

  window.openEditFaqModal = function(id) {
    const faq = allFaqs.find(f => Number(f.id) === Number(id));
    if (!faq) return;
    const modal = document.getElementById('modalEditFaq');
    if (!modal) return;
    document.getElementById('editFaqId').value = faq.id;
    document.getElementById('editFaqInputTitle').value = faq.title || '';
    document.getElementById('editFaqInputContent').value = faq.content || '';
    document.getElementById('editFaqInputAuthor').value = faq.author || 'م. ئازاد';
    window.setFaqAlign('editFaq', faq.text_align || 'right');
    editFaqMedia.loadExisting(faq);
    modal.classList.remove('hidden');
    setTimeout(() => document.getElementById('editFaqInputTitle')?.focus(), 80);
  };

  window.closeEditFaqModal = function() {
    document.getElementById('modalEditFaq')?.classList.add('hidden');
    document.getElementById('formEditFaq')?.reset();
    editFaqMedia.reset();
  };

  window.submitEditFaq = async function(e) {
    if (e) e.preventDefault();
    const id = Number(document.getElementById('editFaqId')?.value);
    const title = (document.getElementById('editFaqInputTitle')?.value || '').trim();
    const content = (document.getElementById('editFaqInputContent')?.value || '').trim();
    const author = (document.getElementById('editFaqInputAuthor')?.value || '').trim() || 'م. ئازاد';
    const text_align = normalizeFaqAlign(document.getElementById('editFaqInputAlign')?.value);
    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    if (!token) {
      alert('تکایە سەرەتا بچۆ ژوورەوە');
      return;
    }
    const btn = document.getElementById('btnSaveEditFaq');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>پاشەکەوتکردن...</span>';
    }
    try {
      const mediaPayload = await editFaqMedia.resolvePayload(token);
      if (!id || !title || (!content && !mediaPayload.image_url && !mediaPayload.video_url && !mediaPayload.audio_url)) {
        alert('تکایە ناونیشان و دەق یان میدیایەک (دەنگ/وێنە/ڤیدیۆ) بنووسە یان هەڵبژێرە');
        return;
      }
      const res = await fetch(`/api/faq/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title, content, author, text_align, ...mediaPayload })
      });
      const data = await res.json();
      if (data.success && data.faq) {
        const idx = allFaqs.findIndex(f => Number(f.id) === id);
        if (idx >= 0) allFaqs[idx] = data.faq;
        closeEditFaqModal();
        renderFaqs(allFaqs);
        showToast('وەڵامەکە بە سەرکەوتوویی دەستکاری کرا ✨');
      } else {
        alert(data.error || 'هەڵە لە دەستکاریکردن');
      }
    } catch (err) {
      alert(err.message || 'هەڵەیەک ڕوویدا لە پەیوەندی لەگەڵ سێرڤەر');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-check text-xs"></i><span>پاشەکەوتکردنی گۆڕانکاری</span>';
      }
    }
  };

  window.deleteFaq = async function(id) {
    if (!confirm('دڵنیایت لە سڕینەوەی ئەم پۆستە لە وەڵامی پرسیارە باوەکان؟')) return;
    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    try {
      const res = await fetch(`/api/faq/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        showToast('پۆستەکە بە سەرکەوتوویی سڕایەوە 🗑️');
        allFaqs = allFaqs.filter(f => Number(f.id) !== Number(id));
        updateFaqCount(allFaqs.length);
        renderFaqs(allFaqs);
      } else {
        alert(data.error || 'نەتوانرا پۆستەکە بسڕدرێتەوە');
      }
    } catch (e) {
      alert('هەڵەیەک ڕوویدا لە پەیوەندی');
    }
  };

  window.openNewFaqModal = function() {
    newFaqMedia.reset();
    window.setFaqAlign('newFaq', 'right');
    document.getElementById('modalNewFaq')?.classList.remove('hidden');
    setTimeout(() => document.getElementById('faqInputTitle')?.focus(), 100);
  };

  window.closeNewFaqModal = function() {
    newFaqMedia.reset();
    document.getElementById('modalNewFaq')?.classList.add('hidden');
  };

  window.submitNewFaq = async function(e) {
    if (e) e.preventDefault();
    const title = (document.getElementById('faqInputTitle')?.value || '').trim();
    const content = (document.getElementById('faqInputContent')?.value || '').trim();
    const author = (document.getElementById('faqInputAuthor')?.value || '').trim() || 'م. ئازاد';
    const text_align = normalizeFaqAlign(document.getElementById('faqInputAlign')?.value);

    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    if (!token) {
      alert('تکایە سەرەتا بچۆ ژوورەوە');
      return;
    }

    const btn = document.getElementById('btnSubmitFaq');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>بڵاوکردنەوە...</span>';
    }

    try {
      const mediaPayload = await newFaqMedia.resolvePayload(token);
      if (!title || (!content && !mediaPayload.image_url && !mediaPayload.video_url && !mediaPayload.audio_url)) {
        alert('تکایە ناونیشان و دەق یان میدیایەک (دەنگ/وێنە/ڤیدیۆ) بنووسە یان هەڵبژێرە');
        return;
      }

      const res = await fetch('/api/faq', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title, content, author, text_align, ...mediaPayload })
      });
      const data = await res.json();
      if (data.success) {
        showToast('وەڵامەکە بە سەرکەوتوویی بڵاوکرایەوە ✨');
        closeNewFaqModal();
        document.getElementById('formNewFaq')?.reset();
        await loadFaqs();
      } else {
        alert(data.error || 'هەڵەیەک ڕوویدا لە بڵاوکردنەوە');
      }
    } catch (err) {
      alert(err.message || 'هەڵەیەک ڕوویدا لە پەیوەندی لەگەڵ سێرڤەر');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane text-xs"></i><span>بڵاوکردنەوەی وەڵام</span>';
      }
    }
  };

  window.toggleFaqDialect = function(e) {
    if (e) e.stopPropagation();
    document.getElementById('dialectDropdownMenu')?.classList.toggle('hidden');
  };

  window.selectFaqDialect = function(dKey) {
    currentDialect = dKey;
    localStorage.setItem('pryaska_dialect', dKey);
    document.getElementById('dialectDropdownMenu')?.classList.add('hidden');

    const d = DIALECTS[dKey] || DIALECTS.sorani;
    const label = document.getElementById('currentDialectLabel');
    if (label) label.innerText = d.label;
    const backText = document.getElementById('btnBackToHomeText');
    if (backText) backText.innerText = d.back;
    const title = document.getElementById('faqPageTitle');
    if (title) title.innerText = d.title;
    const subtitle = document.getElementById('faqPageSubtitle');
    if (subtitle) subtitle.innerText = d.subtitle;

    updateFaqCount(allFaqs.length);
    if (allFaqs.length > 0) renderFaqs(allFaqs);
  };

  document.addEventListener('click', (e) => {
    const container = document.getElementById('dialectDropdownContainer');
    if (container && !container.contains(e.target)) {
      document.getElementById('dialectDropdownMenu')?.classList.add('hidden');
    }
  });

  function initFaqSocket() {
    try {
      if (typeof io !== 'undefined') {
        const socket = io();
        socket.on('faq_liked', (data) => {
          if (data && data.id) {
            const span = document.getElementById(`faqLikes_${data.id}`);
            if (span) span.innerText = data.likes;
            const faq = allFaqs.find(f => Number(f.id) === Number(data.id));
            if (faq) faq.likes = data.likes;
          }
        });
        socket.on('faq_created', () => loadFaqs());
        socket.on('faq_updated', (updated) => {
          if (updated && updated.id) {
            const idx = allFaqs.findIndex(f => Number(f.id) === Number(updated.id));
            if (idx >= 0) {
              allFaqs[idx] = updated;
              renderFaqs(allFaqs);
            } else {
              loadFaqs();
            }
          }
        });
        socket.on('faq_deleted', (data) => {
          if (data && data.id) {
            allFaqs = allFaqs.filter(f => Number(f.id) !== Number(data.id));
            renderFaqs(allFaqs);
            updateFaqCount(allFaqs.length);
          }
        });
      }
    } catch (e) {
      console.warn('Socket error on FAQ page:', e);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    selectFaqDialect(currentDialect);
    checkUserAuth();
    loadFaqs();
    initFaqSocket();
  });
})();
