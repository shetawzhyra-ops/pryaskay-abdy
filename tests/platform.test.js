const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { isAllowedUpload } = require('../middleware/uploads');
const { normalizeKurdishArabic } = require('../lib/search');
const { createBackupManager } = require('../lib/backup');
const { validateRegistrationPayload, validateThreePartName } = require('../lib/registration');
const { validateDreamProfilePayload } = require('../lib/dreamProfile');
const { normalizePhoneNumber, createOTP, verifyOTP, isPhoneVerified, clearOTP, createEmailOTP, verifyEmailOTP, isEmailVerified, clearEmailOTP } = require('../lib/otp');
const { addComment, getComments, deleteComment } = require('../lib/comments');
const { buildApprovalWhatsAppMessage, sendWhatsAppApprovalNotice } = require('../lib/whatsapp');
const jwt = require('jsonwebtoken');
const { db, dbPath, initDb, users, dreamSessions, dreamMessages, classroomVisits } = require('../db');

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

test('Upload filter allows valid media/docs and blocks XSS/executable files', () => {
  assert.equal(isAllowedUpload('photo.jpg', 'image/jpeg').allowed, true);
  assert.equal(isAllowedUpload('avatar.webp', 'image/webp').allowed, true);
  assert.equal(isAllowedUpload('voice.webm', 'audio/webm').allowed, true);
  assert.equal(isAllowedUpload('lesson.mp3', 'audio/mpeg').allowed, true);
  assert.equal(isAllowedUpload('clip.mp4', 'video/mp4').allowed, true);
  assert.equal(isAllowedUpload('book.pdf', 'application/pdf').allowed, true);

  // Blocked security risks
  assert.equal(isAllowedUpload('xss.html', 'text/html').allowed, false);
  assert.equal(isAllowedUpload('evil.svg', 'image/svg+xml').allowed, false);
  assert.equal(isAllowedUpload('script.js', 'application/javascript').allowed, false);
  assert.equal(isAllowedUpload('shell.php', 'application/x-httpd-php').allowed, false);
  assert.equal(isAllowedUpload('malware.exe', 'application/x-msdownload').allowed, false);
  assert.equal(isAllowedUpload('blob', 'text/html').allowed, false);
});

test('Kurdish/Arabic search normalizer unifies common keyboard variants', () => {
  assert.equal(normalizeKurdishArabic('پرياسكه'), normalizeKurdishArabic('پریاسکە'));
  assert.equal(normalizeKurdishArabic('كتاب'), normalizeKurdishArabic('کتاب'));
  assert.equal(normalizeKurdishArabic('إسلام'), normalizeKurdishArabic('اسلام'));
});

test('Backup manager snapshots live data.db safely using SQLite VACUUM INTO', () => {
  const tmpBackupsDir = path.join(__dirname, '..', 'backups', '_test_verify');
  const manager = createBackupManager({ db, dbPath, backupsDir: tmpBackupsDir });
  assert.ok(manager.getLiveDbPath().endsWith('data.db'), 'Live DB must resolve to data.db');

  const snap = manager.createBackupSnapshot(false);
  assert.ok(snap, 'Snapshot should be created');
  assert.ok(snap.size > 4096, 'Snapshot should have valid SQLite size');

  const snapPath = path.join(tmpBackupsDir, snap.filename);
  const header = fs.readFileSync(snapPath).subarray(0, 15).toString('utf8');
  assert.equal(header, 'SQLite format 3', 'Backup file must be a valid SQLite database');

  // Cleanup test backup directory
  fs.rmSync(tmpBackupsDir, { recursive: true, force: true });
});

test('GET /api/health reports healthy DB in WAL mode', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.status, 'healthy');
  assert.equal(data.db.connected, true);
  assert.equal(String(data.db.journalMode).toLowerCase(), 'wal');
  assert.ok(data.db.sizeKB > 0);
});

