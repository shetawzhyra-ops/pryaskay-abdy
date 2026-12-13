/**
 * Dedicated Course Feedback Page Script — ڕاو سەرنجی بەشداربوانی خولەکانی زانستی تەعبیر
 * Full rich post capabilities (text alignment, audio/image/video media, search, share, views, likes, dialects).
 */

(() => {
  'use strict';

  let allFeedbacks = [];
  let currentUser = null;
  let currentDialect = localStorage.getItem('pryaska_dialect') || 'sorani';
  let feedbackSortOrder = 'asc'; // 'asc' -> سەرنجی ١ بەرەو سەرەوە, 'desc' -> نوێترین سەرەتا
  const expandedFeedbackIds = new Set();

  const DIALECTS = {
    sorani: {
      label: 'شێوەزار: سۆرانی',
      back: 'گەڕانەوە بۆ سەرەکی',
      title: 'ڕاو سەرنجی بەشداربوانی خولەکانی زانستی تەعبیر',
      subtitle: 'ئەزموون، یاداشت و ڕاو سەرنجی خوێندکاران و بەشداربوانی خولەکانی زانستی تەعبیری خەون لە پلاتفۆرمی پریاسکەی عەبدی.',
      countSuffix: 'بابەت بڵاوکراوەتەوە',
      itemPrefix: 'سەرنجی'
    },
    kurmanji: {
      label: 'شێوەزار: کرمانجی',
      back: 'ڤەگەڕیان بۆ سەرەکی',
      title: 'ڕا و بۆچوونا بەشداربوویێن خولێن زانستێ تەعبیرێ',
      subtitle: 'ئەزموون و ڕا و بۆچوونا بەشداربوویێن خولێن زانستێ تەعبیرا خەونان ل پلاتفۆرما پریاسکەیا عەبدی.',
      countSuffix: 'بابەت هاتینە بەلاڤکرن',
      itemPrefix: 'سەرنجا'
    },
    hawrami: {
      label: 'شێوەزار: هەورامی',
      back: 'گێڵایۆ پەی سەرەکی',
      title: 'ڕا و سەرنجوو بەشداربیاو خولەکاو زانستوو تەعبیری',
      subtitle: 'ئەزموون و ڕا و سەرنجوو بەشداربیاو خولەکاو زانستوو تەعبیروو خەونی جە پلاتفۆرموو پریاسکەو عەبدی.',
      countSuffix: 'بابەتێ وەڵاوە کریاینێ',
      itemPrefix: 'سەرنجەو'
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

  function buildFeedbackNumberMap() {
    const chrono = [...allFeedbacks].sort((a, b) => {
      const ca = Number(a.created_at || 0);
      const cb = Number(b.created_at || 0);
      if (ca !== cb) return ca - cb;
      return Number(a.id || 0) - Number(b.id || 0);
    });
    const map = new Map();
    chrono.forEach((item, idx) => map.set(Number(item.id), idx + 1));
    return map;
  }

  function sortFeedbacksForDisplay(list) {
    return [...(list || [])].sort((a, b) => {
      const ca = Number(a.created_at || 0);
      const cb = Number(b.created_at || 0);
      const diff = feedbackSortOrder === 'asc' ? (ca - cb) : (cb - ca);
      if (diff !== 0) return diff;
      return feedbackSortOrder === 'asc' ? (Number(a.id) - Number(b.id)) : (Number(b.id) - Number(a.id));
    });
  }

  function syncFeedbackSortOrderUi() {
    const iconEl = document.getElementById('feedbackSortOrderIcon');
    const labelEl = document.getElementById('feedbackSortOrderLabel');
    if (feedbackSortOrder === 'asc') {
      if (iconEl) iconEl.className = 'fa-solid fa-arrow-down-1-9 text-[#b45309] text-[11px]';
      if (labelEl) labelEl.innerText = 'سەرنجی ١ بەرەو سەرەوە';
    } else {
      if (iconEl) iconEl.className = 'fa-solid fa-arrow-down-9-1 text-[#b45309] text-[11px]';
      if (labelEl) labelEl.innerText = 'نوێترین سەرەتا';
    }
  }

  window.toggleFeedbackSortOrder = function() {
    feedbackSortOrder = feedbackSortOrder === 'asc' ? 'desc' : 'asc';
    syncFeedbackSortOrderUi();
    const searchVal = document.getElementById('feedbackSearchInput')?.value || '';
    if (searchVal.trim()) window.filterFeedbacks(searchVal);
    else renderFeedbacks(allFeedbacks);
  };

  window.toggleFeedbackItem = function(id) {
    const numId = Number(id);
    if (!numId) return;
    if (expandedFeedbackIds.has(numId)) expandedFeedbackIds.delete(numId);
    else expandedFeedbackIds.add(numId);

    const card = document.getElementById(`feedbackCard_${numId}`);
    const panel = document.getElementById(`feedbackPanel_${numId}`);
    const trigger = document.getElementById(`feedbackTrigger_${numId}`);
    const isOpen = expandedFeedbackIds.has(numId);

    if (isOpen && panel && panel.dataset.feedbackHydrated !== '1') {
      const item = allFeedbacks.find(f => Number(f.id) === numId);
      if (item) {
        panel.innerHTML = buildFeedbackPanelInnerHtml(item);
        panel.dataset.feedbackHydrated = '1';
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
    const toast = document.getElementById('feedbackToast');
    const toastText = document.getElementById('feedbackToastText');
    if (!toast || !toastText) return;
    toastText.innerText = msg;
    toast.classList.remove('hidden');
    clearTimeout(window._feedbackToastTimer);
    window._feedbackToastTimer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 3200);
  }

  function isAzadUser(u) {
    if (!u) return false;
    const uname = String(u.username || '').toLowerCase().trim();
    return uname === 'azad' || Number(u.id) === 6;
  }

  function updateFeedbackPublisherUI() {
    const allowed = isAzadUser(currentUser);
    const adminBtn = document.getElementById('adminFeedbackActionContainer');
    const heroBtn = document.getElementById('heroFeedbackPublishContainer');
    if (adminBtn) adminBtn.classList.toggle('hidden', !allowed);
    if (heroBtn) heroBtn.classList.toggle('hidden', !allowed);
  }

  try {
    const cached = localStorage.getItem('ferga_user');
    if (cached) currentUser = JSON.parse(cached);
  } catch (e) {}

  async function checkUserAuth() {
    updateFeedbackPublisherUI();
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
        updateFeedbackPublisherUI();
        renderFeedbacks(allFeedbacks);
      }
    } catch (e) {
      console.warn('Auth check failed:', e);
    }
  }

  function getFeedbackClientId() {
    let cid = localStorage.getItem('client_id');
    if (!cid) {
      cid = 'client_' + Math.random().toString(36).substring(2) + Date.now();
      try { localStorage.setItem('client_id', cid); } catch (e) {}
    }
    return cid;
  }

  function getFeedbackLikeBtnClass(isLiked) {
    return isLiked
      ? 'post-like-btn is-liked px-3.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/55 text-rose-700 font-black ring-1 ring-rose-400/40 transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm group'
      : 'post-like-btn px-3.5 py-1.5 rounded-xl bg-[#fbf7f0]/90 hover:bg-rose-500/10 border border-[#9c784e]/30 hover:border-rose-400/50 text-[#54371f] hover:text-rose-700 font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm group';
  }

  function scrollToRequestedFeedback() {
    try {
      const params = new URLSearchParams(window.location.search);
      const targetId = Number(params.get('id'));
      if (!targetId) return;
      if (!expandedFeedbackIds.has(targetId)) {
        expandedFeedbackIds.add(targetId);
        renderFeedbacks(allFeedbacks);
      }
      const card = document.getElementById(`feedbackCard_${targetId}`);
      if (card) {
        setTimeout(() => {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.add('feedback-highlight-card');
          setTimeout(() => card.classList.remove('feedback-highlight-card'), 2600);
        }, 120);
      }
    } catch (e) {}
  }

  function updateFeedbackCount(count) {
    const textEl = document.getElementById('feedbackCountText');
    if (!textEl) return;
    const d = DIALECTS[currentDialect] || DIALECTS.sorani;
    if (count === 1 && currentDialect === 'sorani') {
      textEl.innerText = 'یەک بابەت بڵاوکراوەتەوە';
    } else {
      textEl.innerText = `${count} ${d.countSuffix}`;
    }
  }

  async function loadFeedbacks() {
    try {
      let data = null;
      if (window.__earlyFeedbackPromise) {
        data = await window.__earlyFeedbackPromise;
        window.__earlyFeedbackPromise = null;
      }
      if (!data) {
        const res = await fetch('/api/feedback', {
          headers: { 'x-client-id': getFeedbackClientId() }
        });
        data = await res.json();
      }
      if (data && data.success && Array.isArray(data.feedbacks)) {
        allFeedbacks = data.feedbacks;
        updateFeedbackCount(allFeedbacks.length);
        renderFeedbacks(allFeedbacks);
        scrollToRequestedFeedback();
      }
    } catch (err) {
      console.error('Error loading feedbacks:', err);
      const container = document.getElementById('feedbackFeed');
      if (container) {
        container.innerHTML = `
          <div class="glass-card p-8 rounded-3xl text-center text-rose-500 font-bold text-sm">
            هەڵەیەک ڕوویدا لە بارکردنی ڕاو سەرنجەکان. تکایە دواتر تاقی بکەرەوە.
          </div>
        `;
      }
    }
  }

  function normalizeFeedbackAlign(val) {
    const s = String(val || '').toLowerCase().trim();
    return (s === 'right' || s === 'left' || s === 'center') ? s : 'right';
  }

  const renderFeedbackMediaHtml = window.renderPoemMediaHtml || (() => '');

  function buildFeedbackPanelInnerHtml(item) {
    const d = new Date(item.created_at || Date.now());
    const dateStr = d.toLocaleDateString('ckb-IQ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const mediaHtml = (window.renderPoemMediaHtml || (() => ''))(item);
    const hasContent = Boolean(item.content && String(item.content).trim());
    const safeAlign = normalizeFeedbackAlign(item.text_align);
    const alignClass = safeAlign === 'center' ? 'text-center' : (safeAlign === 'left' ? 'text-left' : 'text-right');
    const formattedBodyHtml = hasContent
      ? (typeof window.formatSacredPostHtml === 'function'
          ? window.formatSacredPostHtml(String(item.content).trim())
          : escapeHtml(String(item.content).trim()))
      : '';
    const contentHtml = hasContent ? `
        <div class="p-4 sm:p-5 rounded-2xl bg-[#fbf7f0]/90 border border-[#9c784e]/25 shadow-inner">
          <div style="text-align: ${safeAlign};" class="feedback-body-text ${alignClass} font-serif text-sm sm:text-base text-[#361c0c] leading-[2.05] whitespace-pre-line select-text font-medium">${formattedBodyHtml}</div>
        </div>` : '';

    return `
      <!-- Author & Date Meta Strip -->
      <div class="flex items-center justify-between gap-2 flex-wrap pt-2 text-[11px] text-[#785336] font-bold">
        ${item.author ? `<span class="inline-flex items-center gap-1 text-[#78350f]"><i class="fa-solid fa-user-check text-[10px] text-[#b45309]"></i> ${escapeHtml(item.author)}</span>` : '<span></span>'}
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
          <span data-view-count="feedback:${item.id}" class="font-latin text-xs">${item.views || 0}</span>
          <span>بینەر</span>
        </span>

        <div class="flex items-center gap-2">
          <button
            type="button"
            onclick="shareFeedback(${item.id})"
            class="px-3 py-1 rounded-xl bg-[#e4d4bd]/85 hover:bg-[#d9c4a6] border border-[#9c784e]/30 text-[#361c0c] font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm"
            title="هاوبەشکردن یان لەبەرگرتنەوە"
          >
            <i class="fa-solid fa-share-nodes text-[11px] text-[#b45309]"></i>
            <span>هاوبەشکردن</span>
          </button>

          <button
            type="button"
            onclick="reactToFeedback(${item.id})"
            id="btnLikeFeedback_${item.id}"
            aria-pressed="${item.user_liked ? 'true' : 'false'}"
            class="${getFeedbackLikeBtnClass(Boolean(item.user_liked))}"
            title="${item.user_liked ? 'دڵت لێداوە (کلیک بکە بۆ لابردن)' : 'بەدڵمە'}"
          >
            <i class="${item.user_liked ? 'fa-solid fa-heart text-rose-600' : 'fa-regular fa-heart text-[#785336] group-hover:text-rose-600'} text-[12px] group-hover:scale-125 transition-transform"></i>
            <span id="feedbackLikes_${item.id}" class="font-latin text-xs">${item.likes || 0}</span>
          </button>
        </div>
      </div>
    `;
  }

  function renderFeedbacks(list) {
    const container = document.getElementById('feedbackFeed');
    if (!container) return;

    if (!list || list.length === 0) {
      container.innerHTML = `
        <div class="glass-card p-10 text-center text-[#54371f] rounded-3xl space-y-3">
          <i class="fa-solid fa-comments text-3xl text-amber-500/60 block"></i>
          <p class="font-bold text-sm">هیچ ڕاو سەرنجێک نەدۆزرایەوە</p>
        </div>
      `;
      return;
    }

    const isAzad = isAzadUser(currentUser);
    const numMap = buildFeedbackNumberMap();
    const sorted = sortFeedbacksForDisplay(list);
    const dConf = DIALECTS[currentDialect] || DIALECTS.sorani;
    const prefixWord = dConf.itemPrefix || 'سەرنجی';

    container.innerHTML = sorted.map((item, idx) => {
      const itemNum = numMap.get(Number(item.id)) || (idx + 1);
      const numLabel = `${prefixWord} ${toKurdishDigits(itemNum)}`;
      const isOpen = expandedFeedbackIds.has(Number(item.id));

      const editBtn = isAzad ? `
        <button
          type="button"
          onclick="event.stopPropagation(); openEditFeedbackModal(${item.id})"
          class="w-7 h-7 rounded-lg bg-amber-500/10 hover:bg-amber-500/25 text-[#785336] hover:text-[#b45309] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="دەستکاریکردنی نووسین"
        >
          <i class="fa-solid fa-pen-to-square text-[11px]"></i>
        </button>
      ` : '';

      const deleteBtn = isAzad ? `
        <button
          type="button"
          onclick="event.stopPropagation(); deleteFeedback(${item.id})"
          class="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-[#785336] hover:text-rose-700 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title="سڕینەوەی پۆست"
        >
          <i class="fa-solid fa-trash-can text-[11px]"></i>
        </button>
      ` : '';

      const hasAudio = Boolean(item.audio_url);
      const hasVisualMedia = Boolean(item.image_url || item.video_url);
      const mediaHintIcons = `
        ${hasAudio ? '<span class="text-[#b45309] text-[10px]" title="فایلی دەنگی تێدایە"><i class="fa-solid fa-volume-high"></i></span>' : ''}
        ${hasVisualMedia ? '<span class="text-[#b45309] text-[10px]" title="وێنە یان ڤیدیۆی تێدایە"><i class="fa-regular fa-image"></i></span>' : ''}
      `;

      return `
        <article id="feedbackCard_${item.id}" data-feedback-id="${item.id}" data-view-entity="feedback:${item.id}" class="faq-index-item ${isOpen ? 'is-open' : ''} rounded-2xl overflow-hidden relative group">
          <!-- Compact Index Title Row (Only Number Badge + Title Visible When Collapsed) -->
          <div
            id="feedbackTrigger_${item.id}"
            role="button"
            tabindex="0"
            aria-expanded="${isOpen ? 'true' : 'false'}"
            onclick="toggleFeedbackItem(${item.id})"
            onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleFeedbackItem(${item.id});}"
            class="faq-index-trigger w-full px-3.5 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-3 cursor-pointer select-none text-right"
          >
            <div class="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <span class="faq-num-pill px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-black tracking-wide shrink-0">
                ${escapeHtml(numLabel)}
              </span>
              <h2 class="faq-row-title font-bold text-sm sm:text-[15.5px] text-[#361c0c] leading-snug break-words min-w-0">
                ${escapeHtml(item.title)}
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

          <!-- Collapsible Feedback Body Panel (Hydrated lazily on first open) -->
          <div id="feedbackPanel_${item.id}" data-feedback-hydrated="${isOpen ? '1' : '0'}" class="${isOpen ? '' : 'hidden'} px-3.5 sm:px-5 pb-4 pt-1 border-t border-[#9c784e]/20 space-y-3">
            ${isOpen ? buildFeedbackPanelInnerHtml(item) : ''}
          </div>
        </article>
      `;
    }).join('');
  }

  window.filterFeedbacks = function(q) {
    const clean = toAsciiDigits((q || '').trim().toLowerCase());
    if (!clean) {
      renderFeedbacks(allFeedbacks);
      return;
    }
    const numMap = buildFeedbackNumberMap();
    const filtered = allFeedbacks.filter(item => {
      const n = String(numMap.get(Number(item.id)) || '');
      const t = toAsciiDigits((item.title || '').toLowerCase());
      const c = toAsciiDigits((item.content || '').toLowerCase());
      const a = (item.author || '').toLowerCase();
      return t.includes(clean) || c.includes(clean) || a.includes(clean) || n === clean || (`سەرنجی ${n}`).includes(clean);
    });
    renderFeedbacks(filtered);
  };

  window.reactToFeedback = async function(id) {
    try {
      const res = await fetch(`/api/feedback/${id}/react`, {
        method: 'POST',
        headers: { 'x-client-id': getFeedbackClientId() }
      });
      const data = await res.json();
      if (data && typeof data.likes === 'number') {
        const span = document.getElementById(`feedbackLikes_${id}`);
        if (span) span.innerText = data.likes;
        const item = allFeedbacks.find(f => Number(f.id) === Number(id));
        const isLiked = typeof data.liked === 'boolean' ? data.liked : !Boolean(item && item.user_liked);
        if (item) {
          item.likes = data.likes;
          item.user_liked = isLiked ? 1 : 0;
        }
        const btn = document.getElementById(`btnLikeFeedback_${id}`);
        if (btn) {
          btn.className = getFeedbackLikeBtnClass(isLiked);
          btn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
          btn.title = isLiked ? 'دڵت لێداوە (کلیک بکە بۆ لابردن)' : 'بەدڵمە';
          const icon = btn.querySelector('i');
          if (icon) {
            icon.className = isLiked
              ? 'fa-solid fa-heart text-[12px] text-rose-600 group-hover:scale-125 transition-transform'
              : 'fa-regular fa-heart text-[12px] text-[#785336] group-hover:text-rose-600 group-hover:scale-125 transition-transform';
          }
        }
      }
    } catch (e) {
      console.error('Error liking feedback:', e);
    }
  };

  window.shareFeedback = function(id) {
    const item = allFeedbacks.find(f => Number(f.id) === Number(id));
    if (!item) return;
    const directUrl = `${window.location.origin}/feedback?id=${item.id}`;
    const bodySnippet = item.content ? String(item.content).trim() : '';
    const fullText = `💬 ${item.title}\n\n${bodySnippet}\n\n✍️ ${item.author || 'بەشداربووی خول'}\n🌐 پریاسکەی عەبدی: ${directUrl}`;
    if (typeof window.pryaskaShare === 'function') {
      window.pryaskaShare({
        title: item.title,
        text: `💬 ${item.title}${bodySnippet ? `\n\n${bodySnippet.slice(0, 260)}${bodySnippet.length > 260 ? '...' : ''}` : ''}\n✍️ ${item.author || 'بەشداربووی خول'}`,
        url: directUrl,
        copyText: fullText,
        onCopied: (msg) => showToast(msg || 'ڕاو سەرنجەکە کۆپی کرا 📋')
      });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(fullText).then(() => {
        showToast('ڕاو سەرنجەکە کۆپی کرا 📋');
      }).catch(() => {
        alert(fullText);
      });
    }
  };

  window.setFeedbackAlign = function(scope, align) {
    const safe = normalizeFeedbackAlign(align);
    const isEdit = scope === 'editFeedback';
    const hiddenEl = document.getElementById(isEdit ? 'editFeedbackInputAlign' : 'feedbackInputAlign');
    const textareaEl = document.getElementById(isEdit ? 'editFeedbackInputContent' : 'feedbackInputContent');
    const groupEl = document.getElementById(isEdit ? 'editFeedbackAlignGroup' : 'newFeedbackAlignGroup');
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
  const newFeedbackMedia = typeof window.createPoemMediaController === 'function'
    ? window.createPoemMediaController('newFeedback', 'newFeedbackMediaHost', { uploadUrl: '/api/feedback/upload-media' })
    : noopMedia;
  const editFeedbackMedia = typeof window.createPoemMediaController === 'function'
    ? window.createPoemMediaController('editFeedback', 'editFeedbackMediaHost', { uploadUrl: '/api/feedback/upload-media' })
    : noopMedia;

  window.openEditFeedbackModal = function(id) {
    const item = allFeedbacks.find(f => Number(f.id) === Number(id));
    if (!item) return;
    const modal = document.getElementById('modalEditFeedback');
    if (!modal) return;
    const idEl = document.getElementById('editFeedbackId');
    const titleEl = document.getElementById('editFeedbackInputTitle');
    const contentEl = document.getElementById('editFeedbackInputContent');
    const authorEl = document.getElementById('editFeedbackInputAuthor');
    if (idEl) idEl.value = item.id;
    if (titleEl) titleEl.value = item.title || '';
    if (contentEl) contentEl.value = item.content || '';
    if (authorEl) authorEl.value = item.author || 'بەشداربووی خول';
    window.setFeedbackAlign('editFeedback', item.text_align || 'right');
    editFeedbackMedia.loadExisting(item);
    modal.classList.remove('hidden');
    if (titleEl) setTimeout(() => titleEl.focus(), 80);
  };

  window.closeEditFeedbackModal = function() {
    const modal = document.getElementById('modalEditFeedback');
    if (modal) modal.classList.add('hidden');
    document.getElementById('formEditFeedback')?.reset();
    editFeedbackMedia.reset();
  };

  window.submitEditFeedback = async function(e) {
    if (e) e.preventDefault();
    const id = Number(document.getElementById('editFeedbackId')?.value);
    const title = (document.getElementById('editFeedbackInputTitle')?.value || '').trim();
    const content = (document.getElementById('editFeedbackInputContent')?.value || '').trim();
    const author = (document.getElementById('editFeedbackInputAuthor')?.value || '').trim() || 'بەشداربووی خول';
    const text_align = normalizeFeedbackAlign(document.getElementById('editFeedbackInputAlign')?.value);
    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    if (!token) {
      alert('تکایە سەرەتا بچۆ ژوورەوە');
      return;
    }
    const btn = document.getElementById('btnSaveEditFeedback');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>پاشەکەوتکردن...</span>';
    }
    try {
      const mediaPayload = await editFeedbackMedia.resolvePayload(token);
      if (!id || !title || (!content && !mediaPayload.image_url && !mediaPayload.video_url && !mediaPayload.audio_url)) {
        alert('تکایە ناونیشان و دەق یان میدیایەک (دەنگ/وێنە/ڤیدیۆ) بنووسە یان هەڵبژێرە');
        return;
      }
      const res = await fetch(`/api/feedback/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title, content, author, text_align, ...mediaPayload })
      });
      const data = await res.json();
      if (data.success && data.feedback) {
        const idx = allFeedbacks.findIndex(f => Number(f.id) === id);
        if (idx >= 0) allFeedbacks[idx] = data.feedback;
        closeEditFeedbackModal();
        renderFeedbacks(allFeedbacks);
        showToast('ڕاو سەرنجەکە بە سەرکەوتوویی دەستکاری کرا ✨');
      } else {
        alert(data.error || 'هەڵە لە دەستکاریکردنی پۆست');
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

  window.deleteFeedback = async function(id) {
    if (!confirm('دڵنیایت لە سڕینەوەی ئەم ڕاو سەرنجە؟')) return;
    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    try {
      const res = await fetch(`/api/feedback/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        showToast('ڕاو سەرنجەکە سڕایەوە 🗑️');
        allFeedbacks = allFeedbacks.filter(f => Number(f.id) !== Number(id));
        updateFeedbackCount(allFeedbacks.length);
        renderFeedbacks(allFeedbacks);
      } else {
        alert(data.error || 'نەتوانرا پۆستەکە بسڕدرێتەوە');
      }
    } catch (e) {
      alert('هەڵەیەک ڕوویدا لە پەیوەندی');
    }
  };

  window.openNewFeedbackModal = function() {
    newFeedbackMedia.reset();
    window.setFeedbackAlign('newFeedback', 'right');
    document.getElementById('modalNewFeedback')?.classList.remove('hidden');
    setTimeout(() => document.getElementById('feedbackInputTitle')?.focus(), 100);
  };

  window.closeNewFeedbackModal = function() {
    newFeedbackMedia.reset();
    document.getElementById('modalNewFeedback')?.classList.add('hidden');
  };

  window.submitNewFeedback = async function(e) {
    if (e) e.preventDefault();
    const title = (document.getElementById('feedbackInputTitle')?.value || '').trim();
    const content = (document.getElementById('feedbackInputContent')?.value || '').trim();
    const author = (document.getElementById('feedbackInputAuthor')?.value || '').trim() || 'بەشداربووی خول';
    const text_align = normalizeFeedbackAlign(document.getElementById('feedbackInputAlign')?.value);
    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    if (!token) {
      alert('تکایە سەرەتا بچۆ ژوورەوە');
      return;
    }

    const btn = document.getElementById('btnSubmitFeedback');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>بڵاوکردنەوە...</span>';
    }
    try {
      const mediaPayload = await newFeedbackMedia.resolvePayload(token);
      if (!title || (!content && !mediaPayload.image_url && !mediaPayload.video_url && !mediaPayload.audio_url)) {
        alert('تکایە ناونیشان و دەق یان میدیایەک (دەنگ/وێنە/ڤیدیۆ) بنووسە یان هەڵبژێرە');
        return;
      }
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title, content, author, text_align, ...mediaPayload })
      });
      const data = await res.json();
      if (data.success) {
        showToast('ڕاو سەرنجەکە بە سەرکەوتوویی بڵاوکرایەوە ✨');
        closeNewFeedbackModal();
        document.getElementById('formNewFeedback')?.reset();
        await loadFeedbacks();
      } else {
        alert(data.error || 'هەڵەیەک ڕوویدا لە بڵاوکردنەوە');
      }
    } catch (err) {
      alert(err.message || 'هەڵەیەک ڕوویدا لە پەیوەندی لەگەڵ سێرڤەر');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane text-xs"></i><span>بڵاوکردنەوەی ڕاو سەرنج</span>';
      }
    }
  };

  window.toggleFeedbackDialect = function(e) {
    if (e) e.stopPropagation();
    document.getElementById('dialectDropdownMenu')?.classList.toggle('hidden');
  };

  window.selectFeedbackDialect = function(dKey) {
    currentDialect = dKey;
    localStorage.setItem('pryaska_dialect', dKey);
    document.getElementById('dialectDropdownMenu')?.classList.add('hidden');
    const d = DIALECTS[dKey] || DIALECTS.sorani;
    const label = document.getElementById('currentDialectLabel');
    if (label) label.innerText = d.label;
    const backText = document.getElementById('btnBackToHomeText');
    if (backText) backText.innerText = d.back;
    const title = document.getElementById('feedbackPageTitle');
    if (title) title.innerText = d.title;
    const subtitle = document.getElementById('feedbackPageSubtitle');
    if (subtitle) subtitle.innerText = d.subtitle;
    updateFeedbackCount(allFeedbacks.length);
    if (allFeedbacks.length > 0) renderFeedbacks(allFeedbacks);
  };

  document.addEventListener('click', (e) => {
    const container = document.getElementById('dialectDropdownContainer');
    if (container && !container.contains(e.target)) {
      document.getElementById('dialectDropdownMenu')?.classList.add('hidden');
    }
  });

  try {
    if (typeof io !== 'undefined') {
      const socket = io();
      socket.on('post_views_updated', (payload) => {
        if (payload && payload.type === 'feedback' && payload.entityId) {
          const item = allFeedbacks.find(f => Number(f.id) === Number(payload.entityId));
          if (item && typeof payload.views === 'number') item.views = payload.views;
        }
      });
      socket.on('feedback_liked', (data) => {
        if (data && data.id) {
          const span = document.getElementById(`feedbackLikes_${data.id}`);
          if (span) span.innerText = data.likes;
          const item = allFeedbacks.find(f => Number(f.id) === Number(data.id));
          if (item) item.likes = data.likes;
        }
      });
      socket.on('feedback_created', () => loadFeedbacks());
      socket.on('feedback_updated', (updated) => {
        if (updated && updated.id) {
          const idx = allFeedbacks.findIndex(f => Number(f.id) === Number(updated.id));
          if (idx >= 0) {
            allFeedbacks[idx] = updated;
            renderFeedbacks(allFeedbacks);
          } else {
            loadFeedbacks();
          }
        }
      });
      socket.on('feedback_deleted', (data) => {
        if (data && data.id) {
          allFeedbacks = allFeedbacks.filter(f => Number(f.id) !== Number(data.id));
          renderFeedbacks(allFeedbacks);
          updateFeedbackCount(allFeedbacks.length);
        }
      });
    }
  } catch (e) {
    console.warn('Socket error on feedback page:', e);
  }

  document.addEventListener('DOMContentLoaded', () => {
    selectFeedbackDialect(currentDialect);
    checkUserAuth();
    loadFeedbacks();
  });
})();
