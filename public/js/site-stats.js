/**
 * Real-Time Site Visitor Statistics Bar (ئێستا · ئەمڕۆ · سەردانی گشتی)
 * Harmonized with Pryaska Parchment Light & Emerald-Gold Dark Themes.
 */
(function () {
  'use strict';

  if (window.__pryaskaSiteStatsInit) return;
  window.__pryaskaSiteStatsInit = true;

  const HEARTBEAT_MS = 45000;
  const TAB_ID = 'tab_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const NUM_FMT = new Intl.NumberFormat('en-US');

  let heartbeatTimer = null;
  let lastStats = { online: 0, today: 0, total: 0 };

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
    } catch (e) {
      cid = TAB_ID;
    }
    return cid;
  }

  function getAuthToken() {
    try {
      return localStorage.getItem('ferga_token') || localStorage.getItem('seereen_token') || '';
    } catch (e) {
      return '';
    }
  }

  function ensureStyles() {
    if (document.getElementById('pryaskaSiteStatsStyle')) return;
    const style = document.createElement('style');
    style.id = 'pryaskaSiteStatsStyle';
    style.textContent = `
      .pryaska-site-stats-row {
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        margin-top: 0.75rem;
        padding-top: 0.65rem;
        border-top: 1px dashed rgba(156, 120, 78, 0.24);
      }
      html.dark .pryaska-site-stats-row,
      body.dark-theme .pryaska-site-stats-row {
        border-top-color: rgba(245, 158, 11, 0.2);
      }
      .pryaska-site-stats-pill {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.4rem 0.55rem;
        padding: 0.42rem 0.95rem;
        border-radius: 9999px;
        background: linear-gradient(160deg, rgba(252, 246, 236, 0.78) 0%, rgba(240, 226, 204, 0.68) 100%) !important;
        backdrop-filter: blur(14px) saturate(150%) !important;
        -webkit-backdrop-filter: blur(14px) saturate(150%) !important;
        border: 1px solid rgba(255, 250, 240, 0.66) !important;
        box-shadow: 0 6px 16px -6px rgba(24, 48, 34, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85), inset 0 0 0 1px rgba(156, 120, 78, 0.18) !important;
        color: #54371f !important;
        font-size: 11.5px;
        line-height: 1.5;
        direction: rtl;
        transition: background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
      }
      html.dark footer .pryaska-site-stats-pill,
      body.dark-theme footer .pryaska-site-stats-pill,
      html.dark .pryaska-site-stats-pill {
        background: linear-gradient(160deg, rgba(18, 33, 25, 0.76) 0%, rgba(12, 23, 17, 0.68) 100%) !important;
        backdrop-filter: blur(14px) saturate(150%) !important;
        -webkit-backdrop-filter: blur(14px) saturate(150%) !important;
        border: 1px solid rgba(245, 158, 11, 0.28) !important;
        box-shadow: 0 4px 16px -6px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
        color: #cbd5e1 !important;
      }
      .pryaska-site-stats-pill .site-stat-eye {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #b45309 !important;
        font-size: 13px;
        margin-left: 0.15rem;
      }
      html.dark footer .pryaska-site-stats-pill .site-stat-eye,
      body.dark-theme footer .pryaska-site-stats-pill .site-stat-eye,
      html.dark .pryaska-site-stats-pill .site-stat-eye {
        color: #fbbf24 !important;
      }
      .pryaska-site-stats-pill .site-stat-live-dot {
        width: 6px;
        height: 6px;
        border-radius: 9999px;
        background: #16a34a !important;
        box-shadow: 0 0 0 2px rgba(22, 163, 74, 0.2);
        display: inline-block;
        flex-shrink: 0;
        animation: pryaskaStatPulse 2.2s ease-in-out infinite;
      }
      html.dark footer .pryaska-site-stats-pill .site-stat-live-dot,
      body.dark-theme footer .pryaska-site-stats-pill .site-stat-live-dot {
        background: #34d399 !important;
        box-shadow: 0 0 0 2px rgba(52, 211, 153, 0.22);
      }
      @keyframes pryaskaStatPulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.55; transform: scale(0.86); }
      }
      .pryaska-site-stats-pill .site-stat-item {
        display: inline-flex;
        align-items: center;
        gap: 0.26rem;
        white-space: nowrap;
      }
      .pryaska-site-stats-pill .site-stat-label,
      html:not(.dark) footer .pryaska-site-stats-pill .site-stat-label,
      .landing-footer .pryaska-site-stats-pill .site-stat-label {
        color: #54371f !important;
        font-weight: 700 !important;
      }
      html.dark footer .pryaska-site-stats-pill .site-stat-label,
      body.dark-theme footer .pryaska-site-stats-pill .site-stat-label,
      html.dark .landing-footer .pryaska-site-stats-pill .site-stat-label {
        color: #cbd5e1 !important;
      }
      .pryaska-site-stats-pill .site-stat-num,
      html:not(.dark) footer .pryaska-site-stats-pill .site-stat-num,
      .landing-footer .pryaska-site-stats-pill .site-stat-num {
        color: #b45309 !important;
        font-weight: 900 !important;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.01em;
      }
      html.dark footer .pryaska-site-stats-pill .site-stat-num,
      body.dark-theme footer .pryaska-site-stats-pill .site-stat-num,
      html.dark .landing-footer .pryaska-site-stats-pill .site-stat-num {
        color: #fbbf24 !important;
      }
      .pryaska-site-stats-pill .site-stat-sep,
      html:not(.dark) footer .pryaska-site-stats-pill .site-stat-sep,
      .landing-footer .pryaska-site-stats-pill .site-stat-sep {
        color: rgba(156, 120, 78, 0.72) !important;
        font-weight: 800;
        user-select: none;
      }
      html.dark footer .pryaska-site-stats-pill .site-stat-sep,
      body.dark-theme footer .pryaska-site-stats-pill .site-stat-sep {
        color: rgba(245, 158, 11, 0.45) !important;
      }
      @media (max-width: 480px) {
        .pryaska-site-stats-pill {
          font-size: 11px;
          padding: 0.38rem 0.78rem;
          gap: 0.3rem 0.42rem;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureBarMounted() {
    ensureStyles();
    let row = document.getElementById('pryaskaSiteStatsRow');
    if (row) return row;

    const footers = document.querySelectorAll('footer');
    const footer = footers.length > 0 ? footers[footers.length - 1] : null;
    if (!footer) return null;

    row = document.createElement('div');
    row.id = 'pryaskaSiteStatsRow';
    row.className = 'pryaska-site-stats-row';
    row.innerHTML = `
      <div class="pryaska-site-stats-pill" aria-label="ئاماری سەردانیکەرانی سایت">
        <span class="site-stat-live-dot" aria-hidden="true"></span>
        <span class="site-stat-eye" aria-hidden="true"><i class="fa-regular fa-eye"></i></span>
        <span class="site-stat-item">
          <span class="site-stat-label">ئێستا:</span>
          <span id="siteStatOnline" class="site-stat-num" dir="ltr">1</span>
        </span>
        <span class="site-stat-sep" aria-hidden="true">·</span>
        <span class="site-stat-item">
          <span class="site-stat-label">ئەمڕۆ:</span>
          <span id="siteStatToday" class="site-stat-num" dir="ltr">0</span>
        </span>
        <span class="site-stat-sep" aria-hidden="true">·</span>
        <span class="site-stat-item">
          <span class="site-stat-label">سەردانی گشتی:</span>
          <span id="siteStatTotal" class="site-stat-num" dir="ltr">0</span>
        </span>
      </div>
    `;
    footer.appendChild(row);
    return row;
  }

  function formatNum(n) {
    const val = Number(n);
    if (!Number.isFinite(val) || val < 0) return '0';
    return NUM_FMT.format(Math.floor(val));
  }

  function renderStats(data) {
    if (!data || typeof data !== 'object') return;
    ensureBarMounted();
    if (typeof data.online === 'number') lastStats.online = data.online;
    if (typeof data.today === 'number') lastStats.today = data.today;
    if (typeof data.total === 'number') lastStats.total = data.total;

    const elOnline = document.getElementById('siteStatOnline');
    const elToday = document.getElementById('siteStatToday');
    const elTotal = document.getElementById('siteStatTotal');
    if (elOnline) elOnline.textContent = formatNum(lastStats.online);
    if (elToday) elToday.textContent = formatNum(lastStats.today);
    if (elTotal) elTotal.textContent = formatNum(lastStats.total);
  }

  async function sendPing() {
    try {
      const headers = {
        'Content-Type': 'application/json',
        'x-client-id': getClientId()
      };
      const tok = getAuthToken();
      if (tok) headers['Authorization'] = `Bearer ${tok}`;

      const res = await fetch('/api/site-stats/ping', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          client_id: getClientId(),
          tab_id: TAB_ID
        })
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.success) {
        renderStats(data);
      }
    } catch (e) {}
  }

  function sendLeave() {
    try {
      if (typeof navigator.sendBeacon !== 'function') return;
      const payload = JSON.stringify({
        client_id: getClientId(),
        tab_id: TAB_ID
      });
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/site-stats/leave', blob);
    } catch (e) {}
  }

  function startHeartbeat() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendPing();
      }
    }, HEARTBEAT_MS);
  }

  function bindSocketUpdates() {
    try {
      if (window.socket && typeof window.socket.on === 'function') {
        window.socket.on('site_stats_updated', renderStats);
      }
    } catch (e) {}
  }

  function init() {
    ensureBarMounted();
    sendPing();
    startHeartbeat();
    setTimeout(bindSocketUpdates, 1200);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        sendPing();
        startHeartbeat();
      }
    });

    window.addEventListener('pagehide', sendLeave);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.PryaskaSiteStats = {
    refresh: sendPing
  };
})();