test('GET /api/search runs SQLite FTS5 Kurdish search and isolates private items for guests', async () => {
  const res = await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent('پریاسکە')}`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.ftsEnabled, true);
  assert.equal(data.includePrivate, false);
  assert.ok(Array.isArray(data.results));
  assert.ok(data.results.length > 0, 'Expected at least 1 match for پریاسکە');
  for (const item of data.results) {
    assert.notEqual(item.type, 'book', 'Guests must not receive private books');
    assert.notEqual(item.type, 'lesson', 'Guests must not receive private lessons');
  }
});

test('SEO routes /robots.txt and /sitemap.xml return valid content', async () => {
  const robotsRes = await fetch(`${BASE_URL}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  const robotsTxt = await robotsRes.text();
  assert.ok(robotsTxt.includes('Sitemap:'));
  assert.ok(robotsTxt.includes('Allow: /dreams'));
  assert.ok(robotsTxt.includes('Allow: /feedback'));

  const sitemapRes = await fetch(`${BASE_URL}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200);
  const xml = await sitemapRes.text();
  assert.ok(xml.includes('<urlset'));
  assert.ok(xml.includes('/dreams'));
  assert.ok(xml.includes('/articles'));
  assert.ok(xml.includes('/poems'));
  assert.ok(xml.includes('/feedback'));
});

test('Public pages have Open Graph SEO, compiled Tailwind CSS, Global Search, and strict CSP', async () => {
  for (const route of ['/', '/dreams', '/articles', '/poems', '/faq', '/feedback']) {
    const res = await fetch(`${BASE_URL}${route}`);
    assert.equal(res.status, 200, `${route} should return 200`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(res.headers.get('x-powered-by'), null);

    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.length > 20, 'CSP header must exist');
    assert.ok(!csp.includes('cdn.tailwindcss.com'), 'CSP should not allow cdn.tailwindcss.com');
    assert.ok(!csp.includes('unsafe-eval'), 'CSP should not allow unsafe-eval');

    const html = await res.text();
    assert.ok(html.includes('property="og:title"'), `${route} missing og:title`);
    assert.ok(html.includes('/css/tailwind.built.css'), `${route} missing compiled Tailwind CSS`);
    assert.ok(html.includes('/js/global-search.js'), `${route} missing global-search.js`);
    assert.ok(!html.includes('cdn.tailwindcss.com'), `${route} still references Tailwind Play CDN`);
  }
});

test('Auth routes expose standard rate-limiting headers', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(res.status, 400);
  const rlHeader = res.headers.get('ratelimit') || res.headers.get('ratelimit-limit');
  assert.ok(rlHeader, 'RateLimit header should be present on /api/auth/login');
});

test('PWA Service Worker, Offline Folio, and optimized assets serve HTTP 200', async () => {
  const swRes = await fetch(`${BASE_URL}/sw.js`);
  assert.equal(swRes.status, 200);
  const swText = await swRes.text();
  assert.ok(swText.includes("addEventListener('push'"), 'sw.js must handle push events');
  assert.ok(swText.includes("addEventListener('notificationclick'"), 'sw.js must handle notificationclick');
  assert.ok(swText.includes('/offline.html'), 'sw.js must reference /offline.html');

  for (const asset of ['/offline.html', '/css/tailwind.built.css', '/js/global-search.js', '/images/logo.webp', '/images/pryaska_icon.webp']) {
    const r = await fetch(`${BASE_URL}${asset}`);
    assert.equal(r.status, 200, `${asset} must return 200`);
  }
});

test('Registration validator strictly enforces triple Kurdish/Arabic name, non-English username, and mandatory fields', () => {
  const baseValid = {
    full_name: 'ئەحمەد محەمەد عەلی',
    gender: 'male',
    phone: '٠٧٥٠١٢٣٤٥٦٧',
    email: 'ahmad.test@gmail.com',
    languages: '٢ زمان (کوردی، عەرەبی)',
    profession: 'قوتابی',
    residence: 'هەولێر',
    age: '٢٥',
    certificate: 'بەکالۆریۆس',
    username: 'ئەحمەد_تێست',
    password: 'password123'
  };

  const ok = validateRegistrationPayload(baseValid);
  assert.equal(ok.valid, true);
  assert.equal(ok.data.phone, '07501234567');
  assert.equal(ok.data.email, 'ahmad.test@gmail.com');
  assert.equal(ok.data.age, 25);

  // Triple name & no-English enforcement
  assert.equal(validateThreePartName('ئەحمەد عەلی').valid, false);
  assert.equal(validateThreePartName('Ahmad Ali Hassan').valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, full_name: 'ئەحمەد عەلی' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, full_name: 'ئەحمەد علی ahmad' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, username: 'ahmad_test' }).valid, false);

  for (const key of ['phone', 'email', 'languages', 'profession', 'residence', 'age', 'certificate']) {
    const missing = { ...baseValid, [key]: '' };
    const r = validateRegistrationPayload(missing);
    assert.equal(r.valid, false, `Missing ${key} must fail`);
    assert.equal(r.field, key);
  }

  assert.equal(validateRegistrationPayload({ ...baseValid, email: 'invalid-email' }).valid, false);

  assert.equal(validateRegistrationPayload({ ...baseValid, phone: 'abcdef' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, phone: '123' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, phone: '00000000' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, profession: '1234' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, residence: '...' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, age: 'abc' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, age: '3' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, age: '150' }).valid, false);
  assert.equal(validateRegistrationPayload({ ...baseValid, certificate: '!' }).valid, false);
});

test('Email 4-digit OTP generator and verifier work end-to-end', () => {
  const testEmail = 'TestUser@Gmail.com';
  clearEmailOTP(testEmail);
  const created = createEmailOTP(testEmail);
  assert.ok(/^\d{4}$/.test(created.code));
  assert.equal(verifyEmailOTP(testEmail, '0000').valid, created.code === '0000');
  const good = verifyEmailOTP(testEmail, created.code);
  assert.equal(good.valid, true);
  assert.equal(isEmailVerified(testEmail), true);
  clearEmailOTP(testEmail);
  assert.equal(isEmailVerified(testEmail), false);
});

test('WhatsApp 4-digit OTP generator, normalizer, and verifier work end-to-end', () => {
  const testPhone = '٠٧٧٢٧٧٢٤٦٣٧';
  assert.equal(normalizePhoneNumber(testPhone), '9647727724637');
  clearOTP(testPhone);
  const created = createOTP(testPhone);
  assert.ok(/^\d{4}$/.test(created.code));
  assert.equal(verifyOTP(testPhone, '0000').valid, created.code === '0000');
  const good = verifyOTP(testPhone, created.code);
  assert.equal(good.valid, true);
  assert.equal(isPhoneVerified(testPhone), true);
  clearOTP(testPhone);
  assert.equal(isPhoneVerified(testPhone), false);
});

test('POST /api/auth/register rejects incomplete or invalid mandatory applicant fields with HTTP 400', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      full_name: 'ئازاد عەلی حسن',
      gender: 'male',
      username: 'incomplete_user_test',
      password: 'secret123',
      phone: '123',
      languages: '',
      profession: '',
      residence: '',
      certificate: ''
    })
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.ok(data.error && data.error.length > 0);
});

test('Public comments work for poems, articles, and dreams without polluting DB after cleanup', async () => {
  // 1. Validate /api/comments/counts HTTP 200 across all 3 sections
  for (const type of ['poem', 'article', 'dream']) {
    const res = await fetch(`${BASE_URL}/api/comments/counts?type=${type}`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.type, type);
    assert.equal(typeof data.counts, 'object');
  }

  // 2. Test full lifecycle (create -> read -> client_id privacy -> delete) on a real existing poem/article/dream if present
  const poem = db.prepare('SELECT id FROM poems LIMIT 1').get();
  if (poem) {
    const testClientId = 'test_comment_client_' + Date.now();
    const created = addComment(db, {
      type: 'poem',
      id: poem.id,
      authorName: 'میوانی تاقیکردنەوە',
      content: 'دەستتان خۆش بێت، زۆر جوان بوو',
      clientId: testClientId
    });
    assert.equal(created.valid, true);
    assert.equal(created.status, 201);

    const listRes = await fetch(`${BASE_URL}/api/comments/poem/${poem.id}`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.success, true);
    const found = listData.comments.find((c) => c.id === created.comment.id);
    assert.ok(found, 'Created comment should appear in public GET');
    assert.equal(found.client_id, undefined, 'client_id must never leak in public response');
    assert.equal(found.can_delete, false, 'Other visitors cannot delete someone else comment');

    // Clean up test comment via owner client_id
    const delRes = await fetch(`${BASE_URL}/api/comments/${created.comment.id}`, {
      method: 'DELETE',
      headers: { 'x-client-id': testClientId }
    });
    assert.equal(delRes.status, 200);
  }
});

test('Dream profile validator strictly enforces max 15 chars for name/city/profession, numeric age, marital status & gender', () => {
  const validProfile = {
    name: 'کاروان',
    age: '٢٨',
    marital_status: 'married',
    city: 'هەولێر',
    profession: 'مامۆستا',
    gender: 'male'
  };
  const ok = validateDreamProfilePayload(validProfile);
  assert.equal(ok.valid, true);
  assert.equal(ok.data.age, 28);

  // Reject > 15 chars
  assert.equal(validateDreamProfilePayload({ ...validProfile, name: 'ناوێکی زۆر درێژتر لە پازدە پیت' }).field, 'name');
  assert.equal(validateDreamProfilePayload({ ...validProfile, city: 'شارێکی زۆر درێژتر لە پازدە پیت' }).field, 'city');
  assert.equal(validateDreamProfilePayload({ ...validProfile, profession: 'پیشەیەکی زۆر درێژتر لە پازدە پیت' }).field, 'profession');

  // Reject non-numeric or invalid age
  assert.equal(validateDreamProfilePayload({ ...validProfile, age: 'بیست' }).field, 'age');
  assert.equal(validateDreamProfilePayload({ ...validProfile, age: '2' }).field, 'age');

  // Reject missing marital status or gender
  assert.equal(validateDreamProfilePayload({ ...validProfile, marital_status: '' }).field, 'marital_status');
  assert.equal(validateDreamProfilePayload({ ...validProfile, gender: '' }).field, 'gender');
});

test('Dream API rejects incomplete profile and strictly enforces voice-only messages for dreamers', async () => {
  const badRes = await fetch(`${BASE_URL}/api/dream/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'کاروان', gender: 'male', isGuestTest: true })
  });
  assert.equal(badRes.status, 400);

  const startRes = await fetch(`${BASE_URL}/api/dream/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'تێستی_خەون',
      age: 29,
      marital_status: 'single',
      city: 'سلێمانی',
      profession: 'قوتابی',
      gender: 'male',
      isGuestTest: true
    })
  });
  assert.equal(startRes.status, 200);
  const startData = await startRes.json();
  assert.equal(startData.success, true);
  assert.equal(startData.session.profileComplete, true);
  assert.equal(startData.session.hasSentVoice, false);

  try {
    // 1. Text message MUST be blocked before first voice message
    const blockedRes = await fetch(`${BASE_URL}/api/dream/message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dream-token': startData.token
      },
      body: JSON.stringify({ content: 'سڵاو ئەمە دەقە' })
    });
    assert.equal(blockedRes.status, 403);
    const blockedData = await blockedRes.json();
    assert.equal(blockedData.voiceOnly, true);

    // 2. Record a dreamer voice message in the session
    db.prepare(`
      INSERT INTO dream_messages (session_id, sender_type, sender_name, content, type, attachment_url, is_secret_recording, created_at)
      VALUES (?, 'dreamer', 'تێستی_خەون', 'پەیامی دەنگی (0:05)', 'voice', '/uploads/test-voice.webm', 0, ?)
    `).run(startData.session.id, Date.now());

    // 3. Follow-up dreamer text message MUST STILL be blocked (strictly voice-only!)
    const stillBlockedRes = await fetch(`${BASE_URL}/api/dream/message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dream-token': startData.token
      },
      body: JSON.stringify({ content: 'ئەمە پرسیاری نووسراوە دوای ناردنی ڤۆیس' })
    });
    assert.equal(stillBlockedRes.status, 403);
    const stillBlockedData = await stillBlockedRes.json();
    assert.equal(stillBlockedData.voiceOnly, true);
  } finally {
    db.prepare('DELETE FROM dream_messages WHERE session_id = ?').run(startData.session.id);
    db.prepare('DELETE FROM dream_sessions WHERE id = ?').run(startData.session.id);
  }
});

test('Dream answered toggle marks session and auto-clears only when a new dreamer message arrives after 24 hours', async () => {
  try { require('dotenv').config(); } catch (e) {}
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const ts = Date.now();
  const createdUserIds = [];

  let adminUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR role = 'super_admin' LIMIT 1").get();
  if (!adminUser) {
    const uid = Number(db.prepare(
      "INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, 'ئەدمین تێست', 'hash', 'male', 'super_admin', 'approved', ?)"
    ).run(`test_dream_admin_${ts}`, ts).lastInsertRowid);
    createdUserIds.push(uid);
    adminUser = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
  }
  const adminToken = jwt.sign({ id: adminUser.id, username: adminUser.username, role: adminUser.role }, jwtSecret, { expiresIn: '1h' });

  const startRes = await fetch(`${BASE_URL}/api/dream/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'تێستی_٢٤سەعات',
      age: 30,
      marital_status: 'married',
      city: 'هەولێر',
      profession: 'مامۆستا',
      gender: 'male',
      isGuestTest: true
    })
  });
  assert.equal(startRes.status, 200);
  const startData = await startRes.json();
  const sessionId = startData.session.id;

  try {
    // Dreamer sends initial voice message so text follow-ups are unlocked
    db.prepare(`
      INSERT INTO dream_messages (session_id, sender_type, sender_name, content, type, attachment_url, is_secret_recording, created_at)
      VALUES (?, 'dreamer', 'تێستی_٢٤سەعات', 'پەیامی دەنگی (0:08)', 'voice', '/uploads/test-24h.webm', 0, ?)
    `).run(sessionId, ts);

    // 1. Admin sends an interpretation reply & toggles "وەڵام دراوەتەوە" ON
    const staffReplyRes = await fetch(`${BASE_URL}/api/dream/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ sessionId, content: 'لێکدانەوەی خەونەکەت تەواو بوو' })
    });
    assert.equal(staffReplyRes.status, 200);

    const staffReplyData = await staffReplyRes.json();
    const firstReplyMsgId = Number(staffReplyData?.message?.id);
    assert.ok(firstReplyMsgId > 0);

    const toggleRes = await fetch(`${BASE_URL}/api/dream/admin/session/${sessionId}/interpret`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(toggleRes.status, 200);
    const toggleData = await toggleRes.json();
    assert.equal(toggleData.is_interpreted, 1);
    assert.ok(toggleData.interpreted_at > 0);
    assert.equal(toggleData.interpreted_count, 1);
    assert.ok(Array.isArray(toggleData.interpreted_marks));
    assert.equal(toggleData.interpreted_marks.length, 1);
    assert.equal(toggleData.interpreted_marks[0].dream_number, 1);
    assert.equal(toggleData.interpreted_marks[0].message_id, firstReplyMsgId);

    // 2. Follow-up voice message within 24 hours MUST keep "وەڵام دراوەتەوە" (is_interpreted === 1)
    const within24Form = new FormData();
    within24Form.append('voice', new Blob([Buffer.from('dummy-within-24')], { type: 'audio/webm' }), `within24-${ts}.webm`);
    within24Form.append('duration', '0:03');
    const within24Res = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': startData.token },
      body: within24Form
    });
    assert.equal(within24Res.status, 200);
    const within24Data = await within24Res.json();
    if (within24Data?.message?.attachment_url) {
      const f = path.join(__dirname, '..', 'public', within24Data.message.attachment_url.replace(/^\/+/, ''));
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (e) {}
    }

    const checkWithin = db.prepare('SELECT is_interpreted, answered_by_name FROM dream_sessions WHERE id = ?').get(sessionId);
    assert.equal(checkWithin.is_interpreted, 1);
    assert.ok(checkWithin.answered_by_name);

    // 3. Simulate 25 hours passing since marked as answered, then dreamer sends a new voice message
    const twentyFiveHoursAgo = Date.now() - (25 * 60 * 60 * 1000);
    db.prepare('UPDATE dream_sessions SET interpreted_at = ?, answered_at = ? WHERE id = ?')
      .run(twentyFiveHoursAgo, twentyFiveHoursAgo, sessionId);

    const after24Form = new FormData();
    after24Form.append('voice', new Blob([Buffer.from('dummy-after-24')], { type: 'audio/webm' }), `after24-${ts}.webm`);
    after24Form.append('duration', '0:06');
    const after24Res = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': startData.token },
      body: after24Form
    });
    assert.equal(after24Res.status, 200);
    const after24Data = await after24Res.json();
    if (after24Data?.message?.attachment_url) {
      const f = path.join(__dirname, '..', 'public', after24Data.message.attachment_url.replace(/^\/+/, ''));
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (e) {}
    }
    const secondDreamMsgId = Number(after24Data?.message?.id);
    assert.ok(secondDreamMsgId > firstReplyMsgId);

    // Both DB and admin sessions list must no longer have "وەڵام دراوەتەوە"
    const checkAfter = db.prepare('SELECT is_interpreted, interpreted_at, answered_by_name FROM dream_sessions WHERE id = ?').get(sessionId);
    assert.equal(checkAfter.is_interpreted, 0);
    assert.equal(checkAfter.interpreted_at, null);
    assert.equal(checkAfter.answered_by_name, null);

    // Toggle "وەڵام دراوەتەوە" ON for the 2nd dream -> preserves Dream 1 checkpoint & adds Dream 2 checkpoint
    const toggle2Res = await fetch(`${BASE_URL}/api/dream/admin/session/${sessionId}/interpret`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(toggle2Res.status, 200);
    const toggle2Data = await toggle2Res.json();
    assert.equal(toggle2Data.is_interpreted, 1);
    assert.equal(toggle2Data.interpreted_count, 2);
    assert.equal(toggle2Data.interpreted_marks.length, 2);
    assert.equal(toggle2Data.interpreted_marks[0].dream_number, 1);
    assert.equal(toggle2Data.interpreted_marks[0].message_id, firstReplyMsgId);
    assert.equal(toggle2Data.interpreted_marks[1].dream_number, 2);
    assert.equal(toggle2Data.interpreted_marks[1].message_id, secondDreamMsgId);

    const msgsRes = await fetch(`${BASE_URL}/api/dream/admin/session/${sessionId}/messages`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(msgsRes.status, 200);
    const msgsData = await msgsRes.json();
    assert.ok(Array.isArray(msgsData.interpreted_marks));
    assert.equal(msgsData.interpreted_marks.length, 2);
    assert.equal(msgsData.interpreted_marks[0].message_id, firstReplyMsgId);
    assert.equal(msgsData.interpreted_marks[1].message_id, secondDreamMsgId);

    // Toggle 2nd mark OFF again to verify clean decrement + admin list check
    const undo2Res = await fetch(`${BASE_URL}/api/dream/admin/session/${sessionId}/interpret`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(undo2Res.status, 200);
    const undo2Data = await undo2Res.json();
    assert.equal(undo2Data.is_interpreted, 0);
    assert.equal(undo2Data.interpreted_marks.length, 1);
    assert.equal(undo2Data.interpreted_marks[0].message_id, firstReplyMsgId);
    db.prepare('UPDATE dream_sessions SET answered_by_name = NULL, answered_by_role = NULL, answered_at = NULL WHERE id = ?').run(sessionId);

    const adminListRes = await fetch(`${BASE_URL}/api/dream/admin/sessions`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(adminListRes.status, 200);
    const adminListData = await adminListRes.json();
    const listed = (adminListData.sessions || []).find(s => s.id === sessionId);
    assert.ok(listed);
    assert.equal(listed.is_interpreted, 0);
    assert.equal(listed.answered_by_name, null);
  } finally {
    db.prepare('DELETE FROM dream_interpreted_marks WHERE session_id = ?').run(sessionId);
    db.prepare('DELETE FROM dream_messages WHERE session_id = ?').run(sessionId);
    db.prepare('DELETE FROM dream_sessions WHERE id = ?').run(sessionId);
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    }
  }
});

test('Badges are cleared/disabled and all 4 roles (teacher, admin, student, guest) are strictly cosmetic with identical baseline capabilities', async () => {
  try { require('dotenv').config(); } catch (e) {}
  initDb();

  const remainingBadges = db.prepare("SELECT COUNT(*) as c FROM users WHERE special_badge IS NOT NULL").get();
  assert.equal(remainingBadges.c, 0, 'All special_badge values must be cleared');

  const remainingNewStudents = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'new_student'").get();
  assert.equal(remainingNewStudents.c, 0, 'No stale new_student roles should remain');

  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const masterUser = db.prepare("SELECT * FROM users WHERE role = 'super_admin' LIMIT 1").get();
  assert.ok(masterUser, 'Expected at least one super_admin user for admin tests');
  const masterToken = jwt.sign({ id: masterUser.id, username: masterUser.username, role: masterUser.role }, jwtSecret, { expiresIn: '1h' });

  const ts = Date.now();
  const createdIds = [];
  const ins = db.prepare(
    "INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, ?, 'hash', 'male', ?, 'approved', ?)"
  );

  try {
    const rolesToTest = ['teacher', 'admin', 'student', 'guest'];
    const tokensByRole = {};
    for (const r of rolesToTest) {
      const info = ins.run(`test_cosmetic_${r}_${ts}`, `تێست ${r}`, r, ts);
      const id = Number(info.lastInsertRowid);
      createdIds.push(id);
      tokensByRole[r] = {
        id,
        token: jwt.sign({ id, username: `test_cosmetic_${r}_${ts}`, role: r }, jwtSecret, { expiresIn: '1h' })
      };
    }

    // 1. Badge assignment endpoint is disabled even for Master Super Admin
    const badgeRes = await fetch(`${BASE_URL}/api/admin/special-badge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${masterToken}` },
      body: JSON.stringify({ user_id: tokensByRole.student.id, special_badge: 'black' })
    });
    assert.equal(badgeRes.status, 403);

    // 2. Role endpoint rejects removed new_student and accepts all 4 cosmetic roles
    const badRoleRes = await fetch(`${BASE_URL}/api/admin/role`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${masterToken}` },
      body: JSON.stringify({ user_id: tokensByRole.student.id, role: 'new_student' })
    });
    assert.equal(badRoleRes.status, 400);

    for (const r of rolesToTest) {
      const roleRes = await fetch(`${BASE_URL}/api/admin/role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${masterToken}` },
        body: JSON.stringify({ user_id: tokensByRole.student.id, role: r })
      });
      assert.equal(roleRes.status, 200, `Master Super Admin must be able to set cosmetic role ${r}`);
    }

    // 3. teacher, admin, student, and guest share identical baseline capabilities (no extra admin power & no guest block)
    for (const r of rolesToTest) {
      const tok = tokensByRole[r].token;
      const authHeaders = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${tok}` };

      const adminUsersRes = await fetch(`${BASE_URL}/api/admin/users`, { headers: authHeaders });
      assert.equal(adminUsersRes.status, 403, `${r} must not access /api/admin/users`);

      const dreamSessionsRes = await fetch(`${BASE_URL}/api/dream/admin/sessions`, { headers: authHeaders });
      assert.equal(dreamSessionsRes.status, 403, `${r} must not access /api/dream/admin/sessions`);

      const pollRes = await fetch(`${BASE_URL}/api/polls`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ question: 'تێست؟', options: ['١', '٢'] })
      });
      assert.equal(pollRes.status, 403, `${r} must not create polls`);

      const alarmRes = await fetch(`${BASE_URL}/api/alarms`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title: 'تێست', targetTime: ts + 60000 })
      });
      assert.equal(alarmRes.status, 403, `${r} must not create alarms`);

      const questionRes = await fetch(`${BASE_URL}/api/chat/question`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ question_text: 'تێست؟' })
      });
      assert.equal(questionRes.status, 403, `${r} must not post timed questions`);

      const libRes = await fetch(`${BASE_URL}/api/library/books`, { headers: authHeaders });
      assert.equal(libRes.status, 200, `${r} must be able to read library books equally`);
    }
  } finally {
    for (const id of createdIds) {
      db.prepare('DELETE FROM role_history WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    }
  }
});

test('Registration uses exact username matching (allows ئاشتی alongside ئاشتیار and ignores rejected accounts)', async () => {
  const ts = Date.now();
  const baseWord = `تێست_ئاشتی_${ts}`;
  const existingNick = `${baseWord}_زیاتر`;
  const subNick = baseWord;
  const rejNick = `ڕەتکراو_تێست_${ts}`;
  const createdIds = [];
  const ins = db.prepare(
    "INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, ?, 'hash', 'female', 'student', ?, ?)"
  );

  try {
    const id1 = Number(ins.run(existingNick, `${baseWord} شێرزاد خەسرەو`, 'approved', ts).lastInsertRowid);
    createdIds.push(id1);

    const idRej = Number(ins.run(rejNick, 'تێست ڕەتکراو کەس', 'rejected', ts).lastInsertRowid);
    createdIds.push(idRej);

    // 1. Substring of another approved user's username/full_name must NOT match in exact registration lookup
    assert.equal(users.findExactByUsernameForRegistration(subNick), null);
    assert.ok(users.findExactByUsernameForRegistration(existingNick));
    assert.equal(users.findExactByUsernameForRegistration(rejNick).status, 'rejected');

    // 2. HTTP /api/auth/register/send-otp must NOT return duplicate-username (field: 'username') for subNick or rejNick
    const resSub = await fetch(`${BASE_URL}/api/auth/register/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '07501112233', username: subNick })
    });
    const dataSub = await resSub.json();
    assert.notEqual(dataSub.field, 'username', `Substring nickname ${subNick} must not collide with ${existingNick}`);

    const resRej = await fetch(`${BASE_URL}/api/auth/register/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '07504445566', username: rejNick })
    });
    const dataRej = await resRej.json();
    assert.notEqual(dataRej.field, 'username', 'Rejected account username must be reusable for new registration');

    // 3. Exact duplicate of an approved account MUST still reject with 400 field: 'username'
    const resDup = await fetch(`${BASE_URL}/api/auth/register/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '07507778899', username: existingNick })
    });
    assert.equal(resDup.status, 400);
    const dataDup = await resDup.json();
    assert.equal(dataDup.field, 'username');
  } finally {
    for (const id of createdIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    }
  }
});

