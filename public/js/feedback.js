/**
 * Dedicated Course Feedback Page Script — ڕاو سەرنجی بەشداربوانی خولەکانی زانستی تەعبیر
 * Full rich post capabilities (text alignment, audio/image/video media, search, share, views, likes, dialects).
 */

(() => {
  'use strict';

  let allFeedbacks = [];
  let currentUser = null;
  let currentDialect = localStorage.getItem('pryaska_dialect') || 'sorani';

  const DIALECTS = {
    sorani: {
      label: 'شێوەزار: سۆرانی',
      back: 'گەڕانەوە بۆ سەرەکی',
      title: 'ڕاو سەرنجی بەشداربوانی خولەکانی زانستی تەعبیر',
      subtitle: 'ئەزموون، یاداشت و ڕاو سەرنجی خوێندکاران و بەشداربوانی خولەکانی زانستی تەعبیری خەون لە پلاتفۆرمی پریاسکەی عەبدی.',
      countSuffix: 'بابەت بڵاوکراوەتەوە'
    },
    kurmanji: {
      label: 'شێوەزار: کرمانجی',
      back: 'ڤەگەڕیان بۆ سەرەکی',
      title: 'ڕا و بۆچوونا بەشداربوویێن خولێن زانستێ تەعبیرێ',
      subtitle: 'ئەزموون و ڕا و بۆچوونا بەشداربوویێن خولێن زانستێ تەعبیرا خەونان ل پلاتفۆرما پریاسکەیا عەبدی.',
      countSuffix: 'بابەت هاتینە بەلاڤکرن'
    },
    hawrami: {
      label: 'شێوەزار: هەورامی',
      back: 'گێڵایۆ پەی سەرەکی',
      title: 'ڕا و سەرنجوو بەشداربیاو خولەکاو زانستوو تەعبیری',
      subtitle: 'ئەزموون و ڕا و سەرنجوو بەشداربیاو خولەکاو زانستوو تەعبیروو خەونی جە پلاتفۆرموو پریاسکەو عەبدی.',
      countSuffix: 'بابەتێ وەڵاوە کریاینێ'
    }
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

  function renderFeedbacks(list) {
    const container = document.getElementById('feedbackFeed');
    if (!container) return;

    if (!list || list.length === 0) {
      container.innerHTML = `
        <div class="glass-card p-12 text-center text-[#54371f] rounded-3xl space-y-3">
          <i class="fa-solid fa-comments text-3xl text-amber-500/60 block"></i>
          <p class="font-bold text-sm">هیچ ڕاو سەرنجێک نەدۆزرایەوە</p>
        </div>
      `;
      return;
    }

    const isAzad = isAzadUser(currentUser);

    container.innerHTML = list.map(item => {
      const d = new Date(item.created_at || Date.now());
      const dateStr = d.toLocaleDateString('ckb-IQ', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });

      const editBtn = isAzad ? `
        <button
          type="button"
          onclick="openEditFeedbackModal(${item.id})"
          class="text-[#785336] hover:text-[#b45309] p-1.5 rounded-lg transition-colors cursor-pointer"
          title="دەستکاریکردنی نووسین"
        >
          <i class="fa-solid fa-pen-to-square text-xs"></i>
        </button>
      ` : '';

      const deleteBtn = isAzad ? `
        <button
          type="button"
          onclick="deleteFeedback(${item.id})"
          class="text-[#785336] hover:text-rose-700 p-1.5 rounded-lg transition-colors cursor-pointer"
          title="سڕینەوەی پۆست"
        >
          <i class="fa-solid fa-trash-can text-xs"></i>
        </button>
      ` : '';

      const mediaHtml = renderFeedbackMediaHtml(item);
      const hasContent = Boolean(item.content && String(item.content).trim());
      const safeAlign = normalizeFeedbackAlign(item.text_align);
      const alignClass = safeAlign === 'center' ? 'text-center' : (safeAlign === 'left' ? 'text-left' : 'text-right');
      const formattedBodyHtml = hasContent
        ? (typeof window.formatSacredPostHtml === 'function'
            ? window.formatSacredPostHtml(String(item.content).trim())
            : escapeHtml(String(item.content).trim()))
        : '';
      const contentHtml = hasContent ? `
        <div class="my-4 p-5 sm:p-6 rounded-2xl bg-[#fbf7f0]/90 border border-[#9c784e]/25 shadow-inner">
          <div style="text-align: ${safeAlign};" class="feedback-body-text ${alignClass} font-serif text-base sm:text-lg text-[#361c0c] leading-[2.15] whitespace-pre-line select-text font-medium">${formattedBodyHtml}</div>
        </div>` : '';

      return `
        <article id="feedbackCard_${item.id}" data-view-entity="feedback:${item.id}" class="glass-card rounded-3xl p-5 sm:p-8 border border-[#9c784e]/35 shadow-xl hover:shadow-2xl hover:border-amber-600/50 transition-all duration-300 relative overflow-hidden group">
          <!-- Card Header -->
          <div class="flex items-center justify-between gap-3 pb-3.5 mb-4 border-b border-[#9c784e]/25">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-amber-500 to-amber-700 shadow-sm shrink-0"></span>
              <h2 class="text-lg sm:text-xl font-bold text-[#361c0c] tracking-tight truncate">
                ${escapeHtml(item.title)}
              </h2>
            </div>
            <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <span class="text-[11px] text-[#785336] font-bold flex items-center gap-1">
                <i class="fa-regular fa-calendar-days text-[10px] text-[#b45309]"></i>
                <span>${dateStr}</span>
              </span>
              ${editBtn}
              ${deleteBtn}
            </div>
          </div>

          ${contentHtml}
          ${mediaHtml}

          <!-- Card Footer -->
          <div class="pt-3 border-t border-[#9c784e]/25 flex items-center justify-between gap-3 flex-wrap text-xs">
            <span class="inline-flex items-center gap-1.5 text-[11px] text-[#78350f] font-bold">
              <i class="fa-solid fa-user-check text-[10px] text-[#b45309]"></i>
              <span>${escapeHtml(item.author || 'بەشداربووی خول')}</span>
            </span>

            <div class="flex items-center gap-2 flex-wrap">
              <span
                class="px-3 py-1.5 rounded-xl bg-[#fbf7f0]/90 border border-[#9c784e]/30 text-[#54371f] font-bold flex items-center gap-1.5 shadow-sm"
                title="ژمارەی بینەرانی ڕاستەقینە"
              >
                <i class="fa-regular fa-eye text-[11px] text-[#b45309]"></i>
                <span data-view-count="feedback:${item.id}" class="font-latin text-xs">${item.views || 0}</span>
                <span>بینەر</span>
              </span>

              <button
                type="button"
                onclick="shareFeedback(${item.id})"
                class="px-3.5 py-1.5 rounded-xl bg-[#e4d4bd]/85 hover:bg-[#d9c4a6] border border-[#9c784e]/30 text-[#361c0c] font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm"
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
        </article>
      `;
    }).join('');
  }

  window.filterFeedbacks = function(q) {
    const clean = (q || '').trim().toLowerCase();
    if (!clean) {
      renderFeedbacks(allFeedbacks);
      return;
    }
    const filtered = allFeedbacks.filter(item => {
      const t = (item.title || '').toLowerCase();
      const c = (item.content || '').toLowerCase();
      const a = (item.author || '').toLowerCase();
      return t.includes(clean) || c.includes(clean) || a.includes(clean);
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
