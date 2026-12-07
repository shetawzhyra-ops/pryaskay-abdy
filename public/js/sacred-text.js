/**
 * Formats Quranic verses (Green, slightly larger serif) and Prophetic Hadiths (Brown, slightly larger serif)
 * inside public posts (FAQ, Poems, Articles, Dreams, Landing Announcements) safely without XSS risk.
 */
(() => {
  'use strict';

  function escHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function ensureSacredTextStyles() {
    if (typeof document === 'undefined' || document.getElementById('sacredTextStyles')) return;
    const style = document.createElement('style');
    style.id = 'sacredTextStyles';
    style.textContent = `
      html:not(.dark) .sacred-quran-text,
      body:not(.dark-theme) .sacred-quran-text,
      .sacred-quran-text {
        color: #0e6b3a !important;
        -webkit-text-fill-color: #0e6b3a !important;
        font-family: 'Amiri Quran', 'Amiri', 'Scheherazade New', serif !important;
        font-size: 1.15em !important;
        line-height: 2.22 !important;
        font-weight: 500 !important;
      }
      html.dark main .sacred-quran-text,
      html.dark .sacred-quran-text,
      body.dark-theme .sacred-quran-text {
        color: #5ee896 !important;
        -webkit-text-fill-color: #5ee896 !important;
      }
      html:not(.dark) .sacred-hadith-text,
      body:not(.dark-theme) .sacred-hadith-text,
      .sacred-hadith-text {
        color: #8b4513 !important;
        -webkit-text-fill-color: #8b4513 !important;
        font-family: 'Amiri', 'Noto Naskh Arabic', serif !important;
        font-size: 1.09em !important;
        line-height: 2.08 !important;
        font-weight: 600 !important;
      }
      html.dark main .sacred-hadith-text,
      html.dark .sacred-hadith-text,
      body.dark-theme .sacred-hadith-text {
        color: #d99b66 !important;
        -webkit-text-fill-color: #d99b66 !important;
      }
    `;
    document.head.appendChild(style);
  }

  const SURAH_NAMES_RX = '(?:البقر[ةە]|آل\\s*عمران|النس[اآ]ء|المائد[ةە]|الأنعام|الانعام|الأعراف|الاعراف|الأنفال|الانفال|التوب[ةە]|يونس|یونس|هود|يوسف|یوسف|الرعد|إبراهيم|ابراهيم|الحجر|النحل|الإسراء|الاسراء|الكهف|مريم|طه|الأنبياء|الانبیاء|الحج|المؤمنون|النور|الفرقان|الشعراء|النمل|القصص|العنكبوت|الروم|لقمان|السجدة|الأحزاب|سب[أإٲ]|فاطر|يس|الصافات|ص|الزمر|غافر|فصلت|الشورى|الزخرف|الدخان|الجاثية|الأحقاف|محمد|الفتح|الحجرات|ق|الذاريات|الطور|النجم|القمر|الرحمن|الواقعة|الحديد|المجادلة|الحشر|الممتحنة|الصف|الجمعة|المنافقون|التغابن|الطلاق|التحريم|الملك|القلم|الحاقة|المعارج|نوح|الجن|المزمل|المدثر|القيامة|الإنسان|المرسلات|النبأ|النازعات|عبس|التكوير|الانفطار|المطففين|الانشقاق|البروج|الطارق|الأعلى|الغاشية|الفجر|البلد|الشمس|الليل|الضحى|الشرح|التين|العلق|القدر|البينة|الزلزلة|العاديات|القارعة|التكاثر|العصر|الهمزة|الفيل|قريش|الماعون|الكوثر|الكافرون|النصر|المسد|الإخلاص|الفلق|الناس)';

  function collectNonOverlappingMatches(str) {
    const ranges = [];
    const hasOverlap = (start, end) =>
      ranges.some(r => start < r.end && end > r.start);

    const addMatch = (start, end, type) => {
      if (end <= start || hasOverlap(start, end)) return;
      ranges.push({ start, end, type });
    };

    const runRegex = (rx, type, filterFn) => {
      rx.lastIndex = 0;
      let m;
      while ((m = rx.exec(str)) !== null) {
        if (m[0].length === 0) break;
        if (!filterFn || filterFn(m, str)) {
          addMatch(m.index, m.index + m[0].length, type);
        }
      }
    };

    // 1. QURAN: Curly braces {...} or ornate brackets ﴿...﴾ (plus optional wrapping parens & [Surah: verse])
    runRegex(
      /(?:[\(（]{1,2}\s*)?(?:\{[^\}]{3,}\}|﴿[^﴾]{2,}﴾)(?:\s*[\)）]{1,2})?(?:\s*\[\s*[^\]]{2,70}\s*\])?/gu,
      'quran'
    );

    // 2. QURAN: Standalone [سورة ...] citations if any
    runRegex(/\[\s*(?:سُورَةُ|سورة)\s+[^\]]{2,55}\]/gu, 'quran');

    // 3. QURAN: Inline numbered verse blocks ending with ﴿N﴾ (e.g., المعوذتين without outer parens)
    runRegex(/(?:قُلْ|قُلۡ|بِسْمِ|بِسۡمِ)[^\n]*?﴿[٠-٩0-9]+﴾(?:[^\n]*?﴿[٠-٩0-9]+﴾)*/gu, 'quran');

    // 4. QURAN: Parenthesized Uthmani passages or Surah-annotated Arabic passages (before standalone Basmala so Fatiha isn't split)
    runRegex(
      new RegExp(`\\({1,2}(?:[^()]|\\([٠-٩0-9]{1,3}\\)){16,}\\){1,2}\\s*(?:\\s*${SURAH_NAMES_RX})?`, 'gu'),
      'quran',
      (m) => {
        const block = m[0];
        if (block.includes('{') || block.includes('}')) return false;
        if (/^\({1,2}\s*اللَّ?هُمَّ/u.test(block) && !/\([0-9٠-٩]{1,3}\)/.test(block)) return false;
        const hasUthmani = /[\u0670\u06E1\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED۞۝]|ٱ|\([0-9٠-٩]{1,3}\)/.test(block);
        const endsWithSurah = new RegExp(`\\)\\s*${SURAH_NAMES_RX}\\s*$`, 'u').test(block);
        const hasQuranPhrase = /(?:وَنُنَزِّلُ مِنَ الْقُرْآنِ|وَأَوْحَى رَبُّكَ إِلَى النَّحْلِ|لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ|يَا أَيُّهَا النَّاسُ قَدْ جَاءَتْكُم|بَلْ نَقْذِفُ بِالْحَقِّ|قُلْ إِنَّ رَبِّي يَقْذِفُ)/u.test(block);
        return hasUthmani || endsWithSurah || hasQuranPhrase;
      }
    );

    // 5. QURAN: Basmala / Isti'adha standalone lines (tolerant to diacritics variations)
    runRegex(
      /(?:بِس[ۡمِْ]{1,4}\s+[ٱا]لل[َّه]{2,4}[ِ]?\s+[ٱا]لر[َّحۡمَٰنِ]{4,9}\s+[ٱا]لر[َّحِيمِ]{4,9}|أَعُوذُ\s+بِاللَّهِ\s+مِنَ\s+الشَّيْطَانِ\s+الرَّجِيمِ)/gu,
      'quran'
    );

    // 6. HADITH: Guillemet quotes «...» with optional attribution
    runRegex(
      /«[^»]{6,}»(?:\s*[\(\[]\s*(?:رواه|أخرجه|متفق|البخاري|مسلم|الترمذي|أبو داود|النسائي|ابن ماجه|أحمد)[^\)\]]{2,80}[\)\]])?/gu,
      'hadith'
    );

    // 7. HADITH: Double parentheses (( ... )) containing Arabic phrases
    runRegex(
      /\(\((?:(?!\(\()[\s\S]){8,}?\)\)/gu,
      'hadith',
      (m) => {
        const txt = m[0];
        if (txt.includes('{') || txt.includes('}')) return false;
        const arabicWords = txt.match(/[\u0621-\u064A]{2,}/g) || [];
        return arabicWords.length >= 3;
      }
    );

    // 8. HADITH: Narrated lines starting with قال/سمعت رسول الله صلى الله عليه وسلم ...
    runRegex(
      /(?:عن\s+[^\n:]{3,65}[،,]\s*)?(?:قال|سمعت)\s+(?:رسول\s+الله|النبي)\s+صلى\s+الله\s+عليه\s+وسلم[^\n]{10,}/gu,
      'hadith'
    );

    // 9. HADITH: Parenthesized Arabic quote/hadith following فەرموودە/رسول/سەروەرمان or Prophetic tashkeel dua
    runRegex(
      /\([^()\n]{10,}\)/gu,
      'hadith',
      (m) => {
        const block = m[0];
        if (block.includes('{') || block.includes('}')) return false;
        const ctxBefore = str.slice(Math.max(0, m.index - 70), m.index);
        const afterCtx = str.slice(m.index + block.length, m.index + block.length + 50);
        const hasHadithTrigger = /فەرموودە|فەرموویەتی|پێغەمبەر|رسول\s*الله|صلى\s*الله|البخاري|مسلم|رواه|متفق|حدیث|حديث|ریوایەت/u.test(ctxBefore + ' ' + afterCtx);
        const tashkeelCount = (block.match(/[\u064B-\u0652]/g) || []).length;
        const arabicWords = (block.match(/[\u0621-\u064A]{2,}/g) || []).length;
        const isPropheticDua = tashkeelCount >= 6 && arabicWords >= 5 && !/[ەۆێگڤچژپ]/.test(block);
        const isPureArabicQuoteWithTrigger = hasHadithTrigger && arabicWords >= 3 && !/[ەۆێگڤچژپ]/.test(block);
        return isPureArabicQuoteWithTrigger || isPropheticDua;
      }
    );

    ranges.sort((a, b) => a.start - b.start);
    return ranges;
  }

  window.formatSacredPostHtml = function formatSacredPostHtml(rawText) {
    if (typeof document !== 'undefined') ensureSacredTextStyles();
    const str = String(rawText == null ? '' : rawText);
    if (!str) return '';

    const ranges = collectNonOverlappingMatches(str);
    if (!ranges.length) return escHtml(str);

    let out = '';
    let cursor = 0;
    for (const r of ranges) {
      if (r.start > cursor) {
        out += escHtml(str.slice(cursor, r.start));
      }
      const cls = r.type === 'quran' ? 'sacred-quran-text' : 'sacred-hadith-text';
      out += `<span class="${cls}">${escHtml(str.slice(r.start, r.end))}</span>`;
      cursor = r.end;
    }
    if (cursor < str.length) {
      out += escHtml(str.slice(cursor));
    }
    return out;
  };
})();