test('FAQ, Poems, and Dreams publishing/editing/deleting/uploading are strictly restricted to Mamosta Azad only', async () => {
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const ts = Date.now();
  const createdUserIds = [];
  const createdFaqIds = [];
  const createdFeedbackIds = [];
  const createdPoemIds = [];
  const createdDreamPostIds = [];

  const ins = db.prepare(
    "INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, ?, 'hash', 'male', ?, 'approved', ?)"
  );

  try {
    // 1. Non-Azad super_admin (even role='super_admin' must be blocked)
    const superId = Number(ins.run(`test_other_super_${ts}`, 'تێست سوپەر ئەدمین', 'super_admin', ts).lastInsertRowid);
    createdUserIds.push(superId);
    const superToken = jwt.sign({ id: superId, username: `test_other_super_${ts}`, role: 'super_admin' }, jwtSecret, { expiresIn: '1h' });

    // 2. Regular user whose full_name happens to contain 'ئازاد' (must NOT match)
    const fakeAzadId = Number(ins.run(`test_fake_azad_${ts}`, 'ئازاد فائق توفيق', 'student', ts).lastInsertRowid);
    createdUserIds.push(fakeAzadId);
    const fakeAzadToken = jwt.sign({ id: fakeAzadId, username: `test_fake_azad_${ts}`, role: 'student' }, jwtSecret, { expiresIn: '1h' });

    // 3. Real Mamosta Azad (username='azad' or id=6)
    let azadUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR id = 6 LIMIT 1").get();
    if (!azadUser) {
      const azadId = Number(ins.run('azad', 'ئازادی موعەبیر', 'super_admin', ts).lastInsertRowid);
      createdUserIds.push(azadId);
      azadUser = db.prepare('SELECT * FROM users WHERE id = ?').get(azadId);
    }
    const azadToken = jwt.sign({ id: azadUser.id, username: azadUser.username, role: azadUser.role }, jwtSecret, { expiresIn: '1h' });

    const endpoints = [
      { method: 'POST', path: '/api/faq', body: { title: 't', content: 'c' } },
      { method: 'PUT', path: '/api/faq/999999', body: { title: 't', content: 'c' } },
      { method: 'DELETE', path: '/api/faq/999999' },
      { method: 'POST', path: '/api/faq/upload-media' },
      { method: 'POST', path: '/api/feedback', body: { title: 't', content: 'c' } },
      { method: 'PUT', path: '/api/feedback/999999', body: { title: 't', content: 'c' } },
      { method: 'DELETE', path: '/api/feedback/999999' },
      { method: 'POST', path: '/api/feedback/upload-media' },
      { method: 'POST', path: '/api/poems', body: { title: 't', content: 'c' } },
      { method: 'PUT', path: '/api/poems/999999', body: { title: 't', content: 'c' } },
      { method: 'DELETE', path: '/api/poems/999999' },
      { method: 'POST', path: '/api/poems/upload-media' },
      { method: 'POST', path: '/api/dreams/posts', body: { title: 't', interpretation: 'c' } },
      { method: 'PUT', path: '/api/dreams/posts/999999', body: { title: 't', interpretation: 'c' } },
      { method: 'DELETE', path: '/api/dreams/posts/999999' },
      { method: 'POST', path: '/api/dreams/upload-media' }
    ];

    for (const ep of endpoints) {
      // Guest -> 401
      const guestRes = await fetch(`${BASE_URL}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined
      });
      assert.equal(guestRes.status, 401, `Guest must get 401 on ${ep.method} ${ep.path}`);

      // Other super_admin -> 403
      const superRes = await fetch(`${BASE_URL}${ep.path}`, {
        method: ep.method,
        headers: {
          ...(ep.body ? { 'Content-Type': 'application/json' } : {}),
          'Authorization': `Bearer ${superToken}`
        },
        body: ep.body ? JSON.stringify(ep.body) : undefined
      });
      assert.equal(superRes.status, 403, `Non-Azad super_admin must get 403 on ${ep.method} ${ep.path}`);

      // User named ئازاد فائق توفيق -> 403
      const fakeRes = await fetch(`${BASE_URL}${ep.path}`, {
        method: ep.method,
        headers: {
          ...(ep.body ? { 'Content-Type': 'application/json' } : {}),
          'Authorization': `Bearer ${fakeAzadToken}`
        },
        body: ep.body ? JSON.stringify(ep.body) : undefined
      });
      assert.equal(fakeRes.status, 403, `User with full_name containing ئازاد must get 403 on ${ep.method} ${ep.path}`);
    }

    const azadHeaders = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` };

    // Mamosta Azad full CRUD: FAQ
    const faqCreate = await fetch(`${BASE_URL}/api/faq`, {
      method: 'POST',
      headers: azadHeaders,
      body: JSON.stringify({ title: `تێست پرسیار ${ts}`, content: 'وەڵامی تێست' })
    });
    assert.equal(faqCreate.status, 200);
    const faqCreated = await faqCreate.json();
    const faqId = faqCreated.faq.id;
    createdFaqIds.push(faqId);

    const faqUpdate = await fetch(`${BASE_URL}/api/faq/${faqId}`, {
      method: 'PUT',
      headers: azadHeaders,
      body: JSON.stringify({ title: `تێست پرسیار نوێ ${ts}`, content: 'وەڵامی نوێ' })
    });
    assert.equal(faqUpdate.status, 200);

    const faqDel = await fetch(`${BASE_URL}/api/faq/${faqId}`, { method: 'DELETE', headers: azadHeaders });
    assert.equal(faqDel.status, 200);

    // Mamosta Azad full CRUD: Poems
    const poemCreate = await fetch(`${BASE_URL}/api/poems`, {
      method: 'POST',
      headers: azadHeaders,
      body: JSON.stringify({ title: `تێست شیعر ${ts}`, content: 'دەقی تێست' })
    });
    assert.equal(poemCreate.status, 200);
    const poemCreated = await poemCreate.json();
    const poemId = poemCreated.poem.id;
    createdPoemIds.push(poemId);

    const poemUpdate = await fetch(`${BASE_URL}/api/poems/${poemId}`, {
      method: 'PUT',
      headers: azadHeaders,
      body: JSON.stringify({ title: `تێست شیعر نوێ ${ts}`, content: 'دەقی نوێ' })
    });
    assert.equal(poemUpdate.status, 200);

    const poemDel = await fetch(`${BASE_URL}/api/poems/${poemId}`, { method: 'DELETE', headers: azadHeaders });
    assert.equal(poemDel.status, 200);

    // Mamosta Azad full CRUD: Dreams
    const dreamCreate = await fetch(`${BASE_URL}/api/dreams/posts`, {
      method: 'POST',
      headers: azadHeaders,
      body: JSON.stringify({ title: `تێست خەون ${ts}`, interpretation: 'لێکدانەوەی تێست' })
    });
    assert.equal(dreamCreate.status, 200);
    const dreamCreated = await dreamCreate.json();
    const dreamId = dreamCreated.post.id;
    createdDreamPostIds.push(dreamId);

    const dreamUpdate = await fetch(`${BASE_URL}/api/dreams/posts/${dreamId}`, {
      method: 'PUT',
      headers: azadHeaders,
      body: JSON.stringify({ title: `تێست خەون نوێ ${ts}`, interpretation: 'لێکدانەوەی نوێ' })
    });
    assert.equal(dreamUpdate.status, 200);

    const dreamDel = await fetch(`${BASE_URL}/api/dreams/posts/${dreamId}`, { method: 'DELETE', headers: azadHeaders });
    assert.equal(dreamDel.status, 200);

    // Mamosta Azad full CRUD: Course Feedback
    const fbCreate = await fetch(`${BASE_URL}/api/feedback`, {
      method: 'POST',
      headers: azadHeaders,
      body: JSON.stringify({ title: `تێست ڕاو سەرنج ${ts}`, content: 'سەرنجی تێست', author: 'بەشداربووی تێست' })
    });
    assert.equal(fbCreate.status, 200);
    const fbCreated = await fbCreate.json();
    const fbId = fbCreated.feedback.id;
    createdFeedbackIds.push(fbId);

    const fbUpdate = await fetch(`${BASE_URL}/api/feedback/${fbId}`, {
      method: 'PUT',
      headers: azadHeaders,
      body: JSON.stringify({ title: `تێست ڕاو سەرنج نوێ ${ts}`, content: 'سەرنجی نوێ' })
    });
    assert.equal(fbUpdate.status, 200);

    const fbReact = await fetch(`${BASE_URL}/api/feedback/${fbId}/react`, {
      method: 'POST',
      headers: { 'x-client-id': `fb_client_${ts}` }
    });
    assert.equal(fbReact.status, 200);
    const fbReactData = await fbReact.json();
    assert.equal(fbReactData.likes, 1);

    const fbDel = await fetch(`${BASE_URL}/api/feedback/${fbId}`, { method: 'DELETE', headers: azadHeaders });
    assert.equal(fbDel.status, 200);
  } finally {
    for (const id of createdFaqIds) {
      db.prepare('DELETE FROM faq_posts WHERE id = ?').run(id);
    }
    for (const id of createdFeedbackIds) {
      db.prepare('DELETE FROM feedback_posts WHERE id = ?').run(id);
    }
    for (const id of createdPoemIds) {
      db.prepare('DELETE FROM poems WHERE id = ?').run(id);
    }
    for (const id of createdDreamPostIds) {
      db.prepare('DELETE FROM dream_posts WHERE id = ?').run(id);
    }
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    }
  }
});

