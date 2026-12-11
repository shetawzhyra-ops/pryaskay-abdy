/**
 * Interactive Kurdish, Hijri & Gregorian Triple Calendar Widget (ڕۆژژمێری کوردی، کۆچی و زاینی)
 * Clean Heritage Parchment Light & Emerald-Gold Dark integration for the outer site.
 */
(() => {
  'use strict';

  const HOST_ID = 'landingTripleCalendar';
  const KU_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  const WEEKDAYS_KU = [
    'یەکشەممە',
    'دووشەممە',
    'سێشەممە',
    'چوارشەممە',
    'پێنجشەممە',
    'هەینی',
    'شەممە'
  ];

  // Saturday-first column order for Kurdish / Iraqi calendar grid
  const GRID_HEADERS_KU = ['شەممە', 'یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی'];

  const KURDISH_MONTHS = [
    'خاکەلێوە',
    'گوڵان',
    'جۆزەردان',
    'پووشپەڕ',
    'گەلاوێژ',
    'خەرمانان',
    'ڕەزبەر',
    'گەڵاڕێزان',
    'سەرماوەز',
    'بەفرانبار',
    'ڕێبەندان',
    'ڕەشەمە'
  ];

  const HIJRI_MONTHS = [
    'موحەڕەم',
    'سەفەر',
    'ڕەبیعولئەوەڵ',
    'ڕەبیعوسسانی',
    'جومادەلئولا',
    'جومادەلئاخیر',
    'ڕەجەب',
    'شەعبان',
    'ڕەمەزان',
    'شەوال',
    'زولقەعدە',
    'زولحەججە'
  ];

  const GREGORIAN_MONTHS_KU = [
    'کانوونی دووەم',
    'شوبات',
    'ئازار',
    'نیسان',
    'ئایار',
    'حوزەیران',
    'تەممووز',
    'ئاب',
    'ئەیلوول',
    'تشرینی یەکەم',
    'تشرینی دووەم',
    'کانوونی یەکەم'
  ];

  function toKuDigits(val) {
    return String(val).replace(/\d/g, (d) => KU_DIGITS[Number(d)] || d);
  }

  function makeNoonDate(year, month, day) {
    return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  }

  function getTodayLocalParts() {
    try {
      const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Baghdad',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric'
      });
      const parts = {};
      fmt.formatToParts(new Date()).forEach((p) => {
        if (p.type !== 'literal') parts[p.type] = Number(p.value);
      });
      if (parts.year && parts.month && parts.day) {
        return makeNoonDate(parts.year, parts.month, parts.day);
      }
    } catch (e) {}
    const now = new Date();
    return makeNoonDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function extractCalendarParts(date, calendarId) {
    const locales = [`en-US-u-ca-${calendarId}`, `en-u-ca-${calendarId}`];
    for (const loc of locales) {
      try {
        const fmt = new Intl.DateTimeFormat(loc, {
          timeZone: 'UTC',
          year: 'numeric',
          month: 'numeric',
          day: 'numeric'
        });
        const map = {};
        fmt.formatToParts(date).forEach((p) => {
          if (p.type !== 'literal') map[p.type] = Number(p.value);
        });
        if (Number.isFinite(map.year) && Number.isFinite(map.month) && Number.isFinite(map.day)) {
          return { year: map.year, month: map.month, day: map.day };
        }
      } catch (e) {}
    }
    return null;
  }

  function getKurdishParts(date) {
    const p = extractCalendarParts(date, 'persian');
    if (p) {
      return { year: p.year + 1321, month: p.month, day: p.day };
    }
    const gY = date.getUTCFullYear();
    const gM = date.getUTCMonth() + 1;
    const gD = date.getUTCDate();
    return { year: gY + 700, month: gM, day: gD };
  }

  function getHijriParts(date) {
    return (
      extractCalendarParts(date, 'islamic-umalqura') ||
      extractCalendarParts(date, 'islamic-civil') ||
      extractCalendarParts(date, 'islamic') || {
        year: 1448,
        month: 1,
        day: 1
      }
    );
  }

  function getGregorianParts(date) {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate()
    };
  }

  function getAllDates(date) {
    const weekday = WEEKDAYS_KU[date.getUTCDay()];
    const ku = getKurdishParts(date);
    const hi = getHijriParts(date);
    const gr = getGregorianParts(date);
    return {
      date,
      weekday,
      ku: {
        ...ku,
        monthName: KURDISH_MONTHS[(ku.month - 1 + 12) % 12] || '',
        formatted: `${toKuDigits(ku.day)}ی ${KURDISH_MONTHS[(ku.month - 1 + 12) % 12] || ''} ${toKuDigits(ku.year)}`
      },
      hi: {
        ...hi,
        monthName: HIJRI_MONTHS[(hi.month - 1 + 12) % 12] || '',
        formatted: `${toKuDigits(hi.day)}ی ${HIJRI_MONTHS[(hi.month - 1 + 12) % 12] || ''} ${toKuDigits(hi.year)}`
      },
      gr: {
        ...gr,
        monthName: GREGORIAN_MONTHS_KU[(gr.month - 1 + 12) % 12] || '',
        formatted: `${toKuDigits(gr.day)}ی ${GREGORIAN_MONTHS_KU[(gr.month - 1 + 12) % 12] || ''} ${toKuDigits(gr.year)}`
      }
    };
  }

  function sameDay(a, b) {
    return (
      a.getUTCFullYear() === b.getUTCFullYear() &&
      a.getUTCMonth() === b.getUTCMonth() &&
      a.getUTCDate() === b.getUTCDate()
    );
  }

  function addDays(date, days) {
    return new Date(date.getTime() + days * 86400000);
  }

  function getPartsByMode(info, mode) {
    if (mode === 'ku') return info.ku;
    if (mode === 'hi') return info.hi;
    return info.gr;
  }

  function collectMonthDays(anchorDate, mode) {
    const anchorInfo = getAllDates(anchorDate);
    const target = getPartsByMode(anchorInfo, mode);
    const days = [];

    // Walk backward up to 35 days to find start of target month
    let cursor = anchorDate;
    for (let i = 0; i < 36; i++) {
      const prev = addDays(cursor, -1);
      const prevParts = getPartsByMode(getAllDates(prev), mode);
      if (prevParts.year !== target.year || prevParts.month !== target.month) {
        break;
      }
      cursor = prev;
    }

    // Collect forward until month changes
    for (let i = 0; i < 33; i++) {
      const info = getAllDates(cursor);
      const curParts = getPartsByMode(info, mode);
      if (curParts.year !== target.year || curParts.month !== target.month) {
        break;
      }
      days.push(info);
      cursor = addDays(cursor, 1);
    }
    return {
      monthName: target.monthName,
      year: target.year,
      month: target.month,
      days
    };
  }

  function shiftMonth(anchorDate, mode, delta) {
    const cur = collectMonthDays(anchorDate, mode);
    if (!cur.days.length) return anchorDate;
    if (delta > 0) {
      const nextFirst = addDays(cur.days[cur.days.length - 1].date, 1);
      return addDays(nextFirst, 10); // middle of next month
    }
    const prevLast = addDays(cur.days[0].date, -1);
    return addDays(prevLast, -10); // middle of prev month
  }

  function injectStyles() {
    if (document.getElementById('pryaskaTripleCalendarStyles')) return;
    const style = document.createElement('style');
    style.id = 'pryaskaTripleCalendarStyles';
    style.textContent = `
      #landingTripleCalendar {
        position: relative;
        z-index: 25;
        max-width: 50rem;
        margin-left: auto;
        margin-right: auto;
      }
      .ptc-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.45rem;
        padding: 0.34rem 0.42rem;
        border-radius: 9999px;
        background: linear-gradient(160deg, rgba(251, 245, 234, 0.78) 0%, rgba(238, 224, 202, 0.68) 100%);
        backdrop-filter: blur(16px) saturate(155%);
        -webkit-backdrop-filter: blur(16px) saturate(155%);
        border: 1px solid rgba(255, 250, 240, 0.66);
        box-shadow:
          0 12px 28px -10px rgba(24, 48, 34, 0.20),
          inset 0 1px 0 rgba(255, 255, 255, 0.86),
          inset 0 0 0 1px rgba(156, 120, 78, 0.18);
        color: #361c0c;
        transition: all 0.2s ease;
      }
      html.dark .ptc-bar {
        background: linear-gradient(160deg, rgba(18, 33, 25, 0.78) 0%, rgba(12, 23, 17, 0.70) 100%);
        backdrop-filter: blur(16px) saturate(155%);
        -webkit-backdrop-filter: blur(16px) saturate(155%);
        border-color: rgba(245, 158, 11, 0.32);
        box-shadow:
          0 10px 24px -12px rgba(0, 0, 0, 0.6),
          inset 0 1px 0 rgba(255, 255, 255, 0.08);
        color: #f8fafc;
      }
      .ptc-weekday-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.28rem;
        padding: 0.24rem 0.58rem;
        border-radius: 9999px;
        background: linear-gradient(135deg, #4d8565 0%, #3a6b4f 100%);
        color: #ffffff;
        font-size: 0.72rem;
        font-weight: 800;
        box-shadow: 0 3px 8px -3px rgba(58, 107, 79, 0.45);
        flex-shrink: 0;
        line-height: 1.25;
      }
      html.dark .ptc-weekday-pill {
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
      }
      .ptc-ticker-btn {
        flex: 1;
        min-width: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        padding: 0.16rem 0.4rem;
        border-radius: 9999px;
        border: 0;
        background: transparent;
        cursor: pointer;
        color: inherit;
        transition: background-color 0.2s ease;
        overflow: hidden;
      }
      .ptc-ticker-btn:hover {
        background: rgba(217, 119, 6, 0.08);
      }
      html.dark .ptc-ticker-btn:hover {
        background: rgba(245, 158, 11, 0.10);
      }
      .ptc-ticker-stage {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.36rem;
        min-width: 0;
        white-space: nowrap;
      }
      .ptc-ticker-stage.is-animating {
        animation: ptcTickerSlideIn 0.38s cubic-bezier(0.22, 1, 0.36, 1);
      }
      @keyframes ptcTickerSlideIn {
        0% {
          opacity: 0;
          transform: translateY(6px);
        }
        100% {
          opacity: 1;
          transform: translateY(0);
        }
      }
      .ptc-date-text {
        font-size: 0.78rem;
        font-weight: 800;
        color: #361c0c;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      html.dark .ptc-date-text {
        color: #fef3c7;
      }
      .ptc-date-tag {
        font-size: 0.65rem;
        font-weight: 800;
        color: #85430e;
        background: rgba(217, 119, 6, 0.12);
        border: 1px solid rgba(180, 83, 9, 0.24);
        padding: 0.08rem 0.42rem;
        border-radius: 9999px;
        flex-shrink: 0;
        line-height: 1.35;
      }
      .ptc-date-tag.is-hi {
        color: #26543a;
        background: rgba(77, 133, 101, 0.14);
        border-color: rgba(58, 107, 79, 0.28);
      }
      .ptc-date-tag.is-gr {
        color: #6b4423;
        background: rgba(156, 120, 78, 0.14);
        border-color: rgba(156, 120, 78, 0.28);
      }
      html.dark .ptc-date-tag {
        color: #fde68a;
        background: rgba(245, 158, 11, 0.16);
        border-color: rgba(245, 158, 11, 0.30);
      }
      html.dark .ptc-date-tag.is-hi {
        color: #6ee7b7;
        background: rgba(16, 185, 129, 0.16);
        border-color: rgba(16, 185, 129, 0.30);
      }
      html.dark .ptc-date-tag.is-gr {
        color: #e2e8f0;
        background: rgba(148, 163, 184, 0.16);
        border-color: rgba(148, 163, 184, 0.28);
      }
      .ptc-ticker-dots {
        display: none;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .ptc-ticker-dot {
        width: 4px;
        height: 4px;
        border-radius: 9999px;
        background: rgba(156, 120, 78, 0.35);
        transition: all 0.25s ease;
      }
      .ptc-ticker-dot.is-active {
        width: 11px;
        background: #b45309;
      }
      html.dark .ptc-ticker-dot {
        background: rgba(245, 158, 11, 0.28);
      }
      html.dark .ptc-ticker-dot.is-active {
        background: #fbbf24;
      }
      @media (min-width: 640px) {
        .ptc-ticker-dots {
          display: inline-flex;
        }
      }
      .ptc-toggle-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.28rem;
        padding: 0.24rem 0.62rem;
        border-radius: 9999px;
        font-size: 0.72rem;
        font-weight: 800;
        border: 1px solid rgba(156, 120, 78, 0.36);
        background: rgba(255, 252, 246, 0.96);
        color: #54371f;
        cursor: pointer;
        transition: all 0.16s ease;
        flex-shrink: 0;
        box-shadow: 0 2px 6px -2px rgba(42, 24, 10, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.8);
      }
      .ptc-toggle-btn:hover,
      .ptc-toggle-btn.is-open {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        border-color: rgba(180, 83, 9, 0.6);
        color: #ffffff;
      }
      html.dark .ptc-toggle-btn {
        background: rgba(23, 41, 32, 0.95);
        border-color: rgba(245, 158, 11, 0.34);
        color: #fde68a;
        box-shadow: none;
      }
      html.dark .ptc-toggle-btn:hover,
      html.dark .ptc-toggle-btn.is-open {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        color: #0b1410;
      }
      @media (max-width: 639px) {
        .ptc-bar {
          gap: 0.28rem;
          padding: 0.28rem 0.34rem;
        }
        .ptc-weekday-pill {
          font-size: 0.66rem;
          padding: 0.2rem 0.46rem;
          gap: 0.22rem;
        }
        .ptc-ticker-btn {
          padding: 0.12rem 0.2rem;
        }
        .ptc-ticker-stage {
          gap: 0.28rem;
        }
        .ptc-date-tag {
          font-size: 0.6rem;
          padding: 0.05rem 0.34rem;
        }
        .ptc-date-text {
          font-size: clamp(0.66rem, 3vw, 0.76rem);
        }
        .ptc-toggle-btn {
          font-size: 0.65rem;
          padding: 0.2rem 0.46rem;
          gap: 0.2rem;
        }
      }

      /* Expandable Full Month Drawer */
      .ptc-panel {
        margin-top: 0.55rem;
        padding: 0.9rem;
        border-radius: 22px;
        background: linear-gradient(155deg, rgba(251, 245, 234, 0.82) 0%, rgba(238, 224, 202, 0.74) 100%);
        backdrop-filter: blur(20px) saturate(160%);
        -webkit-backdrop-filter: blur(20px) saturate(160%);
        border: 1px solid rgba(255, 250, 240, 0.65);
        box-shadow:
          0 20px 44px -14px rgba(24, 48, 34, 0.24),
          inset 0 1px 0 rgba(255, 255, 255, 0.86),
          inset 0 0 0 1px rgba(156, 120, 78, 0.18);
        color: #361c0c;
      }
      html.dark .ptc-panel {
        background: linear-gradient(155deg, rgba(16, 30, 23, 0.80) 0%, rgba(11, 21, 16, 0.74) 100%);
        backdrop-filter: blur(20px) saturate(160%);
        -webkit-backdrop-filter: blur(20px) saturate(160%);
        border-color: rgba(245, 158, 11, 0.30);
        box-shadow: 0 24px 48px -16px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        color: #f8fafc;
      }
      .ptc-tabs {
        display: inline-flex;
        padding: 3px;
        border-radius: 12px;
        background: #e9dac2;
        border: 1px solid rgba(156, 120, 78, 0.28);
        gap: 3px;
      }
      html.dark .ptc-tabs {
        background: rgba(10, 19, 15, 0.9);
        border-color: rgba(245, 158, 11, 0.22);
      }
      .ptc-tab {
        padding: 0.32rem 0.72rem;
        border-radius: 9px;
        font-size: 0.75rem;
        font-weight: 800;
        color: #54371f;
        background: transparent;
        border: none;
        cursor: pointer;
        transition: all 0.16s ease;
      }
      .ptc-tab.is-active {
        background: linear-gradient(135deg, #4d8565 0%, #3a6b4f 100%);
        color: #ffffff;
        box-shadow: 0 3px 8px -2px rgba(58, 107, 79, 0.4);
      }
      html.dark .ptc-tab {
        color: #cbd5e1;
      }
      html.dark .ptc-tab.is-active {
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
        color: #ffffff;
      }
      .ptc-nav-btn {
        width: 30px;
        height: 30px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(156, 120, 78, 0.32);
        background: rgba(255, 252, 246, 0.95);
        color: #54371f;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .ptc-nav-btn:hover {
        background: #4d8565;
        color: #ffffff;
        border-color: #3a6b4f;
      }
      html.dark .ptc-nav-btn {
        background: rgba(23, 41, 32, 0.92);
        border-color: rgba(245, 158, 11, 0.28);
        color: #fde68a;
      }
      .ptc-grid-head {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 4px;
        text-align: center;
        font-size: 0.68rem;
        font-weight: 800;
        color: #785336;
        margin-bottom: 5px;
      }
      html.dark .ptc-grid-head {
        color: #94a3b8;
      }
      .ptc-grid {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 4px;
      }
      .ptc-cell {
        min-height: 48px;
        padding: 4px 2px;
        border-radius: 11px;
        border: 1px solid rgba(156, 120, 78, 0.2);
        background: rgba(255, 253, 249, 0.92);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .ptc-cell:hover {
        border-color: #4d8565;
        transform: translateY(-1px);
      }
      .ptc-cell.is-friday .ptc-cell-main {
        color: #b45309;
      }
      .ptc-cell.is-selected {
        border-color: #b45309;
        background: #faf0de;
        box-shadow: 0 0 0 2px rgba(217, 119, 6, 0.2);
      }
      .ptc-cell.is-today {
        background: linear-gradient(135deg, #4d8565 0%, #3a6b4f 100%);
        border-color: #356147;
        color: #ffffff;
      }
      .ptc-cell.is-today .ptc-cell-main,
      .ptc-cell.is-today .ptc-cell-sub {
        color: #ffffff !important;
      }
      .ptc-cell-main {
        font-size: 0.85rem;
        font-weight: 900;
        color: #2c1608;
        line-height: 1.1;
      }
      .ptc-cell-sub {
        font-size: 0.58rem;
        font-weight: 700;
        color: #785336;
        line-height: 1;
        opacity: 0.85;
      }
      html.dark .ptc-cell {
        background: rgba(21, 37, 29, 0.88);
        border-color: rgba(245, 158, 11, 0.18);
      }
      html.dark .ptc-cell.is-selected {
        background: rgba(245, 158, 11, 0.18);
        border-color: rgba(251, 191, 36, 0.65);
      }
      html.dark .ptc-cell.is-today {
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
      }
      html.dark .ptc-cell-main {
        color: #f8fafc;
      }
      html.dark .ptc-cell.is-friday .ptc-cell-main {
        color: #fbbf24;
      }
      html.dark .ptc-cell-sub {
        color: #94a3b8;
      }
      .ptc-selected-summary {
        margin-top: 0.65rem;
        padding: 0.5rem 0.75rem;
        border-radius: 12px;
        background: rgba(235, 222, 200, 0.55);
        border: 1px solid rgba(156, 120, 78, 0.24);
        font-size: 0.74rem;
        font-weight: 700;
        color: #361c0c;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.45rem 0.85rem;
      }
      html.dark .ptc-selected-summary {
        background: rgba(15, 29, 22, 0.88);
        border-color: rgba(245, 158, 11, 0.22);
        color: #e2e8f0;
      }
    `;
    document.head.appendChild(style);
  }

  const TICKER_SEQUENCE = [
    { key: 'hi', label: 'هجری', tagClass: 'is-hi' },
    { key: 'ku', label: 'کوردی', tagClass: 'is-ku' },
    { key: 'gr', label: 'زاینی', tagClass: 'is-gr' }
  ];
  const TICKER_INTERVAL_MS = 3000;

  let isExpanded = false;
  let activeMode = 'ku';
  let tickerIndex = 0; // Starts at هجری -> کوردی -> زاینی every 3s
  let tickerTimer = null;
  let tickerPaused = false;
  let todayDate = getTodayLocalParts();
  let viewAnchor = todayDate;
  let selectedDate = todayDate;

  function buildTickerInnerHtml(todayInfo) {
    const item = TICKER_SEQUENCE[tickerIndex % TICKER_SEQUENCE.length];
    const part = todayInfo[item.key];
    return `
      <span class="ptc-date-tag ${item.tagClass}">${item.label}</span>
      <span class="ptc-date-text">${part ? part.formatted : ''}</span>
    `;
  }

  function updateTickerDom(animate) {
    const stage = document.getElementById('ptcTickerStage');
    const host = document.getElementById(HOST_ID);
    if (!stage || !host) return;
    const todayInfo = getAllDates(todayDate);
    stage.innerHTML = buildTickerInnerHtml(todayInfo);
    if (animate) {
      stage.classList.remove('is-animating');
      void stage.offsetWidth; // trigger reflow for crisp transition
      stage.classList.add('is-animating');
    }
    host.querySelectorAll('.ptc-ticker-dot').forEach((dot, idx) => {
      dot.classList.toggle('is-active', idx === (tickerIndex % TICKER_SEQUENCE.length));
    });
  }

  function startTickerLoop() {
    if (tickerTimer) clearInterval(tickerTimer);
    tickerTimer = setInterval(() => {
      if (tickerPaused || document.hidden || document.documentElement.classList.contains('in-app-mode')) return;
      const splash = document.getElementById('quranIntroSplash');
      if (splash && getComputedStyle(splash).display !== 'none' && getComputedStyle(splash).opacity !== '0') return;
      tickerIndex = (tickerIndex + 1) % TICKER_SEQUENCE.length;
      updateTickerDom(true);
    }, TICKER_INTERVAL_MS);
  }

  function render() {
    const host = document.getElementById(HOST_ID);
    if (!host) return;
    injectStyles();

    todayDate = getTodayLocalParts();
    const todayInfo = getAllDates(todayDate);

    let panelHtml = '';
    if (isExpanded) {
      const monthData = collectMonthDays(viewAnchor, activeMode);
      const firstInfo = monthData.days[0];
      // Saturday = 6 -> col 0, Sunday = 0 -> col 1, ..., Friday = 5 -> col 6
      const leadEmpty = firstInfo ? ((firstInfo.date.getUTCDay() + 1) % 7) : 0;

      const emptyCells = Array.from({ length: leadEmpty })
        .map(() => '<div aria-hidden="true"></div>')
        .join('');

      const dayCells = monthData.days
        .map((info) => {
          const isToday = sameDay(info.date, todayDate);
          const isSel = sameDay(info.date, selectedDate);
          const isFri = info.date.getUTCDay() === 5;
          const mainDay = toKuDigits(getPartsByMode(info, activeMode).day);
          const subA = activeMode === 'ku' ? toKuDigits(info.hi.day) : toKuDigits(info.ku.day);
          const subB = activeMode === 'gr' ? toKuDigits(info.hi.day) : toKuDigits(info.gr.day);
          const iso = `${info.date.getUTCFullYear()}-${String(info.date.getUTCMonth() + 1).padStart(2, '0')}-${String(info.date.getUTCDate()).padStart(2, '0')}`;
          return `
            <button type="button" data-ptc-day="${iso}" class="ptc-cell${isToday ? ' is-today' : ''}${isSel && !isToday ? ' is-selected' : ''}${isFri ? ' is-friday' : ''}">
              <span class="ptc-cell-main">${mainDay}</span>
              <span class="ptc-cell-sub">${subA} · ${subB}</span>
            </button>
          `;
        })
        .join('');

      const selInfo = getAllDates(selectedDate);

      panelHtml = `
        <div class="ptc-panel">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#9c784e]/20 dark:border-amber-500/20">
            <div class="ptc-tabs" role="tablist">
              <button type="button" data-ptc-mode="ku" class="ptc-tab${activeMode === 'ku' ? ' is-active' : ''}">کوردی</button>
              <button type="button" data-ptc-mode="hi" class="ptc-tab${activeMode === 'hi' ? ' is-active' : ''}">هجری</button>
              <button type="button" data-ptc-mode="gr" class="ptc-tab${activeMode === 'gr' ? ' is-active' : ''}">زاینی</button>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-ptc-nav="-1" class="ptc-nav-btn" title="مانگی پێشوو"><i class="fa-solid fa-chevron-right text-xs"></i></button>
              <span class="text-xs sm:text-sm font-black px-2 min-w-[125px] text-center">${monthData.monthName} ${toKuDigits(monthData.year)}</span>
              <button type="button" data-ptc-nav="1" class="ptc-nav-btn" title="مانگی داهاتوو"><i class="fa-solid fa-chevron-left text-xs"></i></button>
              <button type="button" data-ptc-today="1" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#4d8565]/15 dark:bg-emerald-500/20 text-[#2f5b42] dark:text-emerald-300 border border-[#4d8565]/30 cursor-pointer">ئەمڕۆ</button>
            </div>
          </div>

          <div class="ptc-grid-head">
            ${GRID_HEADERS_KU.map((w) => `<span>${w}</span>`).join('')}
          </div>
          <div class="ptc-grid">
            ${emptyCells}${dayCells}
          </div>

          <div class="ptc-selected-summary">
            <span class="font-black text-[#2f5b42] dark:text-emerald-300">${selInfo.weekday}:</span>
            <span>☀️ ${selInfo.ku.formatted}</span>
            <span>•</span>
            <span>🌙 ${selInfo.hi.formatted}</span>
            <span>•</span>
            <span>📅 ${selInfo.gr.formatted}</span>
          </div>
        </div>
      `;
    }

    const toggleBtnMarkup = `
      <button type="button" data-ptc-toggle="1" class="ptc-toggle-btn${isExpanded ? ' is-open' : ''}" aria-expanded="${isExpanded}">
        <i class="fa-solid fa-calendar-days text-[10px]"></i>
        <span>${isExpanded ? 'داخستن' : 'ڕۆژژمێر'}</span>
        <i class="fa-solid fa-chevron-${isExpanded ? 'up' : 'down'} text-[8px]"></i>
      </button>
    `;

    host.innerHTML = `
      <div class="ptc-bar" aria-label="ڕۆژژمێری کۆچی و کوردی و زاینی">
        <span class="ptc-weekday-pill">
          <i class="fa-regular fa-calendar-check text-[10px]"></i>
          <span>${todayInfo.weekday}</span>
        </span>
        <button
          type="button"
          data-ptc-cycle="1"
          class="ptc-ticker-btn"
          title="کلیک بکە بۆ گۆڕینی بەروار (هجری / کوردی / زاینی)"
          aria-live="polite"
        >
          <span id="ptcTickerStage" class="ptc-ticker-stage">
            ${buildTickerInnerHtml(todayInfo)}
          </span>
          <span class="ptc-ticker-dots" aria-hidden="true">
            ${TICKER_SEQUENCE.map((_, idx) => `<span class="ptc-ticker-dot${idx === (tickerIndex % TICKER_SEQUENCE.length) ? ' is-active' : ''}"></span>`).join('')}
          </span>
        </button>
        ${toggleBtnMarkup}
      </div>
      ${panelHtml}
    `;
  }

  function bindEvents() {
    const host = document.getElementById(HOST_ID);
    if (!host || host.dataset.ptcBound) return;
    host.dataset.ptcBound = '1';

    host.addEventListener('mouseenter', () => { tickerPaused = true; });
    host.addEventListener('mouseleave', () => { tickerPaused = false; });

    host.addEventListener('click', (e) => {
      if (e.target.closest('[data-ptc-cycle]')) {
        tickerIndex = (tickerIndex + 1) % TICKER_SEQUENCE.length;
        updateTickerDom(true);
        startTickerLoop();
        return;
      }
      if (e.target.closest('[data-ptc-toggle]')) {
        isExpanded = !isExpanded;
        render();
        return;
      }
      const modeBtn = e.target.closest('[data-ptc-mode]');
      if (modeBtn) {
        activeMode = modeBtn.getAttribute('data-ptc-mode') || 'ku';
        viewAnchor = selectedDate;
        render();
        return;
      }
      const navBtn = e.target.closest('[data-ptc-nav]');
      if (navBtn) {
        const delta = Number(navBtn.getAttribute('data-ptc-nav')) || 1;
        viewAnchor = shiftMonth(viewAnchor, activeMode, delta);
        render();
        return;
      }
      if (e.target.closest('[data-ptc-today]')) {
        todayDate = getTodayLocalParts();
        viewAnchor = todayDate;
        selectedDate = todayDate;
        render();
        return;
      }
      const cell = e.target.closest('[data-ptc-day]');
      if (cell) {
        const iso = cell.getAttribute('data-ptc-day');
        const parts = (iso || '').split('-').map(Number);
        if (parts.length === 3) {
          selectedDate = makeNoonDate(parts[0], parts[1], parts[2]);
          render();
        }
      }
    });
  }

  function init() {
    if (!document.getElementById(HOST_ID)) return;
    render();
    bindEvents();
    startTickerLoop();
    setInterval(() => {
      const fresh = getTodayLocalParts();
      if (!sameDay(fresh, todayDate)) {
        todayDate = fresh;
        viewAnchor = fresh;
        selectedDate = fresh;
        render();
      }
    }, 60000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
