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

  const DIALECTS = {
    sorani: {
      label: 'شێوەزار: سۆرانی',
      back: 'گەڕانەوە بۆ سەرەکی',
      title: 'وەڵامی پرسیارە باوەکان',
      subtitle: 'وەڵامی ڕوون و زانستی بۆ گرنگترین پرسیارە دووبارەبووەکان دەربارەی تەعبیری خەون، شەرع و ڕێنماییەکانی پریاسکەی عەبدی.',
      countSuffix: 'بابەت بڵاوکراوەتەوە'
    },
    kurmanji: {
      label: 'شێوەزار: کرمانجی',
      back: 'ڤەگەڕیان بۆ سەرەکی',
      title: 'بەرسڤێن پرسیارێن بەربەلاڤ',
      subtitle: 'بەرسڤێن زانستی و شەرعی بۆ گرنگترین پرسیارێن دووبارەبووی ل دۆر تەعبیرا خەونان و ڕێنمایێن پریاسکەیا عەبدی.',
      countSuffix: 'بابەت هاتینە بەلاڤکرن'
    },
    hawrami: {
      label: 'شێوەزار: هەورامی',
      back: 'گێڵایۆ پەی سەرەکی',
      title: 'جەوابوو پەرسە باوەکا',
      subtitle: 'جەوابی زانستی و ڕۆشن پەی گرنگتەرین پەرسە دووبارەبییەکا دەربارەو تەعبیرو خەونی و ڕێنماییەکاو پریاسکەو عەبدی.',
      countSuffix: 'بابەتێ وەڵاوە کریاینە'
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
    const uname = (u.username || '').toLowerCase().trim();
    const fname = (u.full_name || '').trim();
    const role = (u.role || '').toLowerCase().trim();
    return (
      role === 'teacher' ||
      role === 'admin' ||
      role === 'super_admin' ||
      uname === 'azad' ||
      uname === 'hemntjabar' ||
      uname === 'hemn' ||
      uname === 'admin' ||
      Number(u.id) === 1 ||
      Number(u.id) === 3 ||
      Number(u.id) === 6 ||
      fname.includes('ئازاد')
    );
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

  async function loadFaqs() {
    try {
      const res = await fetch('/api/faq');
      const data = await res.json();
      if (data.success && Array.isArray(data.faqs)) {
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

  function renderFaqs(list) {
    const container = document.getElementById('faqFeed');
    if (!container) return;

    if (!list || list.length === 0) {
      container.innerHTML = `
        <div class="glass-card p-12 text-center text-[#54371f] rounded-3xl space-y-3">
          <i class="fa-solid fa-circle-question text-3xl text-amber-500/60 block"></i>
          <p class="font-bold text-sm">هێشتا هیچ وەڵامێک لە پرسیارە باوەکاندا بڵاونەکراوەتەوە</p>
        </div>
      `;
      return;
    }

    const canManage = canManageFaq(currentUser);

    container.innerHTML = list.map(faq => {
      const d = new Date(faq.created_at || Date.now());
      const dateStr = d.toLocaleDateString('ckb-IQ', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });

      const editBtn = canManage ? `
        <button
          type="button"
          onclick="openEditFaqModal(${faq.id})"
          class="text-[#785336] hover:text-[#b45309] p-1.5 rounded-lg transition-colors cursor-pointer"
          title="دەستکاریکردنی وەڵام"
        >
          <i class="fa-solid fa-pen-to-square text-xs"></i>
        </button>
      ` : '';

      const deleteBtn = canManage ? `
        <button
          type="button"
          onclick="deleteFaq(${faq.id})"
          class="text-[#785336] hover:text-rose-700 p-1.5 rounded-lg transition-colors cursor-pointer"
          title="سڕینەوەی پۆست"
        >
          <i class="fa-solid fa-trash-can text-xs"></i>
        </button>
      ` : '';

      const mediaHtml = renderFaqMediaHtml(faq);
      const hasContent = Boolean(faq.content && String(faq.content).trim());
      const safeAlign = normalizeFaqAlign(faq.text_align);
      const alignClass = safeAlign === 'center' ? 'text-center' : (safeAlign === 'left' ? 'text-left' : 'text-right');
      const contentHtml = hasContent ? `
          <div class="my-4 p-5 sm:p-6 rounded-2xl bg-[#fbf7f0]/90 border border-[#9c784e]/25 shadow-inner">
            <div style="text-align: ${safeAlign};" class="faq-body-text ${alignClass} font-serif text-base sm:text-lg text-[#361c0c] leading-[2.1] whitespace-pre-line select-text font-medium">${escapeHtml(String(faq.content).trim())}</div>
          </div>` : '';

      return `
        <article id="faqCard_${faq.id}" data-faq-id="${faq.id}" data-view-entity="faq:${faq.id}" class="glass-card rounded-3xl p-5 sm:p-8 border border-[#9c784e]/35 shadow-xl hover:shadow-2xl hover:border-amber-600/50 transition-all duration-300 relative overflow-hidden group">
          <!-- Card Header -->
          <div class="flex items-start justify-between gap-3 pb-3.5 mb-4 border-b border-[#9c784e]/25">
            <div class="flex items-start gap-2.5 min-w-0">
              <span class="w-7 h-7 rounded-xl bg-amber-500/15 border border-amber-600/30 text-[#b45309] flex items-center justify-center text-xs shrink-0 mt-0.5">
                <i class="fa-solid fa-question"></i>
              </span>
              <div class="min-w-0">
                <h2 class="text-lg sm:text-xl font-bold text-[#361c0c] tracking-tight leading-snug">
                  ${escapeHtml(faq.title)}
                </h2>
                ${faq.author ? `<span class="text-[11px] font-bold text-[#78350f] inline-flex items-center gap-1 mt-1"><i class="fa-solid fa-user-check text-[10px] text-[#b45309]"></i> ${escapeHtml(faq.author)}</span>` : ''}
              </div>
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

          <!-- Card Footer: Views, Share & Like (Comments intentionally disabled) -->
          <div class="pt-3 border-t border-[#9c784e]/25 flex items-center justify-end gap-3 flex-wrap text-xs">
            <div class="flex items-center gap-2 flex-wrap">
              <span
                class="px-3 py-1.5 rounded-xl bg-[#fbf7f0]/90 border border-[#9c784e]/30 text-[#54371f] font-bold flex items-center gap-1.5 shadow-sm"
                title="ژمارەی بینەرانی ڕاستەقینە"
              >
                <i class="fa-regular fa-eye text-[11px] text-[#b45309]"></i>
                <span data-view-count="faq:${faq.id}" class="font-latin text-xs">${faq.views || 0}</span>
                <span>بینەر</span>
              </span>

              <button
                onclick="shareFaq(${faq.id})"
                class="px-3.5 py-1.5 rounded-xl bg-[#e4d4bd]/85 hover:bg-[#d9c4a6] border border-[#9c784e]/30 text-[#361c0c] font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="هاوبەشکردن یان لەبەرگرتنەوەی وەڵامەکە"
              >
                <i class="fa-solid fa-share-nodes text-[11px] text-[#b45309]"></i>
                <span>هاوبەشکردن</span>
              </button>

              <button
                onclick="reactToFaq(${faq.id})"
                id="btnLikeFaq_${faq.id}"
                class="px-3.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm group"
                title="بەدڵمە"
              >
                <i class="fa-solid fa-heart text-[12px] group-hover:scale-125 transition-transform text-rose-600"></i>
                <span id="faqLikes_${faq.id}" class="font-latin text-xs">${faq.likes || 0}</span>
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  window.filterFaqs = function(q) {
    const clean = (q || '').trim().toLowerCase();
    if (!clean) {
      renderFaqs(allFaqs);
      return;
    }
    const filtered = allFaqs.filter(f => {
      const t = (f.title || '').toLowerCase();
      const c = (f.content || '').toLowerCase();
      const a = (f.author || '').toLowerCase();
      return t.includes(clean) || c.includes(clean) || a.includes(clean);
    });
    renderFaqs(filtered);
  };

  window.reactToFaq = async function(id) {
    try {
      const clientId = localStorage.getItem('client_id') || ('client_' + Math.random().toString(36).substring(2));
      localStorage.setItem('client_id', clientId);
      const res = await fetch(`/api/faq/${id}/react`, {
        method: 'POST',
        headers: { 'x-client-id': clientId }
      });
      const data = await res.json();
      if (data && typeof data.likes === 'number') {
        const span = document.getElementById(`faqLikes_${id}`);
        if (span) span.innerText = data.likes;
        const faq = allFaqs.find(f => Number(f.id) === Number(id));
        if (faq) faq.likes = data.likes;
      }
    } catch (e) {
      console.error('Error liking FAQ:', e);
    }
  };

  window.shareFaq = function(id) {
    const faq = allFaqs.find(f => Number(f.id) === Number(id));
    if (!faq) return;
    const directUrl = `${window.location.origin}/faq?id=${faq.id}`;
    const bodyPart = faq.content ? `\n\n${faq.content}` : '';
    const shareText = `❓ ${faq.title}${bodyPart}\n\n✍️ ${faq.author || 'م. ئازاد'}\n🌐 پریاسکەی عەبدی: ${directUrl}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareText).then(() => {
        showToast('دەق و لینکی وەڵامەکە کۆپی کرا بۆ کلیپبۆرد 📋');
      }).catch(() => {
        alert(shareText);
      });
    } else {
      alert(shareText);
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

  document.addEventListener('DOMContentLoaded', () => {
    selectFaqDialect(currentDialect);
    checkUserAuth();
    loadFaqs();
  });
})();