test('Dream admin deep search finds normalized Kurdish/Arabic text inside earlier dream messages and respects access control', async () => {
  initDb();
  const ts = Date.now();
  const createdUserIds = [];
  const createdSessionIds = [];
  const ins = db.prepare(
    "INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, ?, 'hash', 'male', ?, 'approved', ?)"
  );
  try {
    let azadUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR id = 6 LIMIT 1").get();
    if (!azadUser) {
      const azadId = Number(ins.run('azad', 'ئازادی موعەبیر', 'super_admin', ts).lastInsertRowid);
      createdUserIds.push(azadId);
      azadUser = db.prepare('SELECT * FROM users WHERE id = ?').get(azadId);
    }

    const studentId = Number(ins.run(`student_search_${ts}`, 'ئاسایی تاقیکردنەوە', 'student', ts).lastInsertRowid);
    createdUserIds.push(studentId);
    const student = db.prepare('SELECT * FROM users WHERE id = ?').get(studentId);

    const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
    const azadToken = jwt.sign({ id: azadUser.id, username: azadUser.username, role: azadUser.role }, jwtSecret, { expiresIn: '1h' });
    const studentToken = jwt.sign({ id: student.id, username: student.username, role: student.role }, jwtSecret, { expiresIn: '1h' });

    const session = dreamSessions.create(`tok_${ts}`, `سۆران_${ts}`, 'male', {
      age: 29,
      city: 'سلێمانی',
      profession: 'مامۆستا'
    });
    const sid = Number(session.id);
    createdSessionIds.push(sid);

    const deepDreamMsg = dreamMessages.create(
      sid,
      'dreamer',
      `سۆران_${ts}`,
      `خەونێکی سەیرم بینی کە ئاوی شین و مارێکی سپی لە حەوشەکەدا بوو ${ts}`,
      'text'
    );
    dreamMessages.create(
      sid,
      'teacher',
      'ئازادی موعەبیر',
      'سوپاس، دواتر لێکدانەوەکەت بۆ دەنێرم.',
      'text'
    );

    // Unauthenticated & non-dream-manager must be denied
    const unauthRes = await fetch(`${BASE_URL}/api/dream/admin/search?q=ئاو`);
    assert.equal(unauthRes.status, 401);

    const forbiddenRes = await fetch(`${BASE_URL}/api/dream/admin/search?q=ئاو`, {
      headers: { 'Authorization': `Bearer ${studentToken}` }
    });
    assert.equal(forbiddenRes.status, 403);

    // Normalized Arabic keyboard variant query matches earlier (non-last) dream message
    const searchQuery = `ئاوي شين ${ts}`;
    const res = await fetch(`${BASE_URL}/api/dream/admin/search?q=${encodeURIComponent(searchQuery)}`, {
      headers: { 'Authorization': `Bearer ${azadToken}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.sessions), 'Expected sessions array');
    const matched = data.sessions.find(s => Number(s.id) === sid);
    assert.ok(matched, 'Seeded dream session should match normalized deep message query');
    assert.ok(matched.match_count >= 1, 'Expected match_count >= 1');
    assert.ok(
      Array.isArray(matched.matched_message_ids) && matched.matched_message_ids.includes(Number(deepDreamMsg.id)),
      'Expected matched_message_ids to include the deep historical dream message'
    );
    assert.ok(
      Array.isArray(matched.matched_messages) && matched.matched_messages.some(m => Number(m.id) === Number(deepDreamMsg.id)),
      'Expected matched_messages snippets to include deep message'
    );
  } finally {
    for (const sid of createdSessionIds) {
      db.prepare('DELETE FROM dream_messages WHERE session_id = ?').run(Number(sid));
      db.prepare('DELETE FROM dream_sessions WHERE id = ?').run(Number(sid));
    }
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
    }
  }
});

test('FAQ /api/faq returns per-client user_liked state matching like/unlike reactions', async () => {
  initDb();
  const ts = Date.now();
  const clientA = `client_like_a_${ts}`;
  const clientB = `client_like_b_${ts}`;
  let faqId = null;
  try {
    const ins = db.prepare(
      'INSERT INTO faq_posts (title, content, author, likes, created_at) VALUES (?, ?, ?, 0, ?)'
    ).run(`پرسیاری تێستی دڵ ${ts}`, 'وەڵامی تێست', 'م. ئازاد', ts);
    faqId = Number(ins.lastInsertRowid);

    // Initially neither client has liked
    const initRes = await fetch(`${BASE_URL}/api/faq`, { headers: { 'x-client-id': clientA } });
    assert.equal(initRes.status, 200);
    const initData = await initRes.json();
    const rowA0 = initData.faqs.find(f => Number(f.id) === faqId);
    assert.ok(rowA0);
    assert.equal(rowA0.user_liked, 0);

    // Client A likes -> liked=true, likes=1; Client A GET shows user_liked=1, Client B GET shows user_liked=0
    const react1 = await fetch(`${BASE_URL}/api/faq/${faqId}/react`, {
      method: 'POST',
      headers: { 'x-client-id': clientA }
    });
    assert.equal(react1.status, 200);
    const r1 = await react1.json();
    assert.equal(r1.liked, true);
    assert.equal(r1.likes, 1);

    const afterA = await (await fetch(`${BASE_URL}/api/faq`, { headers: { 'x-client-id': clientA } })).json();
    assert.equal(afterA.faqs.find(f => Number(f.id) === faqId).user_liked, 1);

    const afterB = await (await fetch(`${BASE_URL}/api/faq`, { headers: { 'x-client-id': clientB } })).json();
    assert.equal(afterB.faqs.find(f => Number(f.id) === faqId).user_liked, 0);

    // Client A unlikes -> liked=false, likes=0, user_liked=0
    const react2 = await fetch(`${BASE_URL}/api/faq/${faqId}/react`, {
      method: 'POST',
      headers: { 'x-client-id': clientA }
    });
    const r2 = await react2.json();
    assert.equal(r2.liked, false);
    assert.equal(r2.likes, 0);

    const finalA = await (await fetch(`${BASE_URL}/api/faq`, { headers: { 'x-client-id': clientA } })).json();
    assert.equal(finalA.faqs.find(f => Number(f.id) === faqId).user_liked, 0);
  } finally {
    if (faqId) {
      db.prepare('DELETE FROM faq_reactions WHERE faq_id = ?').run(faqId);
      db.prepare('DELETE FROM faq_posts WHERE id = ?').run(faqId);
    }
  }
});

test('Dream publish consent workflow allows staff request and dreamer agreed/declined response with full access control', async () => {
  initDb();
  const ts = Date.now();
  const createdUserIds = [];
  const createdSessionIds = [];
  const ins = db.prepare(
    "INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, ?, 'hash', 'male', ?, 'approved', ?)"
  );
  try {
    let azadUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR id = 6 LIMIT 1").get();
    if (!azadUser) {
      const azadId = Number(ins.run('azad', 'ئازادی موعەبیر', 'super_admin', ts).lastInsertRowid);
      createdUserIds.push(azadId);
      azadUser = db.prepare('SELECT * FROM users WHERE id = ?').get(azadId);
    }

    const studentId = Number(ins.run(`student_consent_${ts}`, 'تاقیکردنەوە', 'student', ts).lastInsertRowid);
    createdUserIds.push(studentId);
    const student = db.prepare('SELECT * FROM users WHERE id = ?').get(studentId);

    const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
    const azadToken = jwt.sign({ id: azadUser.id, username: azadUser.username, role: azadUser.role }, jwtSecret, { expiresIn: '1h' });
    const studentToken = jwt.sign({ id: student.id, username: student.username, role: student.role }, jwtSecret, { expiresIn: '1h' });

    const dreamToken = `consent_tok_${ts}`;
    const session = dreamSessions.create(dreamToken, `هیوا_${ts}`, 'male', { age: 30, city: 'هەولێر', profession: 'مامۆستا' });
    const sid = Number(session.id);
    createdSessionIds.push(sid);
    dreamMessages.create(sid, 'dreamer', `هیوا_${ts}`, 'پەیامی دەنگی', 'voice', '/uploads/fake.webm');

    // Guest / regular student denied from requesting consent
    assert.equal((await fetch(`${BASE_URL}/api/dream/admin/session/${sid}/request-publish-consent`, { method: 'POST' })).status, 401);
    assert.equal((await fetch(`${BASE_URL}/api/dream/admin/session/${sid}/request-publish-consent`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${studentToken}` }
    })).status, 403);

    // Admin requests publish consent
    const reqRes = await fetch(`${BASE_URL}/api/dream/admin/session/${sid}/request-publish-consent`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${azadToken}` }
    });
    assert.equal(reqRes.status, 200);
    const reqData = await reqRes.json();
    assert.equal(reqData.success, true);
    assert.equal(reqData.publish_consent, 'pending');
    assert.equal(reqData.message.type, 'publish_consent');
    assert.ok(reqData.message.content.includes('بڵاو بکەینەوە بە نوسین بۆ سوودی گشتی'));

    // Unauthenticated dreamer denied
    assert.equal((await fetch(`${BASE_URL}/api/dream/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: reqData.message.id, decision: 'agreed' })
    })).status, 401);

    // Invalid decision rejected
    assert.equal((await fetch(`${BASE_URL}/api/dream/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dream-token': dreamToken },
      body: JSON.stringify({ messageId: reqData.message.id, decision: 'maybe' })
    })).status, 400);

    // Dreamer agrees -> reflected on both dreamer session and admin messages
    const agreeRes = await fetch(`${BASE_URL}/api/dream/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dream-token': dreamToken },
      body: JSON.stringify({ messageId: reqData.message.id, decision: 'agreed' })
    });
    assert.equal(agreeRes.status, 200);
    assert.equal((await agreeRes.json()).publish_consent, 'agreed');

    const adminMsgsRes = await (await fetch(`${BASE_URL}/api/dream/admin/session/${sid}/messages`, {
      headers: { 'Authorization': `Bearer ${azadToken}` }
    })).json();
    assert.equal(adminMsgsRes.session.publish_consent, 'agreed');
    assert.equal(adminMsgsRes.messages.find(m => Number(m.id) === Number(reqData.message.id)).consent_status, 'agreed');

    // Declined flow also persists accurately
    const declineRes = await fetch(`${BASE_URL}/api/dream/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dream-token': dreamToken },
      body: JSON.stringify({ messageId: reqData.message.id, decision: 'declined' })
    });
    assert.equal(declineRes.status, 200);
    assert.equal((await declineRes.json()).publish_consent, 'declined');
    const afterDecline = dreamSessions.findById(sid);
    assert.equal(afterDecline.publish_consent, 'declined');
  } finally {
    for (const sid of createdSessionIds) {
      db.prepare('DELETE FROM dream_messages WHERE session_id = ?').run(Number(sid));
      db.prepare('DELETE FROM dream_sessions WHERE id = ?').run(Number(sid));
    }
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
    }
  }
});

test('Site visitor statistics track online now, today, total visits with bot filtering and clean HTML wiring', async () => {
  const testClientId = `test_visitor_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const testTabId = `tab_${Date.now()}`;
  const browserUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

  try {
    // Public pages load site-stats.js and sage-pattern.css, and omit public comments widget across all 5 subpage sections
    for (const route of ['/', '/faq', '/feedback', '/dreams', '/poems', '/articles']) {
      const html = await (await fetch(`${BASE_URL}${route}`)).text();
      assert.ok(html.includes('/js/site-stats.js'), `${route} missing /js/site-stats.js`);
      assert.ok(html.includes('/css/sage-pattern.css'), `${route} missing /css/sage-pattern.css`);
      if (route !== '/') {
        assert.ok(!html.includes('/js/post-comments.js'), `${route} must not include public comments widget`);
      }
    }
    assert.equal((await fetch(`${BASE_URL}/images/pryaska-sage-pattern.webp`)).status, 200);

    const beforeRes = await fetch(`${BASE_URL}/api/site-stats`);
    assert.equal(beforeRes.status, 200);
    const before = await beforeRes.json();
    assert.equal(before.success, true);
    assert.equal(typeof before.online, 'number');
    assert.equal(typeof before.today, 'number');
    assert.equal(typeof before.total, 'number');

    // Bot User-Agent must NOT inflate daily or total counters
    const botPingRes = await fetch(`${BASE_URL}/api/site-stats/ping`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)'
      },
      body: JSON.stringify({ client_id: `${testClientId}_bot`, tab_id: testTabId })
    });
    assert.equal(botPingRes.status, 200);
    const botData = await botPingRes.json();
    assert.equal(botData.today, before.today);
    assert.equal(botData.total, before.total);

    // Real browser ping increments today & total by 1 and counts visitor as online
    const pingRes = await fetch(`${BASE_URL}/api/site-stats/ping`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': browserUA,
        'x-client-id': testClientId
      },
      body: JSON.stringify({ client_id: testClientId, tab_id: testTabId })
    });
    assert.equal(pingRes.status, 200);
    const pingData = await pingRes.json();
    assert.equal(pingData.success, true);
    assert.ok(pingData.online >= 1, 'online count should be >= 1 while visitor is active');
    assert.equal(pingData.today, before.today + 1);
    assert.equal(pingData.total, before.total + 1);

    // Second ping from same visitor on same day updates heartbeat without inflating daily/total counts
    const ping2Data = await (await fetch(`${BASE_URL}/api/site-stats/ping`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': browserUA,
        'x-client-id': testClientId
      },
      body: JSON.stringify({ client_id: testClientId, tab_id: testTabId })
    })).json();
    assert.equal(ping2Data.today, before.today + 1);
    assert.equal(ping2Data.total, before.total + 1);

    // Leave beacon cleans up active online tab
    const leaveRes = await fetch(`${BASE_URL}/api/site-stats/leave`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': testClientId
      },
      body: JSON.stringify({ client_id: testClientId, tab_id: testTabId })
    });
    assert.equal(leaveRes.status, 200);

    const afterLeave = await (await fetch(`${BASE_URL}/api/site-stats`)).json();
    assert.ok(afterLeave.online < pingData.online || afterLeave.online === before.online);
  } finally {
    try {
      db.prepare('DELETE FROM site_daily_visits WHERE visitor_key = ?').run(`c:${testClientId}`);
      db.prepare('DELETE FROM site_daily_visits WHERE visitor_key = ?').run(`c:${testClientId}_bot`);
    } catch (e) {}
  }
});

