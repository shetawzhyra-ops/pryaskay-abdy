/**
 * Dedicated Poems Page Script — دیوانی شیعرەکانی م. ئازاد
 */

(() => {
  'use strict';

  let allPoems = [];
  let currentUser = null;
  let currentDialect = localStorage.getItem('pryaska_dialect') || 'sorani';

  const DIALECTS = {
    sorani: {
      label: 'شێوەزار: سۆرانی',
      back: 'گەڕانەوە بۆ سەرەکی',
      title: 'پریاسکەی ئەدەبی',
      subtitle: 'هۆنراوە و بەرهەمە ئەدەبی و ڕۆحییەکانی ئازاد عەبدی',
      countSuffix: 'بابەت بڵاوکراوەتەوە',
      authorDefault: ''
    },
    kurmanji: {
      label: 'شێوەزار: کرمانجی',
      back: 'ڤەگەڕیان بۆ سەرەکی',
      title: 'پریاسکەیا ئەدەبی',
      subtitle: 'دیوانا هەلبەست و بەرهەمێن ئەدەبی یێن مامۆستا ئازاد. تو دشێی هەلبەستان بخوینی و دلێ خۆ دەربڕی.',
      countSuffix: 'هەلبەست هاتینە بەلاڤکرن',
      authorDefault: ''
    },
    hawrami: {
      label: 'شێوەزار: هەورامی',
      back: 'گێڵایۆ پەی سەرەکی',
      title: 'پریاسکەی ئەدەبی',
      subtitle: 'دیوانو هۆنیێ و بەرهەمە ئەدەبییەکاو مامۆستا ئازادی. تاوی شێعرەکا بوانیۆ و کاردانەوەو وێت بنیا.',
      countSuffix: 'شێعرێ وەڵاوە کریاینە',
      authorDefault: ''
    }
  };

  // Helper: Escape HTML
  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Toast
  function showToast(msg) {
    const toast = document.getElementById('poemToast');
    const toastText = document.getElementById('poemToastText');
    if (!toast || !toastText) return;
    toastText.innerText = msg;
    toast.classList.remove('hidden');
    clearTimeout(window._poemToastTimer);
    window._poemToastTimer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 3200);
  }

  // Helper: Check if logged-in user is Mamosta Azad or Super Admin Manager
  function isAzadUser(u) {
    if (!u) return false;
    const uname = String(u.username || '').toLowerCase().trim();
    return uname === 'azad' || Number(u.id) === 6;
  }

  function canEditPoem(u) {
    return isAzadUser(u);
  }

  function updatePoemPublisherUI() {
    const allowed = isAzadUser(currentUser);
    const adminBtn = document.getElementById('adminPoemActionContainer');
    const heroBtn = document.getElementById('heroPoemPublishContainer');
    if (adminBtn) adminBtn.classList.toggle('hidden', !allowed);
    if (heroBtn) heroBtn.classList.toggle('hidden', !allowed);
  }

  // Restore cached user immediately
  try {
    const cached = localStorage.getItem('ferga_user');
    if (cached) {
      currentUser = JSON.parse(cached);
    }
  } catch (e) {}

  // Auth check
  async function checkUserAuth() {
    updatePoemPublisherUI();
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
        updatePoemPublisherUI();
        renderPoems(allPoems);
      }
    } catch (e) {
      console.warn('Auth check failed:', e);
    }
  }

  function getPoemClientId() {
    let cid = localStorage.getItem('client_id');
    if (!cid) {
      cid = 'client_' + Math.random().toString(36).substring(2) + Date.now();
      try { localStorage.setItem('client_id', cid); } catch (e) {}
    }
    return cid;
  }

  function getPoemLikeBtnClass(isLiked) {
    return isLiked
      ? 'post-like-btn is-liked px-3.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/55 text-rose-700 font-black ring-1 ring-rose-400/40 transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm group'
      : 'post-like-btn px-3.5 py-1.5 rounded-xl bg-[#fbf7f0]/90 hover:bg-rose-500/10 border border-[#9c784e]/30 hover:border-rose-400/50 text-[#54371f] hover:text-rose-700 font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm group';
  }

  // Load Poems from API
  async function loadPoems() {
    try {
      let data = null;
      if (window.__earlyPoemsPromise) {
        data = await window.__earlyPoemsPromise;
        window.__earlyPoemsPromise = null;
      }
      if (!data) {
        const res = await fetch('/api/poems', {
          headers: { 'x-client-id': getPoemClientId() }
        });
        data = await res.json();
      }
      if (data && data.success && Array.isArray(data.poems)) {
        allPoems = data.poems;
        updatePoemsCount(allPoems.length);
        renderPoems(allPoems);
      }
    } catch (err) {
      console.error('Error loading poems:', err);
      const container = document.getElementById('poemsFeed');
      if (container) {
        container.innerHTML = `
          <div class="glass-card p-8 rounded-3xl text-center text-rose-500 font-bold text-sm">
            هەڵەیەک ڕوویدا لە بارکردنی شیعرەکان. تکایە دواتر تاقی بکەرەوە.
          </div>
        `;
      }
    }
  }

  function updatePoemsCount(count) {
    const textEl = document.getElementById('poemsCountText');
    if (textEl) {
      const d = DIALECTS[currentDialect] || DIALECTS.sorani;
      if (count === 1) {
        textEl.innerText = (currentDialect === 'sorani') ? 'یەک بابەت بڵاوکراوەتەوە' : `1 ${d.countSuffix}`;
      } else {
        textEl.innerText = `${count} ${d.countSuffix}`;
      }
    }
  }

  // Render Poems Cards
  function renderPoems(list) {
    const container = document.getElementById('poemsFeed');
    if (!container) return;

    if (!list || list.length === 0) {
      container.innerHTML = `
        <div class="glass-card p-12 text-center text-[#54371f] rounded-3xl space-y-3">
          <i class="fa-solid fa-feather-pointed text-3xl text-amber-500/50 block"></i>
          <p class="font-bold text-sm">هیچ شیعرێک نەدۆزرایەوە</p>
        </div>
      `;
      return;
    }

    const isAzad = isAzadUser(currentUser);
    const canEdit = canEditPoem(currentUser);

    container.innerHTML = list.map(poem => {
      const d = new Date(poem.created_at || Date.now());
      const dateStr = d.toLocaleDateString('ckb-IQ', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });

      const editBtn = canEdit ? `
        <button
          type="button"
          onclick="openEditPoemModal(${poem.id})"
          class="text-[#785336] hover:text-[#b45309] p-1.5 rounded-lg transition-colors cursor-pointer"
          title="دەستکاریکردنی نوسین"
        >
          <i class="fa-solid fa-pen-to-square text-xs"></i>
        </button>
      ` : '';

      const deleteBtn = isAzad ? `
        <button
          type="button"
          onclick="deletePoem(${poem.id})"
          class="text-[#785336] hover:text-rose-700 p-1.5 rounded-lg transition-colors cursor-pointer"
          title="سڕینەوەی پۆست"
        >
          <i class="fa-solid fa-trash-can text-xs"></i>
        </button>
      ` : '';

      const mediaHtml = renderPoemMediaHtml(poem);
      const hasContent = Boolean(poem.content && String(poem.content).trim());
      const safeAlign = normalizePoemAlign(poem.text_align);
      const alignClass = safeAlign === 'right' ? 'text-right' : (safeAlign === 'left' ? 'text-left' : 'text-center');
      const formattedPoemHtml = typeof window.formatSacredPostHtml === 'function'
        ? window.formatSacredPostHtml(String(poem.content).trim())
        : escapeHtml(String(poem.content).trim());
      const contentHtml = hasContent ? `
          <!-- Poem Verses Body -->
          <div class="my-4 p-5 sm:p-7 rounded-2xl bg-[#fbf7f0]/90 border border-[#9c784e]/25 shadow-inner">
            <div style="text-align: ${safeAlign};" class="poem-verse-text ${alignClass} font-serif text-base sm:text-lg md:text-xl text-[#361c0c] leading-[2.3] sm:leading-[2.5] whitespace-pre-line select-text font-medium tracking-wide">${formattedPoemHtml}</div>
          </div>` : '';

      return `
        <article data-view-entity="poem:${poem.id}" class="glass-card rounded-3xl p-5 sm:p-8 border border-[#9c784e]/35 shadow-xl hover:shadow-2xl hover:border-amber-600/50 transition-all duration-300 relative overflow-hidden group">
          <!-- Card Header -->
          <div class="flex items-center justify-between gap-3 pb-3.5 mb-4 border-b border-[#9c784e]/25">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-amber-500 to-amber-700 shadow-sm shrink-0"></span>
              <h2 class="text-lg sm:text-xl font-bold text-[#361c0c] tracking-tight truncate">
                ${escapeHtml(poem.title)}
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
          <div class="pt-3 border-t border-[#9c784e]/25 flex items-center justify-end gap-3 flex-wrap text-xs">

            <!-- Actions: Views, Share & Like -->
            <div class="flex items-center gap-2 flex-wrap">
              <span
                class="px-3 py-1.5 rounded-xl bg-[#fbf7f0]/90 border border-[#9c784e]/30 text-[#54371f] font-bold flex items-center gap-1.5 shadow-sm"
                title="ژمارەی بینەرانی ڕاستەقینە"
              >
                <i class="fa-regular fa-eye text-[11px] text-[#b45309]"></i>
                <span data-view-count="poem:${poem.id}" class="font-latin text-xs">${poem.views || 0}</span>
                <span>بینەر</span>
              </span>

              <button 
                onclick="sharePoem(${poem.id})" 
                class="px-3.5 py-1.5 rounded-xl bg-[#e4d4bd]/85 hover:bg-[#d9c4a6] border border-[#9c784e]/30 text-[#361c0c] font-bold transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="هاوبەشکردن یان لەبەرگرتنەوەی شیعرەکە"
              >
                <i class="fa-solid fa-share-nodes text-[11px] text-[#b45309]"></i>
                <span>هاوبەشکردن</span>
              </button>

              <button 
                onclick="reactToPoem(${poem.id})" 
                id="btnLikePoem_${poem.id}"
                aria-pressed="${poem.user_liked ? 'true' : 'false'}"
                class="${getPoemLikeBtnClass(Boolean(poem.user_liked))}"
                title="${poem.user_liked ? 'دڵت لێداوە (کلیک بکە بۆ لابردن)' : 'بەدڵمە'}"
              >
                <i class="${poem.user_liked ? 'fa-solid fa-heart text-rose-600' : 'fa-regular fa-heart text-[#785336] group-hover:text-rose-600'} text-[12px] group-hover:scale-125 transition-transform"></i>
                <span id="poemLikes_${poem.id}" class="font-latin text-xs">${poem.likes || 0}</span>
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  // Filter poems by search query
  window.filterPoems = function(q) {
    const clean = (q || '').trim().toLowerCase();
    if (!clean) {
      renderPoems(allPoems);
      return;
    }
    const filtered = allPoems.filter(p => {
      const t = (p.title || '').toLowerCase();
      const c = (p.content || '').toLowerCase();
      const a = (p.author || '').toLowerCase();
      return t.includes(clean) || c.includes(clean) || a.includes(clean);
    });
    renderPoems(filtered);
  };

  // Like Poem
  window.reactToPoem = async function(id) {
    try {
      const res = await fetch(`/api/poems/${id}/react`, {
        method: 'POST',
        headers: { 'x-client-id': getPoemClientId() }
      });
      const data = await res.json();
      if (data && typeof data.likes === 'number') {
        const span = document.getElementById(`poemLikes_${id}`);
        if (span) span.innerText = data.likes;
        const poem = allPoems.find(p => Number(p.id) === Number(id));
        const isLiked = typeof data.liked === 'boolean' ? data.liked : !Boolean(poem && poem.user_liked);
        if (poem) {
          poem.likes = data.likes;
          poem.user_liked = isLiked ? 1 : 0;
        }
        const btn = document.getElementById(`btnLikePoem_${id}`);
        if (btn) {
          btn.className = getPoemLikeBtnClass(isLiked);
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
      console.error('Error liking poem:', e);
    }
  };

  // Share Poem
  window.sharePoem = function(id) {
    const poem = allPoems.find(p => Number(p.id) === Number(id));
    if (!poem) return;
    const directUrl = `${window.location.origin}/poems?id=${poem.id}`;
    const bodySnippet = poem.content ? String(poem.content).trim() : '';
    const fullText = `📜 ${poem.title}\n\n${bodySnippet}\n\n✍️ ${poem.author || 'م. ئازاد'}\n🌐 پریاسکەی عەبدی: ${directUrl}`;
    if (typeof window.pryaskaShare === 'function') {
      window.pryaskaShare({
        title: poem.title,
        text: `📜 ${poem.title}${bodySnippet ? `\n\n${bodySnippet.slice(0, 260)}${bodySnippet.length > 260 ? '...' : ''}` : ''}\n✍️ ${poem.author || 'م. ئازاد'}`,
        url: directUrl,
        copyText: fullText,
        onCopied: (msg) => showToast(msg || 'دەقی شیعرەکە کۆپی کرا بۆ کلیپبۆرد 📋')
      });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(fullText).then(() => {
        showToast('دەقی شیعرەکە کۆپی کرا بۆ کلیپبۆرد 📋');
      }).catch(() => {
        alert(fullText);
      });
    }
  };

  function normalizePoemAlign(val) {
    const s = String(val || '').toLowerCase().trim();
    return (s === 'right' || s === 'left' || s === 'center') ? s : 'center';
  }

  window.setPoemAlign = function(scope, align) {
    const safe = normalizePoemAlign(align);
    const isEdit = scope === 'editPoem';
    const hiddenEl = document.getElementById(isEdit ? 'editPoemInputAlign' : 'poemInputAlign');
    const textareaEl = document.getElementById(isEdit ? 'editPoemInputContent' : 'poemInputContent');
    const groupEl = document.getElementById(isEdit ? 'editPoemAlignGroup' : 'newPoemAlignGroup');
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

  // Reusable Poem Media Helpers & Upload Controller (shared via /js/poem-media.js)
  const renderPoemMediaHtml = window.renderPoemMediaHtml || (() => '');
  const noopMedia = { reset() {}, loadExisting() {}, async resolvePayload() { return {}; } };
  const newPoemMedia = typeof window.createPoemMediaController === 'function'
    ? window.createPoemMediaController('newPoem', 'newPoemMediaHost')
    : noopMedia;
  const editPoemMedia = typeof window.createPoemMediaController === 'function'
    ? window.createPoemMediaController('editPoem', 'editPoemMediaHost')
    : noopMedia;

  // Edit Poem Modal
  window.openEditPoemModal = function(id) {
    const poem = allPoems.find(p => Number(p.id) === Number(id));
    if (!poem) return;
    const modal = document.getElementById('modalEditPoem');
    if (!modal) return;
    const idEl = document.getElementById('editPoemId');
    const titleEl = document.getElementById('editPoemInputTitle');
    const contentEl = document.getElementById('editPoemInputContent');
    const authorEl = document.getElementById('editPoemInputAuthor');
    if (idEl) idEl.value = poem.id;
    if (titleEl) titleEl.value = poem.title || '';
    if (contentEl) contentEl.value = poem.content || '';
    if (authorEl) authorEl.value = poem.author || 'م. ئازاد';
    window.setPoemAlign('editPoem', poem.text_align || 'center');
    editPoemMedia.loadExisting(poem);
    modal.classList.remove('hidden');
    if (titleEl) setTimeout(() => titleEl.focus(), 80);
  };

  window.closeEditPoemModal = function() {
    const modal = document.getElementById('modalEditPoem');
    if (modal) modal.classList.add('hidden');
    document.getElementById('formEditPoem')?.reset();
    editPoemMedia.reset();
  };

  window.submitEditPoem = async function(e) {
    if (e) e.preventDefault();
    const id = Number(document.getElementById('editPoemId')?.value);
    const title = (document.getElementById('editPoemInputTitle')?.value || '').trim();
    const content = (document.getElementById('editPoemInputContent')?.value || '').trim();
    const author = (document.getElementById('editPoemInputAuthor')?.value || '').trim() || 'م. ئازاد';
    const text_align = normalizePoemAlign(document.getElementById('editPoemInputAlign')?.value);
    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    if (!token) {
      alert('تکایە سەرەتا بچۆ ژوورەوە');
      return;
    }
    const btn = document.getElementById('btnSaveEditPoem');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>پاشەکەوتکردن...</span>';
    }
    try {
      const mediaPayload = await editPoemMedia.resolvePayload(token);
      if (!id || !title || (!content && !mediaPayload.image_url && !mediaPayload.video_url && !mediaPayload.audio_url)) {
        alert('تکایە ناونیشان و دەق یان میدیایەک (دەنگ/وێنە/ڤیدیۆ) بنووسە یان هەڵبژێرە');
        return;
      }
      const res = await fetch(`/api/poems/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title, content, author, text_align, ...mediaPayload })
      });
      const data = await res.json();
      if (data.success && data.poem) {
        const idx = allPoems.findIndex(p => Number(p.id) === id);
        if (idx >= 0) allPoems[idx] = data.poem;
        closeEditPoemModal();
        renderPoems(allPoems);
        showToast('شیعرەکە بە سەرکەوتوویی دەستکاری کرا ✨');
      } else {
        alert(data.error || 'هەڵە لە دەستکاریکردنی شیعر');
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

  // Delete Poem
  window.deletePoem = async function(id) {
    if (!confirm('دڵنیایت لە سڕینەوەی ئەم شیعرە لە دیوانی م. ئازاد؟')) return;
    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    try {
      const res = await fetch(`/api/poems/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        showToast('شیعرەکە بە سەرکەوتوویی سڕایەوە 🗑️');
        allPoems = allPoems.filter(p => p.id !== id);
        updatePoemsCount(allPoems.length);
        renderPoems(allPoems);
      } else {
        alert(data.error || 'نەتوانرا شیعرەکە بسڕدرێتەوە');
      }
    } catch (e) {
      alert('هەڵەیەک ڕوویدا لە پەیوەندی');
    }
  };

  // Add Poem Modal
  window.openNewPoemModal = function() {
    newPoemMedia.reset();
    window.setPoemAlign('newPoem', 'center');
    const m = document.getElementById('modalNewPoem');
    if (m) m.classList.remove('hidden');
    const input = document.getElementById('poemInputTitle');
    if (input) setTimeout(() => input.focus(), 100);
  };

  window.closeNewPoemModal = function() {
    newPoemMedia.reset();
    const m = document.getElementById('modalNewPoem');
    if (m) m.classList.add('hidden');
  };

  window.submitNewPoem = async function(e) {
    if (e) e.preventDefault();
    const title = (document.getElementById('poemInputTitle')?.value || '').trim();
    const content = (document.getElementById('poemInputContent')?.value || '').trim();
    const author = (document.getElementById('poemInputAuthor')?.value || '').trim() || 'م. ئازاد';
    const text_align = normalizePoemAlign(document.getElementById('poemInputAlign')?.value);

    const token = localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token');
    if (!token) {
      alert('تکایە سەرەتا بە هەژماری مامۆستا ئازاد بچۆ ژوورەوە');
      return;
    }

    const btn = document.getElementById('btnSubmitPoem');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>بڵاوکردنەوە...</span>';
    }

    try {
      const mediaPayload = await newPoemMedia.resolvePayload(token);
      if (!title || (!content && !mediaPayload.image_url && !mediaPayload.video_url && !mediaPayload.audio_url)) {
        alert('تکایە ناونیشان و دەق یان میدیایەک (دەنگ/وێنە/ڤیدیۆ) بنووسە یان هەڵبژێرە');
        return;
      }

      const res = await fetch('/api/poems', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title, content, author, text_align, ...mediaPayload })
      });
      const data = await res.json();
      if (data.success) {
        showToast('شیعرەکە بە سەرکەوتوویی بڵاوکرایەوە ✨');
        closeNewPoemModal();
        document.getElementById('formNewPoem')?.reset();
        await loadPoems();
      } else {
        alert(data.error || 'هەڵەیەک ڕوویدا لە بڵاوکردنەوەی شیعر');
      }
    } catch (err) {
      alert(err.message || 'هەڵەیەک ڕوویدا لە پەیوەندی لەگەڵ سێرڤەر');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane text-xs"></i><span>بڵاوکردنەوەی شیعر</span>';
      }
    }
  };

  // Dialect Switching
  window.togglePoemDialect = function(e) {
    if (e) e.stopPropagation();
    const m = document.getElementById('dialectDropdownMenu');
    if (m) m.classList.toggle('hidden');
  };

  window.selectPoemDialect = function(dKey) {
    currentDialect = dKey;
    localStorage.setItem('pryaska_dialect', dKey);
    const m = document.getElementById('dialectDropdownMenu');
    if (m) m.classList.add('hidden');

    const d = DIALECTS[dKey] || DIALECTS.sorani;
    const label = document.getElementById('currentDialectLabel');
    if (label) label.innerText = d.label;
    const backText = document.getElementById('btnBackToHomeText');
    if (backText) backText.innerText = d.back;
    const title = document.getElementById('poemsPageTitle');
    if (title) title.innerText = d.title;
    const subtitle = document.getElementById('poemsPageSubtitle');
    if (subtitle) subtitle.innerText = d.subtitle;

    updatePoemsCount(allPoems.length);
  };

  document.addEventListener('click', (e) => {
    const container = document.getElementById('dialectDropdownContainer');
    if (container && !container.contains(e.target)) {
      document.getElementById('dialectDropdownMenu')?.classList.add('hidden');
    }
  });

  // Real-time socket updates
  try {
    if (typeof io !== 'undefined') {
      const socket = io();
      socket.on('poem_liked', (data) => {
        if (data && data.id) {
          const span = document.getElementById(`poemLikes_${data.id}`);
          if (span) span.innerText = data.likes;
          const poem = allPoems.find(p => p.id === data.id);
          if (poem) poem.likes = data.likes;
        }
      });
      socket.on('new_poem_published', () => {
        loadPoems();
      });
      socket.on('poem_updated', (updated) => {
        if (updated && updated.id) {
          const idx = allPoems.findIndex(p => Number(p.id) === Number(updated.id));
          if (idx >= 0) {
            allPoems[idx] = updated;
            renderPoems(allPoems);
          } else {
            loadPoems();
          }
        }
      });
      socket.on('poem_deleted', (data) => {
        if (data && data.id) {
          allPoems = allPoems.filter(p => p.id !== data.id);
          renderPoems(allPoems);
          updatePoemsCount(allPoems.length);
        }
      });
    }
  } catch (e) {
    console.warn('Socket error on poems page:', e);
  }

  // Initialize
  document.addEventListener('DOMContentLoaded', () => {
    selectPoemDialect(currentDialect);
    checkUserAuth();
    loadPoems();
  });

})();