test('Dream admin can edit text messages and updated text syncs across admin and dreamer views', async () => {
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const suf = Date.now();
  const createdUserIds = [];
  const createdSessionIds = [];

  try {
    let azadUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR id = 6 LIMIT 1").get();
    if (!azadUser) {
      const azadRes = db.prepare(`
        INSERT INTO users (username, password_hash, full_name, gender, role, status, is_blocked, created_at)
        VALUES (?, 'hash', ?, 'male', 'super_admin', 'approved', 0, ?)
      `).run('azad', 'ئازادی موعەبیر', suf);
      createdUserIds.push(Number(azadRes.lastInsertRowid));
      azadUser = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(azadRes.lastInsertRowid));
    }

    const studRes = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, gender, role, status, is_blocked, created_at)
      VALUES (?, 'hash', 'قوتابی_ئیدیت', 'male', 'student', 'approved', 0, ?)
    `).run(`قوتابی_ئیدیت_${suf}`, suf);
    const studId = Number(studRes.lastInsertRowid);
    createdUserIds.push(studId);

    const azadToken = jwt.sign({ id: azadUser.id, username: azadUser.username, role: azadUser.role }, jwtSecret, { expiresIn: '1h' });
    const studToken = jwt.sign({ id: studId, username: `قوتابی_ئیدیت_${suf}`, role: 'student' }, jwtSecret, { expiresIn: '1h' });

    const dreamToken = `edit_tok_${suf}`;
    const createdSess = dreamSessions.create(dreamToken, `کارزان_${suf}`, 'male', { age: 27, city: 'هەولێر', profession: 'ئەندازیار' });
    const sid = Number(createdSess.id);
    createdSessionIds.push(sid);

    const voiceMsg = dreamMessages.create(sid, 'dreamer', 'کارزان', 'پەیامی دەنگی', 'voice', '/uploads/fake.webm', 0);
    const staffMsg = dreamMessages.create(sid, 'super_admin', 'ئازادی موعەبیر', 'دەقی پێش ئیدیت', 'text', null, 0);

    // Non-staff denied
    assert.equal((await fetch(`${BASE_URL}/api/dream/admin/message/${staffMsg.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${studToken}` },
      body: JSON.stringify({ content: 'دەستکاری نایاسایی' })
    })).status, 403);

    // Voice message cannot be text-edited
    assert.equal((await fetch(`${BASE_URL}/api/dream/admin/message/${voiceMsg.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({ content: 'نابێ' })
    })).status, 400);

    // Empty text rejected
    assert.equal((await fetch(`${BASE_URL}/api/dream/admin/message/${staffMsg.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({ content: '   ' })
    })).status, 400);

    // Valid edit succeeds and updates both admin and dreamer views
    const editRes = await fetch(`${BASE_URL}/api/dream/admin/message/${staffMsg.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({ content: 'لێکدانەوەی نوێکراوە بە دروستی 🌸' })
    });
    assert.equal(editRes.status, 200);
    const editData = await editRes.json();
    assert.equal(editData.success, true);
    assert.equal(editData.message.content, 'لێکدانەوەی نوێکراوە بە دروستی 🌸');
    assert.ok(editData.message.edited_at > 0);

    const dreamerView = await (await fetch(`${BASE_URL}/api/dream/session`, {
      headers: { 'x-dream-token': dreamToken }
    })).json();
    const updatedDreamerMsg = (dreamerView.messages || []).find(m => Number(m.id) === Number(staffMsg.id));
    assert.ok(updatedDreamerMsg);
    assert.equal(updatedDreamerMsg.content, 'لێکدانەوەی نوێکراوە بە دروستی 🌸');
    assert.ok(updatedDreamerMsg.edited_at > 0);

    const adminView = await (await fetch(`${BASE_URL}/api/dream/admin/session/${sid}/messages`, {
      headers: { 'Authorization': `Bearer ${azadToken}` }
    })).json();
    const updatedAdminMsg = (adminView.messages || []).find(m => Number(m.id) === Number(staffMsg.id));
    assert.ok(updatedAdminMsg);
    assert.equal(updatedAdminMsg.content, 'لێکدانەوەی نوێکراوە بە دروستی 🌸');
    assert.ok(updatedAdminMsg.edited_at > 0);
  } finally {
    for (const sid of createdSessionIds) {
      db.prepare('DELETE FROM dream_messages WHERE session_id = ?').run(Number(sid));
      db.prepare('DELETE FROM dream_sessions WHERE id = ?').run(Number(sid));
    }
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
    }
  }
});

test('Timed questions and official answers support optional audio, image, and video media securely', async () => {
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const suf = Date.now();
  const createdUserIds = [];
  const createdQuestionIds = [];
  const uploadedFiles = [];

  try {
    let azadUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR id = 6 LIMIT 1").get();
    if (!azadUser) {
      const azadRes = db.prepare(`
        INSERT INTO users (username, password_hash, full_name, gender, role, status, is_blocked, created_at)
        VALUES (?, 'hash', ?, 'male', 'super_admin', 'approved', 0, ?)
      `).run('azad', 'ئازادی موعەبیر', suf);
      createdUserIds.push(Number(azadRes.lastInsertRowid));
      azadUser = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(azadRes.lastInsertRowid));
    }

    const studRes = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, gender, role, status, is_blocked, created_at)
      VALUES (?, 'hash', 'قوتابی_میدیا', 'male', 'student', 'approved', 0, ?)
    `).run(`قوتابی_میدیا_${suf}`, suf);
    const studId = Number(studRes.lastInsertRowid);
    createdUserIds.push(studId);

    const azadToken = jwt.sign({ id: azadUser.id, username: azadUser.username, role: azadUser.role }, jwtSecret, { expiresIn: '1h' });
    const studToken = jwt.sign({ id: studId, username: `قوتابی_میدیا_${suf}`, role: 'student' }, jwtSecret, { expiresIn: '1h' });

    // 1. Students cannot upload timed question media
    const fdForbidden = new FormData();
    fdForbidden.append('media', new Blob(['ID3fake'], { type: 'audio/mpeg' }), 'q-voice.mp3');
    const forbidRes = await fetch(`${BASE_URL}/api/chat/question/upload-media`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${studToken}` },
      body: fdForbidden
    });
    assert.equal(forbidRes.status, 403);

    // 2. Admin uploads valid audio file for question
    const fdAudio = new FormData();
    fdAudio.append('media', new Blob(['ID3fake-audio-data'], { type: 'audio/mpeg' }), 'q-voice.mp3');
    const upRes = await fetch(`${BASE_URL}/api/chat/question/upload-media`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${azadToken}` },
      body: fdAudio
    });
    assert.equal(upRes.status, 200);
    const upData = await upRes.json();
    assert.equal(upData.success, true);
    assert.equal(upData.media_type, 'audio');
    assert.ok(upData.url.startsWith('/uploads/'));
    uploadedFiles.push(path.join(__dirname, '..', 'public', upData.url));

    // 3. Empty text + empty media still rejected
    const emptyRes = await fetch(`${BASE_URL}/api/chat/question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({ question_text: '   ', duration_minutes: 5 })
    });
    assert.equal(emptyRes.status, 400);

    // 4. Create audio-only question + audio & image model answer
    const qRes = await fetch(`${BASE_URL}/api/chat/question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({
        question_text: '',
        duration_minutes: 5,
        question_audio_url: upData.url,
        question_audio_duration: 18,
        answer_audio_url: upData.url,
        answer_audio_duration: 24,
        answer_image_url: upData.url
      })
    });
    assert.equal(qRes.status, 201);
    const qData = await qRes.json();
    assert.equal(qData.success, true);
    const qId = Number(qData.question.id);
    createdQuestionIds.push(qId);
    assert.equal(qData.question.question_audio_url, upData.url);
    assert.equal(qData.question.question_audio_duration, 18);
    assert.equal(qData.question.answer_audio_url, upData.url);

    // 5. Active question shows question media to students, but hides answer media while unrevealed
    const studActive = await (await fetch(`${BASE_URL}/api/chat/active-question`, {
      headers: { 'Authorization': `Bearer ${studToken}` }
    })).json();
    const studQ = (studActive.today_questions || []).find(item => Number(item.id) === qId);
    assert.ok(studQ);
    assert.equal(studQ.question_audio_url, upData.url);
    assert.equal(studQ.answer_audio_url, '');
    assert.equal(studQ.answer_image_url, '');

    // 6. Archive also hides answer media from students until revealed, then shows after reveal
    const archBefore = await (await fetch(`${BASE_URL}/api/chat/questions/archive`, {
      headers: { 'Authorization': `Bearer ${studToken}` }
    })).json();
    const archRowBefore = (archBefore.questions || []).find(item => Number(item.id) === qId);
    assert.ok(archRowBefore);
    assert.equal(archRowBefore.answer_audio_url, '');

    const revRes = await fetch(`${BASE_URL}/api/chat/question/reveal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({ question_id: qId })
    });
    assert.equal(revRes.status, 200);

    const archAfter = await (await fetch(`${BASE_URL}/api/chat/questions/archive`, {
      headers: { 'Authorization': `Bearer ${studToken}` }
    })).json();
    const archRowAfter = (archAfter.questions || []).find(item => Number(item.id) === qId);
    assert.ok(archRowAfter);
    assert.equal(archRowAfter.answer_audio_url, upData.url);
    assert.equal(archRowAfter.answer_audio_duration, 24);
  } finally {
    for (const qid of createdQuestionIds) {
      db.prepare('DELETE FROM messages WHERE question_id = ?').run(Number(qid));
      db.prepare('DELETE FROM star_awards WHERE question_id = ?').run(Number(qid));
      db.prepare('DELETE FROM question_submissions WHERE question_id = ?').run(Number(qid));
      db.prepare('DELETE FROM questions WHERE id = ?').run(Number(qid));
    }
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
    }
    for (const f of uploadedFiles) {
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (e) {}
    }
  }
});

test('Timed questions can target multiple selected classrooms and reveal across all targeted rooms', async () => {
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const suf = Date.now();
  const createdUserIds = [];
  const createdQuestionIds = [];
  const createdRoomIds = [];

  try {
    let azadUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR id = 6 LIMIT 1").get();
    if (!azadUser) {
      const azadRes = db.prepare(`
        INSERT INTO users (username, password_hash, full_name, gender, role, status, is_blocked, created_at)
        VALUES (?, 'hash', ?, 'male', 'super_admin', 'approved', 0, ?)
      `).run('azad', 'ئازادی موعەبیر', suf);
      createdUserIds.push(Number(azadRes.lastInsertRowid));
      azadUser = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(azadRes.lastInsertRowid));
    }

    const r1 = db.prepare("INSERT INTO classrooms (name, description, icon, created_at) VALUES (?, 'test', 'fa-school', ?)").run(`گروپی تاقیکردنەوە ١_${suf}`, suf);
    const r2 = db.prepare("INSERT INTO classrooms (name, description, icon, created_at) VALUES (?, 'test', 'fa-school', ?)").run(`گروپی تاقیکردنەوە ٢_${suf}`, suf);
    const r3 = db.prepare("INSERT INTO classrooms (name, description, icon, created_at) VALUES (?, 'test', 'fa-school', ?)").run(`گروپی بێبەش_${suf}`, suf);
    const roomA = Number(r1.lastInsertRowid);
    const roomB = Number(r2.lastInsertRowid);
    const roomC = Number(r3.lastInsertRowid);
    createdRoomIds.push(roomA, roomB, roomC);

    const azadToken = jwt.sign({ id: azadUser.id, username: azadUser.username, role: azadUser.role }, jwtSecret, { expiresIn: '1h' });

    const qRes = await fetch(`${BASE_URL}/api/chat/question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({
        question_text: `پرسیاری هاوبەش_${suf}`,
        duration_minutes: 5,
        target_room_ids: [roomA, roomB]
      })
    });
    assert.equal(qRes.status, 201);
    const qData = await qRes.json();
    const qId = Number(qData.question.id);
    createdQuestionIds.push(qId);
    assert.deepEqual(qData.target_room_ids, [roomA, roomB]);
    assert.equal((qData.messages || []).length, 2);

    // Room A & Room B both see the active question; Room C does not
    const activeA = await (await fetch(`${BASE_URL}/api/chat/active-question?room_id=${roomA}`, {
      headers: { 'Authorization': `Bearer ${azadToken}` }
    })).json();
    const activeB = await (await fetch(`${BASE_URL}/api/chat/active-question?room_id=${roomB}`, {
      headers: { 'Authorization': `Bearer ${azadToken}` }
    })).json();
    const activeC = await (await fetch(`${BASE_URL}/api/chat/active-question?room_id=${roomC}`, {
      headers: { 'Authorization': `Bearer ${azadToken}` }
    })).json();

    assert.ok((activeA.today_questions || []).some(q => Number(q.id) === qId));
    assert.ok((activeB.today_questions || []).some(q => Number(q.id) === qId));
    assert.ok(!(activeC.today_questions || []).some(q => Number(q.id) === qId));

    // Reveal creates revealed_submissions message in both Room A and Room B
    const revRes = await fetch(`${BASE_URL}/api/chat/question/reveal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({ question_id: qId })
    });
    assert.equal(revRes.status, 200);

    const revMsgs = db.prepare("SELECT room_id FROM messages WHERE question_id = ? AND type = 'revealed_submissions'").all(qId);
    const revRoomIds = revMsgs.map(m => Number(m.room_id)).sort((a, b) => a - b);
    assert.deepEqual(revRoomIds, [roomA, roomB].sort((a, b) => a - b));
  } finally {
    for (const qid of createdQuestionIds) {
      db.prepare('DELETE FROM messages WHERE question_id = ?').run(Number(qid));
      db.prepare('DELETE FROM star_awards WHERE question_id = ?').run(Number(qid));
      db.prepare('DELETE FROM question_submissions WHERE question_id = ?').run(Number(qid));
      db.prepare('DELETE FROM questions WHERE id = ?').run(Number(qid));
    }
    for (const rid of createdRoomIds) {
      db.prepare('DELETE FROM messages WHERE room_id = ?').run(Number(rid));
      db.prepare('DELETE FROM classrooms WHERE id = ?').run(Number(rid));
    }
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
    }
  }
});

test('Approving pending applicant updates role/status and triggers WhatsApp acceptance message cleanly', async () => {
  try { require('dotenv').config(); } catch (e) {}
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const suf = Date.now();
  const createdUserIds = [];

  try {
    const sampleUser = {
      full_name: 'ئارام کوردی مەحمود',
      username: `خوێندکار_${suf}`,
      phone: '07701234567'
    };
    const msgText = buildApprovalWhatsAppMessage(sampleUser);
    assert.ok(msgText.includes('وەرگیراویت'));
    assert.ok(msgText.includes('ئارام کوردی مەحمود'));
    assert.ok(msgText.includes(sampleUser.username));
    assert.ok(msgText.includes('https://pryaska.net'));

    const missingPhoneRes = await sendWhatsAppApprovalNotice({ full_name: 'تێست', username: 'تێست', phone: '' });
    assert.equal(missingPhoneRes.success, false);
    assert.equal(missingPhoneRes.invalidPhone, true);

    const disconnectedRes = await sendWhatsAppApprovalNotice(sampleUser);
    assert.equal(disconnectedRes.success, false);
    assert.equal(disconnectedRes.notConnected, true);

    let adminUser = db.prepare("SELECT * FROM users WHERE role = 'super_admin' LIMIT 1").get();
    if (!adminUser) {
      const aRes = db.prepare(`
        INSERT INTO users (username, password_hash, full_name, gender, role, status, is_blocked, created_at)
        VALUES (?, 'hash', ?, 'male', 'super_admin', 'approved', 0, ?)
      `).run(`ئەدمین_واتساپ_${suf}`, 'هێمن طه', suf);
      createdUserIds.push(Number(aRes.lastInsertRowid));
      adminUser = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(aRes.lastInsertRowid));
    }
    const adminToken = jwt.sign({ id: adminUser.id, username: adminUser.username, role: adminUser.role }, jwtSecret, { expiresIn: '1h' });

    const pendingId = users.create(`تێست_پەسەند_${suf}`, 'hash', 'تێست خوێندکار بەڕێز', 'male', 'student', 'pending', {
      phone: '07701234567'
    });
    createdUserIds.push(Number(pendingId));

    const approveRes = await fetch(`${BASE_URL}/api/admin/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ user_id: pendingId, role: 'student' })
    });
    assert.equal(approveRes.status, 200);
    const approveData = await approveRes.json();
    assert.equal(approveData.success, true);
    assert.ok(approveData.whatsapp);
    assert.equal(approveData.whatsapp.notConnected, true);
    assert.equal(approveData.whatsapp.skipped, undefined);

    const updatedUser = db.prepare('SELECT status, role FROM users WHERE id = ?').get(pendingId);
    assert.equal(updatedUser.status, 'approved');
    assert.equal(updatedUser.role, 'student');

    // Re-approving an already approved user must skip sending a duplicate WhatsApp message
    const reApproveRes = await fetch(`${BASE_URL}/api/admin/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ user_id: pendingId, role: 'student' })
    });
    assert.equal(reApproveRes.status, 200);
    const reApproveData = await reApproveRes.json();
    assert.equal(reApproveData.success, true);
    assert.equal(reApproveData.whatsapp.skipped, true);
  } finally {
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
    }
  }
});

test('Dream chat supports text & voice replies with teacher alias masking, edit sync, and cross-session security', async () => {
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const suf = Date.now();
  const createdUserIds = [];
  const createdSessionIds = [];
  const uploadedFiles = [];

  try {
    let azadUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR id = 6 LIMIT 1").get();
    if (!azadUser) {
      const azadRes = db.prepare(`
        INSERT INTO users (username, password_hash, full_name, gender, role, status, is_blocked, created_at)
        VALUES (?, 'hash', ?, 'male', 'super_admin', 'approved', 0, ?)
      `).run('azad', 'ئازادی موعەبیر', suf);
      createdUserIds.push(Number(azadRes.lastInsertRowid));
      azadUser = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(azadRes.lastInsertRowid));
    }
    const azadToken = jwt.sign({ id: azadUser.id, username: azadUser.username, role: azadUser.role }, jwtSecret, { expiresIn: '1h' });

    const dreamToken = `dream-reply-tok-${suf}`;
    const otherToken = `dream-reply-other-${suf}`;
    const sess1 = dreamSessions.create(dreamToken, 'ڕۆژان تێست', 'female', {
      age: 26,
      marital_status: 'married',
      city: 'سلێمانی',
      profession: 'مامۆستا'
    });
    const sess2 = dreamSessions.create(otherToken, 'ئارام تر', 'male', {
      age: 30,
      marital_status: 'single',
      city: 'هەولێر',
      profession: 'ئەندازیار'
    });
    const sid = Number(sess1.id);
    const otherSid = Number(sess2.id);
    createdSessionIds.push(sid, otherSid);

    const dreamerVoice = dreamMessages.create(sid, 'dreamer', 'ڕۆژان تێست', 'پەیامی دەنگی (0:12)', 'voice', `/uploads/seed-voice-${suf}.webm`);
    const secretCall = dreamMessages.create(sid, 'dreamer', 'ڕۆژان تێست', 'تۆماری پەیوەندی نهێنی', 'voice', `/uploads/seed-secret-${suf}.webm`, 1);
    const otherMsg = dreamMessages.create(otherSid, 'dreamer', 'ئارام تر', 'پەیامی دانیشتنی تر', 'text');

    // 1. Admin text reply to dreamer voice message
    const adminTextRes = await fetch(`${BASE_URL}/api/dream/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({
        sessionId: sid,
        content: 'سڵاو، خەونەکەت خێر و خۆشییە ان شاء الله',
        reply_to_id: dreamerVoice.id
      })
    });
    assert.equal(adminTextRes.status, 200);
    const adminTextData = await adminTextRes.json();
    assert.equal(adminTextData.success, true);
    assert.equal(Number(adminTextData.message.reply_to_id), Number(dreamerVoice.id));
    assert.equal(adminTextData.message.reply_to_type, 'voice');
    assert.equal(adminTextData.message.reply_to_sender, 'ڕۆژان تێست');

    const adminMsgId = Number(adminTextData.message.id);

    // 2. Dreamer text reply MUST be rejected (strictly voice-only)
    const dreamerTextRes = await fetch(`${BASE_URL}/api/dream/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dream-token': dreamToken },
      body: JSON.stringify({
        content: 'زۆر سوپاس بۆ ڕوونکردنەوەکەت',
        reply_to_id: adminMsgId
      })
    });
    assert.equal(dreamerTextRes.status, 403);
    const dreamerTextErr = await dreamerTextRes.json();
    assert.equal(dreamerTextErr.voiceOnly, true);

    // 3. Admin voice reply to dreamer voice message
    const adminVoiceForm = new FormData();
    adminVoiceForm.append('voice', new Blob([Buffer.from('dummy-webm-audio-data')], { type: 'audio/webm' }), `admin-reply-${suf}.webm`);
    adminVoiceForm.append('duration', '0:07');
    adminVoiceForm.append('sessionId', String(sid));
    adminVoiceForm.append('reply_to_id', String(dreamerVoice.id));
    const adminVoiceRes = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${azadToken}` },
      body: adminVoiceForm
    });
    assert.equal(adminVoiceRes.status, 200);
    const adminVoiceData = await adminVoiceRes.json();
    if (adminVoiceData.message && adminVoiceData.message.attachment_url) {
      uploadedFiles.push(path.join(__dirname, '..', 'public', adminVoiceData.message.attachment_url.replace(/^\/+/, '')));
    }
    assert.equal(adminVoiceData.message.type, 'voice');
    assert.equal(Number(adminVoiceData.message.reply_to_id), Number(dreamerVoice.id));
    assert.equal(adminVoiceData.message.reply_to_type, 'voice');

    // 4. Dreamer voice reply to admin text message (sender alias masked!)
    const dreamerVoiceForm = new FormData();
    dreamerVoiceForm.append('voice', new Blob([Buffer.from('dummy-webm-audio-data-2')], { type: 'audio/webm' }), `dreamer-reply-${suf}.webm`);
    dreamerVoiceForm.append('duration', '0:05');
    dreamerVoiceForm.append('reply_to_id', String(adminMsgId));
    const dreamerVoiceRes = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': dreamToken },
      body: dreamerVoiceForm
    });
    assert.equal(dreamerVoiceRes.status, 200);
    const dreamerVoiceData = await dreamerVoiceRes.json();
    if (dreamerVoiceData.message && dreamerVoiceData.message.attachment_url) {
      uploadedFiles.push(path.join(__dirname, '..', 'public', dreamerVoiceData.message.attachment_url.replace(/^\/+/, '')));
    }
    const dreamerVoiceReplyId = Number(dreamerVoiceData.message.id);
    assert.equal(dreamerVoiceData.message.type, 'voice');
    assert.equal(Number(dreamerVoiceData.message.reply_to_id), adminMsgId);
    assert.ok(String(dreamerVoiceData.message.reply_to_sender || '').includes('مامۆستا'));
    assert.ok(!String(dreamerVoiceData.message.reply_to_sender || '').includes(azadUser.full_name || 'ئازادی موعەبیر'));

    // 5. Security guards: cross-session IDOR and secret recording replies must be rejected on upload-voice
    const badVoiceReplyForm = new FormData();
    badVoiceReplyForm.append('voice', new Blob([Buffer.from('dummy-bad-voice')], { type: 'audio/webm' }), `bad-reply-${suf}.webm`);
    badVoiceReplyForm.append('duration', '0:02');
    badVoiceReplyForm.append('reply_to_id', String(otherMsg.id));
    const badVoiceRes = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': dreamToken },
      body: badVoiceReplyForm
    });
    assert.equal(badVoiceRes.status, 400);

    const secretVoiceReplyForm = new FormData();
    secretVoiceReplyForm.append('voice', new Blob([Buffer.from('dummy-secret-voice')], { type: 'audio/webm' }), `secret-reply-${suf}.webm`);
    secretVoiceReplyForm.append('duration', '0:02');
    secretVoiceReplyForm.append('reply_to_id', String(secretCall.id));
    const secretVoiceRes = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': dreamToken },
      body: secretVoiceReplyForm
    });
    assert.equal(secretVoiceRes.status, 400);

    // 6. Edit sync + persisted admin/dreamer views
    const editRes = await fetch(`${BASE_URL}/api/dream/admin/message/${adminMsgId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${azadToken}` },
      body: JSON.stringify({ content: 'لێکدانەوەی نوێکراوی خەونەکەت ✨' })
    });
    assert.equal(editRes.status, 200);

    const dreamerSessionData = await (await fetch(`${BASE_URL}/api/dream/session`, {
      headers: { 'x-dream-token': dreamToken }
    })).json();
    const quotedInDreamer = (dreamerSessionData.messages || []).find(m => Number(m.id) === dreamerVoiceReplyId);
    assert.ok(quotedInDreamer);
    assert.equal(quotedInDreamer.reply_to_content, 'لێکدانەوەی نوێکراوی خەونەکەت ✨');
    assert.ok(String(quotedInDreamer.reply_to_sender || '').includes('مامۆستا'));
    assert.ok(!String(quotedInDreamer.reply_to_sender || '').includes(azadUser.full_name || 'ئازادی موعەبیر'));
    assert.equal((dreamerSessionData.messages || []).some(m => Number(m.is_secret_recording) === 1), false);

    const adminSessionData = await (await fetch(`${BASE_URL}/api/dream/admin/session/${sid}/messages`, {
      headers: { 'Authorization': `Bearer ${azadToken}` }
    })).json();
    const quotedInAdmin = (adminSessionData.messages || []).find(m => Number(m.id) === dreamerVoiceReplyId);
    assert.ok(quotedInAdmin);
    assert.equal(quotedInAdmin.reply_to_content, 'لێکدانەوەی نوێکراوی خەونەکەت ✨');

    // 7. Static HTML / CSS / JS assertions
    const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');
    const heritageCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'app-heritage.css'), 'utf8');
    const darkCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'app-dark-theme.css'), 'utf8');

    assert.ok(indexHtml.includes('id="dreamAdminReplyPreviewBar"'));
    assert.ok(indexHtml.includes('id="dreamerReplyPreviewBar"'));
    assert.ok(appJs.includes('bindDreamMessageReplyGestures'));
    assert.ok(appJs.includes('وەڵامدانەوە'));
    assert.ok(appJs.includes('reply_to_id'));
    assert.ok(appJs.includes('dream-reply-quote'));
    assert.ok(heritageCss.includes('.dream-reply-quote') && heritageCss.includes('.dream-inline-reply-btn'));
    assert.ok(darkCss.includes('.dream-reply-quote') && darkCss.includes('.dream-inline-reply-btn'));
  } finally {
    for (const filePath of uploadedFiles) {
      try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch (e) {}
    }
    for (const sid of createdSessionIds) {
      db.prepare('DELETE FROM dream_messages WHERE session_id = ?').run(Number(sid));
      db.prepare('DELETE FROM dream_sessions WHERE id = ?').run(Number(sid));
    }
    for (const id of createdUserIds) {
      db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
    }
  }
});

test('Public pages (dreams, articles, feedback, poems, faq) and global search have complete Dark Mode coverage', () => {
  const pubDir = path.join(__dirname, '..', 'public');
  const darkCss = fs.readFileSync(path.join(pubDir, 'css', 'app-dark-theme.css'), 'utf8');
  const globalSearchJs = fs.readFileSync(path.join(pubDir, 'js', 'global-search.js'), 'utf8');
  const dreamsHtml = fs.readFileSync(path.join(pubDir, 'dreams.html'), 'utf8');
  const articlesHtml = fs.readFileSync(path.join(pubDir, 'articles.html'), 'utf8');

  // Dreams inline styles must stay scoped to light mode so dark cards/modals never turn beige
  assert.ok(!dreamsHtml.includes('\n    .glass-card, .fb-post-card, .modal-content {'));
  assert.ok(dreamsHtml.includes('html:not(.dark) .glass-card, html:not(.dark) .fb-post-card, html:not(.dark) .modal-content {'));
  assert.ok(dreamsHtml.includes('html:not(.dark) #modalNewDreamPost .modal-content'));

  // Articles hero pills have dark-mode targets
  assert.ok(articlesHtml.includes('id="articlesCountBadge"'));
  assert.ok(articlesHtml.includes('id="articlesAudienceBadge"'));

  // All 5 subpages reference synced dark theme & global search assets
  ['dreams.html', 'articles.html', 'feedback.html', 'poems.html', 'faq.html'].forEach((file) => {
    const html = fs.readFileSync(path.join(pubDir, file), 'utf8');
    assert.ok(html.includes('/css/app-dark-theme.min.css?v=46.0'), `${file} missing updated dark CSS version`);
    assert.ok(html.includes('/js/global-search.js?v=4.3'), `${file} missing updated global search version`);
  });

  // Dark theme stylesheet covers feedback body box, dreams fb-post-card, articles badges, reactions & dropdown
  assert.ok(darkCss.includes('.fb-post-card'));
  assert.ok(darkCss.includes('#feedbackFeed'));
  assert.ok(darkCss.includes('.feedback-body-text'));
  assert.ok(darkCss.includes('.article-author-role-badge'));
  assert.ok(darkCss.includes('.article-approved-badge'));
  assert.ok(darkCss.includes('#dialectDropdownMenu'));
  assert.ok(darkCss.includes('.dream-react-pill.is-liked[data-reaction="dua"]'));

  // Global search navbar trigger and dialog support html.dark
  assert.ok(globalSearchJs.includes('html.dark .pgs-trigger-btn'));
  assert.ok(globalSearchJs.includes('html.dark #pryaskaGlobalSearchDialog'));
});

test('Dreamer chat entry buttons display animated oath text and green confirmation state in light and dark modes', () => {
  const pubDir = path.join(__dirname, '..', 'public');
  const indexHtml = fs.readFileSync(path.join(pubDir, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(pubDir, 'js', 'app.js'), 'utf8');
  const heritageCss = fs.readFileSync(path.join(pubDir, 'css', 'app-heritage.css'), 'utf8');
  const darkCss = fs.readFileSync(path.join(pubDir, 'css', 'app-dark-theme.css'), 'utf8');
  const expectedOath = 'سوێند بە اللە تعالی ئەمەی دەیگێڕمەوە تەنهاو تەنها خەون و پرسیاری خۆمە';

  assert.ok(indexHtml.includes('id="btnSubmitDirectDream"'));
  assert.ok(indexHtml.includes('id="btnSubmitDreamAuth"'));
  assert.ok(indexHtml.includes(expectedOath));
  assert.equal((indexHtml.match(new RegExp(expectedOath, 'g')) || []).length >= 2, true);
  assert.ok(indexHtml.includes('dream-oath-btn'));
  assert.ok(indexHtml.includes('grid grid-cols-2 gap-2 sm:gap-2.5'));

  assert.ok(heritageCss.includes('.dream-oath-btn'));
  assert.ok(heritageCss.includes('dreamOathBreathe'));
  assert.ok(heritageCss.includes('.dream-oath-btn.is-oath-confirmed'));
  assert.ok(darkCss.includes('.dream-oath-btn'));
  assert.ok(darkCss.includes('.dream-oath-btn.is-oath-confirmed'));

  assert.ok(appJs.includes('setDreamOathButtonState'));
  assert.ok(appJs.includes('is-oath-confirmed'));
  assert.ok(appJs.includes(expectedOath));
});

test('Dream 24-hour freeze and permanent phone/device block enforce across new attempts and session deletion until unblocked', async () => {
  try { require('dotenv').config(); } catch (e) {}
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const suf = Date.now();
  const phoneDid = `dev_ban_test_${suf}`;
  const phoneFp = `fp_ban_test_${suf}`;
  const otherDid = `dev_other_clean_${suf}`;
  const createdUserIds = [];
  const createdSessionIds = [];
  const createdBanIds = [];

  try {
    let adminUser = db.prepare("SELECT * FROM users WHERE lower(trim(username)) = 'azad' OR role = 'super_admin' LIMIT 1").get();
    if (!adminUser) {
      const uid = Number(db.prepare(
        "INSERT INTO users (username, password_hash, full_name, gender, role, status, is_blocked, created_at) VALUES (?, 'hash', 'ئەدمین بلۆک', 'male', 'super_admin', 'approved', 0, ?)"
      ).run(`ban_admin_${suf}`, suf).lastInsertRowid);
      createdUserIds.push(uid);
      adminUser = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
    }
    const adminToken = jwt.sign({ id: adminUser.id, username: adminUser.username, role: adminUser.role }, jwtSecret, { expiresIn: '1h' });

    // 1. Dreamer starts session from phoneDid + phoneFp
    const startRes = await fetch(`${BASE_URL}/api/dream/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dream-device-id': phoneDid,
        'x-dream-device-fp': phoneFp
      },
      body: JSON.stringify({
        name: 'کەسی_تێست',
        age: 24,
        marital_status: 'single',
        city: 'هەولێر',
        profession: 'خوێندکار',
        gender: 'male',
        isGuestTest: true
      })
    });
    assert.equal(startRes.status, 200);
    const startData = await startRes.json();
    const sid = Number(startData.session.id);
    const dreamToken = startData.token;
    createdSessionIds.push(sid);

    // 2. Staff applies 24-hour freeze
    const freezeRes = await fetch(`${BASE_URL}/api/dream/admin/session/${sid}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ banType: 'freeze_24h', reason: 'تێستی سڕکردنی ٢٤ کاتژمێری' })
    });
    assert.equal(freezeRes.status, 200);
    const freezeData = await freezeRes.json();
    assert.equal(freezeData.success, true);
    assert.equal(freezeData.ban.ban_type, 'freeze_24h');
    createdBanIds.push(Number(freezeData.ban.id));

    // Existing session get blocked (403)
    const getFrozenRes = await fetch(`${BASE_URL}/api/dream/session`, {
      headers: { 'x-dream-token': dreamToken, 'x-dream-device-id': phoneDid, 'x-dream-device-fp': phoneFp }
    });
    assert.equal(getFrozenRes.status, 403);
    const getFrozenData = await getFrozenRes.json();
    assert.equal(getFrozenData.banned, true);
    assert.equal(getFrozenData.banType, 'freeze_24h');

    // Voice upload blocked (403)
    const frozenVoiceForm = new FormData();
    frozenVoiceForm.append('voice', new Blob([Buffer.from('dummy-frozen-voice')], { type: 'audio/webm' }), `frozen-${suf}.webm`);
    frozenVoiceForm.append('duration', '0:03');
    const frozenVoiceRes = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': dreamToken, 'x-dream-device-id': phoneDid, 'x-dream-device-fp': phoneFp },
      body: frozenVoiceForm
    });
    assert.equal(frozenVoiceRes.status, 403);

    // Simulate 25h expiry -> auto-unfrozen
    db.prepare('UPDATE dream_bans SET expires_at = ? WHERE id = ?').run(Date.now() - 1000, Number(freezeData.ban.id));
    const resumedAfterExpiry = await fetch(`${BASE_URL}/api/dream/session`, {
      headers: { 'x-dream-token': dreamToken, 'x-dream-device-id': phoneDid, 'x-dream-device-fp': phoneFp }
    });
    assert.equal(resumedAfterExpiry.status, 200);

    // 3. Staff applies PERMANENT phone block
    const permRes = await fetch(`${BASE_URL}/api/dream/admin/session/${sid}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ banType: 'permanent', reason: 'تێستی بلۆکی هەمیشەیی' })
    });
    assert.equal(permRes.status, 200);
    const permData = await permRes.json();
    assert.equal(permData.ban.ban_type, 'permanent');
    const permBanId = Number(permData.ban.id);
    createdBanIds.push(permBanId);

    // Attempt starting brand-new session with cleared token from same phone (via device_fp or device_id) -> MUST BE BLOCKED 403!
    const newAttemptSamePhone = await fetch(`${BASE_URL}/api/dream/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dream-device-id': phoneDid,
        'x-dream-device-fp': phoneFp
      },
      body: JSON.stringify({
        name: 'ناوێکی تر',
        age: 30,
        marital_status: 'married',
        city: 'سلێمانی',
        profession: 'ئەندازیار',
        gender: 'male',
        isGuestTest: true
      })
    });
    assert.equal(newAttemptSamePhone.status, 403);
    const permErrData = await newAttemptSamePhone.json();
    assert.equal(permErrData.banned, true);
    assert.equal(permErrData.banType, 'permanent');

    // Attempt from a DIFFERENT phone -> MUST BE ALLOWED 200!
    const otherPhoneRes = await fetch(`${BASE_URL}/api/dream/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dream-device-id': otherDid,
        'x-dream-device-fp': `fp_other_${suf}`
      },
      body: JSON.stringify({
        name: 'کەسێکی تر',
        age: 22,
        marital_status: 'single',
        city: 'دهۆک',
        profession: 'مامۆستا',
        gender: 'female',
        isGuestTest: true
      })
    });
    assert.equal(otherPhoneRes.status, 200);
    const otherPhoneData = await otherPhoneRes.json();
    createdSessionIds.push(Number(otherPhoneData.session.id));

    // Delete original session -> permanent ban MUST persist in /api/dream/admin/bans & keep blocking!
    const delRes = await fetch(`${BASE_URL}/api/dream/admin/session/${sid}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(delRes.status, 200);

    const bansListRes = await fetch(`${BASE_URL}/api/dream/admin/bans`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(bansListRes.status, 200);
    const bansListData = await bansListRes.json();
    assert.ok((bansListData.bans || []).some(b => Number(b.id) === permBanId));

    const blockedAfterDelRes = await fetch(`${BASE_URL}/api/dream/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dream-device-id': `fresh_ls_${suf}`,
        'x-dream-device-fp': phoneFp
      },
      body: JSON.stringify({
        name: 'هەوڵی نوێ',
        age: 27,
        marital_status: 'single',
        city: 'هەولێر',
        profession: 'کاسب',
        gender: 'male',
        isGuestTest: true
      })
    });
    assert.equal(blockedAfterDelRes.status, 403);

    // 4. Staff lifts the permanent block -> phone works again!
    const unbanRes = await fetch(`${BASE_URL}/api/dream/admin/ban/${permBanId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(unbanRes.status, 200);

    const unbannedStartRes = await fetch(`${BASE_URL}/api/dream/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dream-device-id': phoneDid,
        'x-dream-device-fp': phoneFp
      },
      body: JSON.stringify({
        name: 'دوای لابردن',
        age: 25,
        marital_status: 'single',
        city: 'سلێمانی',
        profession: 'خوێندکار',
        gender: 'male',
        isGuestTest: true
      })
    });
    assert.equal(unbannedStartRes.status, 200);
    const unbannedStartData = await unbannedStartRes.json();
    createdSessionIds.push(Number(unbannedStartData.session.id));
  } finally {
    for (const bid of createdBanIds) {
      try { db.prepare('DELETE FROM dream_bans WHERE id = ?').run(Number(bid)); } catch (e) {}
    }
    for (const sid of createdSessionIds) {
      try { db.prepare('DELETE FROM dream_messages WHERE session_id = ?').run(Number(sid)); } catch (e) {}
      try { db.prepare('DELETE FROM dream_sessions WHERE id = ?').run(Number(sid)); } catch (e) {}
    }
    for (const uid of createdUserIds) {
      try { db.prepare('DELETE FROM users WHERE id = ?').run(Number(uid)); } catch (e) {}
    }
  }
});

test('Dream voice upload triggers auto Salam greeting on first message and again after 24h of no dreamer messages', async () => {
  initDb();
  const suf = Date.now();
  const uploadedFiles = [];
  let sid = 0;

  try {
    const startRes = await fetch(`${BASE_URL}/api/dream/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dream-device-id': `dev_salam_${suf}` },
      body: JSON.stringify({
        name: 'سڵاو_تێست',
        age: 25,
        marital_status: 'single',
        city: 'سلێمانی',
        profession: 'خوێندکار',
        gender: 'female',
        isGuestTest: true
      })
    });
    assert.equal(startRes.status, 200);
    const startData = await startRes.json();
    sid = Number(startData.session.id);
    const dreamToken = startData.token;

    // 1. First dreamer voice message -> MUST trigger Salam greeting
    const f1 = new FormData();
    f1.append('voice', new Blob([Buffer.from('voice-1')], { type: 'audio/webm' }), `salam1-${suf}.webm`);
    f1.append('duration', '0:04');
    const r1 = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': dreamToken, 'x-dream-device-id': `dev_salam_${suf}` },
      body: f1
    });
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    if (d1?.message?.attachment_url) uploadedFiles.push(path.join(__dirname, '..', 'public', d1.message.attachment_url.replace(/^\/+/, '')));
    assert.equal(Array.isArray(d1.auto_messages), true);
    assert.equal(d1.auto_messages.length, 1);
    assert.equal(d1.auto_messages[0].type, 'auto_greeting');
    assert.ok(String(d1.auto_messages[0].content || '').includes('وَعَلَيْكُمُ السَّلَامُ'));

    // 2. Immediate second voice message (< 24h) -> MUST NOT repeat Salam greeting
    const f2 = new FormData();
    f2.append('voice', new Blob([Buffer.from('voice-2')], { type: 'audio/webm' }), `salam2-${suf}.webm`);
    f2.append('duration', '0:05');
    const r2 = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': dreamToken, 'x-dream-device-id': `dev_salam_${suf}` },
      body: f2
    });
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    if (d2?.message?.attachment_url) uploadedFiles.push(path.join(__dirname, '..', 'public', d2.message.attachment_url.replace(/^\/+/, '')));
    assert.equal(Array.isArray(d2.auto_messages), true);
    assert.equal(d2.auto_messages.length, 0);

    // 3. Backdate all dreamer messages in session by 25 hours -> next voice message triggers Salam again!
    const twentyFiveHoursAgo = Date.now() - (25 * 60 * 60 * 1000);
    db.prepare("UPDATE dream_messages SET created_at = ? WHERE session_id = ? AND sender_type = 'dreamer'")
      .run(twentyFiveHoursAgo, sid);

    const f3 = new FormData();
    f3.append('voice', new Blob([Buffer.from('voice-3')], { type: 'audio/webm' }), `salam3-${suf}.webm`);
    f3.append('duration', '0:06');
    const r3 = await fetch(`${BASE_URL}/api/dream/upload-voice`, {
      method: 'POST',
      headers: { 'x-dream-token': dreamToken, 'x-dream-device-id': `dev_salam_${suf}` },
      body: f3
    });
    assert.equal(r3.status, 200);
    const d3 = await r3.json();
    if (d3?.message?.attachment_url) uploadedFiles.push(path.join(__dirname, '..', 'public', d3.message.attachment_url.replace(/^\/+/, '')));
    assert.equal(Array.isArray(d3.auto_messages), true);
    assert.equal(d3.auto_messages.length, 1);
    assert.equal(d3.auto_messages[0].type, 'auto_greeting');
    assert.ok(String(d3.auto_messages[0].content || '').includes('وَعَلَيْكُمُ السَّلَامُ'));
  } finally {
    for (const fp of uploadedFiles) {
      try { if (fs.existsSync(fp)) fs.unlinkSync(fp); } catch (e) {}
    }
    if (sid) {
      try { db.prepare('DELETE FROM dream_messages WHERE session_id = ?').run(sid); } catch (e) {}
      try { db.prepare('DELETE FROM dream_sessions WHERE id = ?').run(sid); } catch (e) {}
    }
  }
});

test('Classroom chat presence bar tracks live online count and unique 24-hour visitors accurately', async () => {
  try { require('dotenv').config(); } catch (e) {}
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const ts = Date.now();
  const testRoomId = 987654;
  const createdUserIds = [];

  try {
    // 1. Unit checks on classroomVisits deduplication & 24h window
    const u1 = Number(db.prepare("INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, ?, 'hash', 'male', 'student', 'approved', ?)").run(`presence_u1_${ts}`, 'سەردانکەر ١', ts).lastInsertRowid);
    const u2 = Number(db.prepare("INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, ?, 'hash', 'female', 'student', 'approved', ?)").run(`presence_u2_${ts}`, 'سەردانکەر ٢', ts).lastInsertRowid);
    createdUserIds.push(u1, u2);

    const now = Date.now();
    classroomVisits.recordVisit(testRoomId, u1, now - 1000);
    classroomVisits.recordVisit(testRoomId, u1, now); // same user deduplicated
    classroomVisits.recordVisit(testRoomId, u2, now - (25 * 60 * 60 * 1000)); // > 24h ago
    assert.equal(classroomVisits.get24hCount(testRoomId, now - (24 * 60 * 60 * 1000)), 1);

    // 2. HTTP integration checks: /api/chat/messages records visit and returns presence snapshot
    const tokenU2 = jwt.sign({ id: u2, username: `presence_u2_${ts}`, role: 'student' }, jwtSecret, { expiresIn: '1h' });
    const msgRes = await fetch(`${BASE_URL}/api/chat/messages?room_id=${testRoomId}`, {
      headers: { 'Authorization': `Bearer ${tokenU2}` }
    });
    assert.equal(msgRes.status, 200);
    const msgData = await msgRes.json();
    assert.ok(msgData.presence && typeof msgData.presence === 'object');
    assert.equal(msgData.presence.roomId, testRoomId);
    assert.equal(typeof msgData.presence.onlineCount, 'number');
    assert.ok(msgData.presence.visits24h >= 2);

    const presRes = await fetch(`${BASE_URL}/api/chat/presence?room_id=${testRoomId}`, {
      headers: { 'Authorization': `Bearer ${tokenU2}` }
    });
    assert.equal(presRes.status, 200);
    const presData = await presRes.json();
    assert.equal(presData.roomId, testRoomId);
    assert.ok(presData.visits24h >= 2);

    // 3. Frontend HTML & CSS presence pill wiring
    const htmlRes = await fetch(`${BASE_URL}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('id="chatPresenceBar"'));
    assert.ok(html.includes('id="chatOnlineNowCount"'));
    assert.ok(html.includes('id="chatVisitors24hCount"'));
    const heritageCss = await fetch(`${BASE_URL}/css/app-heritage.min.css`).then(r => r.text());
    assert.ok(heritageCss.includes('chat-presence-pill'));
  } finally {
    try { db.prepare('DELETE FROM classroom_visits WHERE room_id = ?').run(testRoomId); } catch (e) {}
    for (const uid of createdUserIds) {
      try { db.prepare('DELETE FROM users WHERE id = ?').run(uid); } catch (e) {}
    }
  }
});

test('Scheduled chat question defers chat placement and notification until publish time arrives', async () => {
  try { require('dotenv').config(); } catch (e) {}
  initDb();
  const jwtSecret = process.env.JWT_SECRET || 'seereen_group_chat_super_secret_key_2026';
  const ts = Date.now();
  const createdQuestionIds = [];
  const createdUserIds = [];

  try {
    const adminRow = db.prepare("SELECT * FROM users WHERE role IN ('super_admin','admin') LIMIT 1").get();
    assert.ok(adminRow, 'Expected admin user');
    const adminToken = jwt.sign({ id: adminRow.id, username: adminRow.username, role: adminRow.role }, jwtSecret, { expiresIn: '1h' });

    const studentId = Number(
      db.prepare("INSERT INTO users (username, full_name, password_hash, gender, role, status, created_at) VALUES (?, ?, 'hash', 'male', 'student', 'approved', ?)")
        .run(`sched_stu_${ts}`, 'فێرخواز تێست', ts).lastInsertRowid
    );
    createdUserIds.push(studentId);
    const studentToken = jwt.sign({ id: studentId, username: `sched_stu_${ts}`, role: 'student' }, jwtSecret, { expiresIn: '1h' });

    // 1. Past/invalid publish_at must return 400 (never silently blast an immediate notification)
    const badSchedRes = await fetch(`${BASE_URL}/api/chat/question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({
        question_text: `پرسیاری هەڵە ${ts}`,
        publish_at: ts - 60000,
        duration_minutes: 5,
        room_id: 1
      })
    });
    assert.equal(badSchedRes.status, 400);

    // 2. Schedule for tomorrow (ISO string supported too!) -> deferred, zero chat messages posted
    const tomorrowIso = new Date(ts + 24 * 60 * 60 * 1000).toISOString();
    const schedRes = await fetch(`${BASE_URL}/api/chat/question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({
        question_text: `پرسیاری میقاتکراو ${ts}`,
        correct_answer: `وەڵام ${ts}`,
        publish_at: tomorrowIso,
        duration_minutes: 10,
        target_room_ids: [1]
      })
    });
    assert.equal(schedRes.status, 201);
    const schedData = await schedRes.json();
    assert.equal(schedData.scheduled, true);
    assert.equal(schedData.notification_deferred, true);
    assert.equal(Number(schedData.question.is_published), 0);
    assert.equal(Number(schedData.question.is_active), 0);
    const qId = Number(schedData.question.id);
    createdQuestionIds.push(qId);

    const msgsBefore = db.prepare("SELECT COUNT(*) as c FROM messages WHERE type = 'question' AND reply_to_id = ?").get(qId);
    assert.equal(msgsBefore.c, 0, 'Scheduled question must not be placed in chat yet');

    // Students must not see unpublished scheduled questions in archive
    const stuArchBefore = await fetch(`${BASE_URL}/api/chat/questions/archive`, {
      headers: { 'Authorization': `Bearer ${studentToken}` }
    }).then(r => r.json());
    assert.equal((stuArchBefore.questions || []).some(q => Number(q.id) === qId), false);

    // 3. When scheduled publish time triggers (publish-now / timer), it lands in chat and becomes published
    const pubRes = await fetch(`${BASE_URL}/api/chat/question/${qId}/publish-now`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.equal(pubRes.status, 200);

    const qAfter = db.prepare('SELECT * FROM questions WHERE id = ?').get(qId);
    assert.equal(Number(qAfter.is_published), 1);
    assert.equal(Number(qAfter.is_active), 1);

    const msgsAfter = db.prepare("SELECT COUNT(*) as c FROM messages WHERE type = 'question' AND reply_to_id = ?").get(qId);
    assert.equal(msgsAfter.c, 1, 'Question must be placed in chat once publish time arrives');

    const stuArchAfter = await fetch(`${BASE_URL}/api/chat/questions/archive`, {
      headers: { 'Authorization': `Bearer ${studentToken}` }
    }).then(r => r.json());
    const foundPublished = (stuArchAfter.questions || []).find(q => Number(q.id) === qId);
    assert.ok(foundPublished, 'Published question appears in student archive');
    assert.equal(foundPublished.correct_answer, null, 'Correct answer stays hidden before reveal');
  } finally {
    for (const qid of createdQuestionIds) {
      try { db.prepare("DELETE FROM messages WHERE type IN ('question','revealed_submissions') AND reply_to_id = ?").run(qid); } catch (e) {}
      try { db.prepare('DELETE FROM question_submissions WHERE question_id = ?').run(qid); } catch (e) {}
      try { db.prepare('DELETE FROM questions WHERE id = ?').run(qid); } catch (e) {}
    }
    for (const uid of createdUserIds) {
      try { db.prepare('DELETE FROM users WHERE id = ?').run(uid); } catch (e) {}
    }
  }
});
