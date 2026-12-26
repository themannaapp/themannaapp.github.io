// Reminders (web push). Version 159.
//   GET  /api/push                -> { ready, key } the public key phones subscribe with
//   POST /api/push   {sub, prefs, tz}  -> saves this phone's subscription and its reminder times
//        prefs = { verse, breakfast, lunch, dinner, log }: each "HH:MM" in the person's own time, or null for off
//   DELETE /api/push {endpoint}   -> stops reminders for this phone
//   GET  /api/push?run=tick       -> called every 5 minutes by Supabase (pg_cron); sends what is due
//   POST /api/push   {notify}     -> friend request, accepted request or cheer: tells the other person's phones (Version 175)
//   prefs also holds water and workout times, plan (7 workout names, Monday first) and friends (true or false)
//
// No extra packages: the VAPID signature and the message encryption (RFC 8291, aes128gcm)
// are done with Node's own crypto. The signing key is derived from a server secret, so no
// new secret has to be added. Set VAPID_SECRET to use a dedicated one instead.
import crypto from 'node:crypto';
import { supaEnv, bearer, getUser, cors, overRate } from './_supa.js';

const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

function vapid() {
  const env = supaEnv();
  const secret = process.env.VAPID_SECRET || env.service;
  if (!secret) return null;
  const d = crypto.createHmac('sha256', secret).update('manna-vapid-v1').digest();
  const ec = crypto.createECDH('prime256v1');
  ec.setPrivateKey(d);
  const pub = ec.getPublicKey(); // 65 bytes, uncompressed
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) }, format: 'jwk' });
  return { pub, key };
}

// Only the real push services, so this can never be used to make the server call other sites.
const PUSH_HOST = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.api\.chromium\.org)$/i;
function goodSub(s) {
  try {
    const u = new URL(s.endpoint);
    if (u.protocol !== 'https:' || !PUSH_HOST.test(u.hostname)) return false;
    return unb64u(s.keys.p256dh).length === 65 && unb64u(s.keys.auth).length === 16;
  } catch { return false; }
}

function encrypt(sub, payload) {
  const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const as = crypto.createECDH('prime256v1'); as.generateKeys();
  const asPub = as.getPublicKey();
  const shared = as.computeSecret(uaPub);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head, 0); head.writeUInt32BE(4096, 16); head.writeUInt8(65, 20);
  return Buffer.concat([head, asPub, body]);
}

// One signed token per push service, reused for up to 11 hours (Apple asks not to make a new one more than once an hour).
const JWTS = new Map();
function jwt(v, aud) {
  const now = Math.floor(Date.now() / 1000), c = JWTS.get(aud);
  if (c && c.exp - now > 3600) return c.t;
  const exp = now + 12 * 3600;
  const jh = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const jc = b64u(JSON.stringify({ aud, exp, sub: 'mailto:themorningfallcorp@gmail.com' }));
  const sig = crypto.sign('sha256', Buffer.from(jh + '.' + jc), { key: v.key, dsaEncoding: 'ieee-p1363' });
  const t = jh + '.' + jc + '.' + b64u(sig);
  JWTS.set(aud, { t, exp });
  return t;
}
async function send(v, sub, msg) {
  const aud = new URL(sub.endpoint).origin;
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { authorization: 'vapid t=' + jwt(v, aud) + ', k=' + b64u(v.pub), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', TTL: '21600', urgency: 'high' },
    body: encrypt(sub, JSON.stringify(msg)),
    signal: AbortSignal.timeout(8000),
  });
  // Log failures (no keys or personal data), so problems with a push service show up in Vercel's logs.
  if (r.status >= 300) { let why = ''; try { why = (await r.text()).slice(0, 160); } catch {} console.error('push fail', new URL(sub.endpoint).hostname, r.status, why); }
  return r.status;
}

function rest(env, path, opt = {}) {
  const k = env.service, h = { apikey: k, 'content-type': 'application/json', ...(opt.headers || {}) };
  if (k.startsWith('eyJ')) h.authorization = 'Bearer ' + k;
  return fetch(env.url + '/rest/v1/' + path, { ...opt, headers: h, signal: AbortSignal.timeout(8000) });
}

// 1.1.33: many more lines for each reminder, some only on certain days, a few that use the person's first name.
// The pick turns over each day, so the same line doesn't come twice in a row. {n} becomes ", Name" or nothing.
const MSGS = {
  verse: { url: '/#scripture', list: [
    ['Good morning{n} ☀️', 'Your verse for today is ready. Take a minute with it before the day starts.'],
    ['A word for today 📖', 'Start the day with God’s Word. Today’s verse is waiting for you.'],
    ['Rise and shine{n} 🌅', '“This is the day the Lord has made.” Open today’s verse and carry it with you.'],
    ['Before the rush begins 🙏', 'One verse, one minute, one quiet breath. Your verse of the day is here.'],
    ['Fresh manna this morning 🍞', 'His mercies are new every morning. Come and read today’s verse.'],
    ['Something to hold onto today ✨', 'Read today’s verse now and see where it shows up later.'],
    ['Quiet minute{n}? 🕊️', 'Today’s verse is short. Read it slowly, twice.'],
    ['Your daily bread 📜', 'Man shall not live by bread alone. Today’s verse is ready.'],
  ], days: {
    0: [['Sunday morning 🙏', 'Rest and worship. Start with today’s verse.']],
    1: [['New week, same faithful God 🌄', 'Start Monday with today’s verse.']],
    5: [['Made it to Friday{n} 🙌', 'Give thanks for the week. Today’s verse is ready.']],
  } },
  breakfast: { url: '/#eat', list: [
    ['Breakfast time 🍳', 'Fuel up, then add it to Manna so today’s targets stay right.'],
    ['Morning{n}. Hungry? 🥣', 'Type it, say it or snap it, and Manna does the rest.'],
    ['Start strong 💪', 'A good breakfast sets up the whole day. Log it when you’re done.'],
    ['First meal of the day ☕', 'Eating now? It takes a few seconds to log.'],
    ['Breakfast check-in 🍓', 'Give thanks, eat well, and pop it in your log.'],
    ['Same as yesterday? 🔁', 'Eat the same again is one tap on the Eat page.'],
    ['Coffee counts too ☕', 'Milk and sugar add up. Log the cup with your breakfast.'],
  ], days: {
    6: [['Slow Saturday breakfast 🥞', 'Enjoy it. Log it whenever you’re ready.']],
    0: [['Sunday breakfast 🍳', 'Eat well before the day gets busy, then log it.']],
  } },
  lunch: { url: '/#eat', list: [
    ['Lunch time 🥗', 'Take a proper break and refuel. Log your lunch after.'],
    ['Midday refuel 🍽️', 'Halfway through the day. What’s for lunch?'],
    ['Time to eat{n} 🥪', 'You’ve been busy all morning. Grab lunch and log it in a tap.'],
    ['Lunch break 🌯', 'Step away for a few minutes, eat something good, and keep your log up to date.'],
    ['Don’t skip lunch 🍲', 'Steady energy for the afternoon starts now.'],
    ['Protein check 🍗', 'Lunch is a good time to catch up on protein. See what you still need.'],
    ['One of your saved meals? 🍱', 'Your meals are one tap away on the Eat page.'],
  ], days: {
    1: [['Monday lunch 🥗', 'Set the tone for the week. Log what you eat.']],
    5: [['Friday lunch 🌮', 'Treat or not, log it and keep your week honest.']],
  } },
  dinner: { url: '/#eat', list: [
    ['Dinner time 🍝', 'Sit down, slow down and enjoy it. Log it after.'],
    ['What’s for dinner{n}? 🍛', 'Type it, say it or snap a photo, and your totals update straight away.'],
    ['Evening meal 🥘', 'See how much protein you still need before you plate up.'],
    ['Time to refuel 🍗', 'Dinner is a good chance to land your targets. Check Manna, then eat well.'],
    ['Dinner check-in 🌙', 'Give thanks for the meal, then add it to today’s log.'],
    ['Cooking tonight? 🔪', 'Save a recipe once and log it in one tap next time.'],
    ['Eating out? 🍽️', 'Snap the menu or your plate. Manna works out the rest.'],
  ], days: {
    5: [['Friday night 🍕', 'Enjoy dinner. Logging it keeps your weekend view right.']],
    0: [['Sunday dinner 🍗', 'A good end to the week. Log it and rest.']],
  } },
  log: { url: '/#eat', list: [
    ['How did today go{n}? ✍️', 'Log what you ate and any workout, so your streak and targets stay right.'],
    ['Wrap up your day 🌙', 'Quick check: is everything you ate and did today in Manna?'],
    ['Day’s almost done ✨', 'Add anything you missed. It only takes a minute.'],
    ['Keep your streak going 🔥', 'Did you train today? Log it before bed so it counts.'],
    ['End the day well 🙏', 'Finish your log, then rest. Tomorrow is a fresh start.'],
    ['Snacks count too 🍪', 'Anything since dinner? Add it now so tomorrow starts clean.'],
    ['Water before bed? 💧', 'Top up your water count if you drank more than you logged.'],
  ], days: {
    0: [['Week’s done 🙌', 'Finish today’s log and see how your week went in History.']],
    4: [['Nearly the weekend ✨', 'Finish today’s log while it’s fresh.']],
  } },
  water: { url: '/#drink', list: [
    ['Water break 💧', 'Have a glass of water and tap it into Manna.'],
    ['Stay topped up 🥤', 'A few sips now keeps the afternoon slump away.'],
    ['Thirsty{n}? 💦', 'Your water count is waiting to be filled.'],
    ['Hydration check 🫗', 'How much water so far today? Add a glass in a tap.'],
    ['Drink up 🌊', 'Top up and log it. Your body will thank you.'],
    ['Glass of water? 🥛', 'Pour one now, before you forget again.'],
    ['Feeling tired? 💧', 'Sometimes it’s just thirst. Have a glass of water.'],
  ] },
  workout: { url: '/#workouts', list: [] },
};
const SLOTS = Object.keys(MSGS);
// Workout reminder: says what today's workout is. On a rest day it sends nothing.
const WORK = [
  ['Workout day{n} 💪', 'Today: {w}. It’s ready in Manna when you are.'],
  ['Time to train 🏋️', '{w} is on your schedule today. Let’s get it done.'],
  ['You’ve got this 🔥', 'Today’s plan is {w}. Open Manna and start when you’re ready.'],
  ['Move today 🏃', '{w} is waiting for you. Even a short session counts.'],
  ['Strong body, strong spirit 🙏', 'It’s {w} today. Show up and give it your best.'],
  ['{d} means {w} 📅', 'It’s on your schedule. Your streak is counting on you.'],
  ['One session at a time{n} 🧱', '{w} today. Start with the first set.'],
];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function cleanPrefs(p) {
  const o = {};
  for (const k of SLOTS) { const t = p && p[k]; o[k] = hhmm(t) === null ? null : t; }
  // Today's workouts, Monday first: a name, or null on a rest day.
  o.plan = Array.isArray(p && p.plan) ? p.plan.slice(0, 7).map(x => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 40) : null)) : null;
  o.friends = !(p && p.friends === false);
  // 1.1.33: first name for a friendlier hello. Letters, spaces, ' and - only.
  const nm = p && typeof p.name === 'string' ? p.name.trim().split(/\s+/)[0].replace(/[^\p{L}'\-]/gu, '').slice(0, 20) : '';
  o.name = nm || null;
  // 1.1.40: workout wake-ups (Monday first, {t, w} or null), the streak saver, Coach check-ins (Pro), Pro tips (free),
  // and a short note on how today is going, so the evening reminder can say the right thing.
  o.wake = Array.isArray(p && p.wake) ? p.wake.slice(0, 7).map(x => (x && hhmm(x.t) !== null ? { t: x.t, w: typeof x.w === 'string' && x.w.trim() ? x.w.trim().slice(0, 40) : null } : null)) : null;
  o.streak = !(p && p.streak === false);
  o.coach = !!(p && p.coach === true);
  o.pro = !!(p && p.pro === true);
  const c = p && p.ctx;
  o.ctx = c && /^\d{4}-\d\d-\d\d$/.test(String(c.d || '')) ? { d: c.d, act: !!c.act, ls: Math.max(0, Math.min(5000, parseInt(c.ls, 10) || 0)), w: typeof c.w === 'string' ? c.w.slice(0, 40) : null, fed: !!c.fed } : null;
  return o;
}
// The day before a YYYY-MM-DD day.
const dayBefore = d => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
// The streak still to keep tonight: only when today has nothing logged yet.
function atRisk(pr, now) {
  const c = pr && pr.ctx; if (!c || !c.ls) return 0;
  if (c.d === now.day) return c.act ? 0 : c.ls;
  if (c.d === dayBefore(now.day) && c.act) return c.ls;
  return 0;
}
const WAKE = [
  ['Rise and train{n} 💪', '{w} is on today. Get up, drink some water and start with the first set.'],
  ['Good morning{n}', 'Today’s plan: {w}. Your future self will thank you.'],
  ['Time to move 🏋️', '{w} is ready in Manna. Lace up and go.'],
  ['Up and at it{n}', '{w} today. Five minutes in, you’ll be glad you started.'],
];
const STREAK = [
  ['Your {s}-day streak ends at midnight 🔥', 'Log a meal, a glass of water or a workout to keep it going.'],
  ['Keep your {s}-day streak{n}', 'One quick log before bed keeps it alive.'],
  ['Don’t lose {s} days 🔥', 'Nothing is logged today yet. It takes a few seconds.'],
];
const COAM = [
  ['Coach: today’s plan{n}', '{w}. Open Manna for a short check-in and your plan for the day.'],
  ['Morning check-in ☀️', 'Coach has your plan for today: {w}. Two minutes to get set.'],
];
const COPM = [
  ['Coach: how did today go{n}?', 'Two minutes for your evening review, and one thing to do tomorrow.'],
  ['Evening review 🌙', 'Tell Coach how today went. Small steps add up.'],
];
const PRO = [
  ['Want a training partner? 🤝', 'Manna Pro adds Coach check-ins, deeper stats and Bible help. Try it free for 7 days.'],
  ['Go further with Manna Pro', 'Coach plans your day and follows up when you slip. Free for 7 days.'],
];
// The day number since 1970, so each day lands on a different line.
const dayNo = d => Math.floor(Date.parse(d + 'T12:00:00Z') / 864e5) || 0;
function turn(list, now, salt) { return list[(dayNo(now.day) * 3 + salt) % list.length]; }
function fill(x, pr, w, now) {
  const n = pr && pr.name ? ', ' + pr.name : '';
  const f = t => t.replace('{n}', n).replace('{w}', w || '').replace('{d}', DAYS[now.dow] || 'Today');
  return [f(x[0]), f(x[1])];
}
function pick(slot, pr, now) {
  const salt = SLOTS.indexOf(slot);
  if (slot === 'workout') {
    const w = pr && Array.isArray(pr.plan) ? pr.plan[now.dow] : null;
    if (!w) return null;
    const x = fill(turn(WORK, now, salt), pr, w, now);
    return { title: x[0], body: x[1], url: '/#workouts', tag: 'manna-workout' };
  }
  if (slot === 'log' && pr && pr.streak) { const n = atRisk(pr, now); if (n > 1) { const x = fill(turn(STREAK, now, salt), pr, '', now); return { title: x[0].replace('{s}', n), body: x[1].replace('{s}', n), url: '/#eat', tag: 'manna-log' }; } }
  const m = MSGS[slot], extra = (m.days && m.days[(now.dow + 1) % 7]) || [];
  // on a day with its own line, use it every other week so it stays special
  const useDay = extra.length && Math.floor(dayNo(now.day) / 7) % 2 === 0;
  const x = fill(useDay ? extra[0] : turn(m.list, now, salt), pr, '', now);
  return { title: x[0], body: x[1], url: m.url, tag: 'manna-' + slot };
}

// The time and date where this person is.
function localNow(tz) {
  let p;
  try { p = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()); }
  catch { p = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()); }
  const g = t => (p.find(x => x.type === t) || {}).value;
  const day = g('year') + '-' + g('month') + '-' + g('day');
  const dow = (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7;
  return { day, dow, mins: (+g('hour') % 24) * 60 + +g('minute') };
}
const hhmm = t => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : null; };

// 1.1.40: wake-ups, the streak saver (when the evening check-in is off), Coach check-ins and a weekly Pro tip.
function due(t, now) { const m = hhmm(t); if (m === null) return false; const late = now.mins - m; return late >= 0 && late <= 25; }
function extraJobs(pr, now) {
  const out = [], salt = now.dow;
  const wk = Array.isArray(pr.wake) ? pr.wake[now.dow] : null;
  if (wk && due(wk.t, now)) { const w = wk.w || (Array.isArray(pr.plan) ? pr.plan[now.dow] : null) || 'Your workout'; const x = fill(turn(WAKE, now, salt), pr, w, now); out.push({ slot: 'wake', msg: { title: x[0], body: x[1], url: '/#workouts', tag: 'manna-wake' } }); }
  if (pr.streak && !pr.log && due('20:00', now)) { const n = atRisk(pr, now); if (n > 1) { const x = fill(turn(STREAK, now, salt), pr, '', now); out.push({ slot: 'strk', msg: { title: x[0].replace('{s}', n), body: x[1].replace('{s}', n), url: '/#eat', tag: 'manna-strk' } }); } }
  if (pr.coach) {
    const w = (pr.ctx && pr.ctx.d === now.day && pr.ctx.w) || (Array.isArray(pr.plan) ? pr.plan[now.dow] : null) || 'A rest day, or a short walk';
    if (due('07:30', now)) { const x = fill(turn(COAM, now, salt), pr, w, now); out.push({ slot: 'coam', msg: { title: x[0], body: x[1], url: '/#today', tag: 'manna-coach' } }); }
    if (due('20:30', now)) { const x = fill(turn(COPM, now, salt), pr, w, now); out.push({ slot: 'copm', msg: { title: x[0], body: x[1], url: '/#today', tag: 'manna-coach' } }); }
  }
  if (pr.pro && now.dow === 3 && due('18:00', now) && Math.floor(dayNo(now.day) / 7) % 2 === 0) { const x = fill(turn(PRO, now, salt), pr, '', now); out.push({ slot: 'pro', msg: { title: x[0], body: x[1], url: '/#settings', tag: 'manna-pro' } }); }
  return out;
}

// Called every few minutes. Sends each reminder that is due for each phone, once a day.
// Safe to call any number of times: each reminder is claimed in the database before it is sent.
async function tick(env, v, res) {
  // Read every phone in pages of 1000 (the database answers at most 1000 rows at once), in endpoint order so pages never overlap.
  const rows = [];
  for (let off = 0; off < 100000; off += 1000) {
    const r = await rest(env, 'push_subs?select=endpoint,sub,prefs,last,tz&order=endpoint.asc&limit=1000&offset=' + off);
    if (!r.ok) return res.status(503).json({ ok: false, code: 'db' });
    const page = await r.json().catch(() => null);
    if (!Array.isArray(page)) return res.status(503).json({ ok: false, code: 'db' });
    rows.push(...page);
    if (page.length < 1000) break;
  }
  const jobs = [];
  for (const row of rows) {
    const pr = row.prefs || {}, last = row.last || {}, now = localNow(row.tz);
    for (const slot of SLOTS) {
      const t = hhmm(pr[slot]);
      if (t === null || last[slot] === now.day) continue;
      const late = now.mins - t;
      if (late >= 0 && late <= 25) { const msg = pick(slot, pr, now); if (msg) jobs.push({ row, slot, day: now.day, msg }); }
    }
    for (const j of extraJobs(pr, now)) if (last[j.slot] !== now.day) jobs.push({ row, slot: j.slot, day: now.day, msg: j.msg });
  }
  let sent = 0;
  const gone = new Set();
  for (let i = 0; i < jobs.length; i += 20) {
    await Promise.all(jobs.slice(i, i + 20).map(async ({ row, slot, day, msg }) => {
      if (gone.has(row.endpoint)) return;
      // Claim it: only one call can move last[slot] to today.
      const f = 'push_subs?endpoint=eq.' + encodeURIComponent(row.endpoint) + '&or=(last->>' + slot + '.is.null,last->>' + slot + '.neq.' + day + ')';
      const cur = { ...(row.last || {}) };
      cur[slot] = day; row.last = cur;
      const c = await rest(env, f, { method: 'PATCH', headers: { prefer: 'return=representation' }, body: JSON.stringify({ last: cur }) }).catch(() => null);
      const got = c && c.ok ? await c.json().catch(() => []) : [];
      if (!got.length) return;
      try {
        const st = await send(v, row.sub, msg);
        if (st === 404 || st === 410 || st === 403) gone.add(row.endpoint); else if (st < 300) sent++;
      } catch {}
    }));
  }
  for (const ep of gone) await rest(env, 'push_subs?endpoint=eq.' + encodeURIComponent(ep), { method: 'DELETE' }).catch(() => {});
  return res.status(200).json({ ok: true, due: jobs.length, sent, removed: gone.size });
}


// Friend activity: sent the moment it happens, to the other person's phones.
//   POST /api/push {notify: {kind: 'request' | 'accept' | 'cheer' | 'tag' | 'dm', to: username, cheer: 'pray' | 'strong' | 'fire'}}
// The server checks in the database that it really happened before sending, so it cannot be used to spam.
const CHEERS = { pray: ['🙏', 'is praying for you'], strong: ['💪', 'says stay strong'], fire: ['🔥', 'says you’re on fire'] };
async function one(env, path) { const r = await rest(env, path); if (!r.ok) return null; const j = await r.json().catch(() => []); return j[0] || null; }
async function notify(env, v, req, body, res) {
  const token = bearer(req);
  const user = token ? await getUser(env, token).catch(() => null) : null;
  if (!user) return res.status(401).json({ ok: false, code: 'signin' });
  const n = body.notify || {}, kind = String(n.kind || ''), to = String(n.to || '').toLowerCase().replace(/^@/, '');
  if (!/^[a-z0-9_]{3,20}$/.test(to) || !['request', 'accept', 'cheer', 'tag', 'dm', 'kudos', 'comment'].includes(kind)) return res.status(400).json({ ok: false });
  const me = await one(env, 'handles?select=id,username,display&id=eq.' + user.id);
  const them = await one(env, 'handles?select=id,username&username=eq.' + to);
  if (!me || !them || me.id === them.id) return res.status(200).json({ ok: true, sent: 0 });
  const pair = 'friendships?select=a,b,status&or=(and(a.eq.' + me.id + ',b.eq.' + them.id + '),and(a.eq.' + them.id + ',b.eq.' + me.id + '))';
  const f = await one(env, pair);
  const who = (me.display && me.display.trim()) ? me.display.trim().slice(0, 30) + ' (@' + me.username + ')' : '@' + me.username;
  let msg = null;
  if (kind === 'request' && f && f.status === 'pending' && f.a === me.id) msg = { title: 'New friend request 👋', body: who + ' wants to be friends on Manna.', url: '/#friends', tag: 'manna-fr-' + me.username };
  else if (kind === 'accept' && f && f.status === 'accepted') msg = { title: 'You have a new friend 🤝', body: who + ' accepted your friend request.', url: '/#friends', tag: 'manna-fr-' + me.username };
  else if (kind === 'cheer' && f && f.status === 'accepted' && CHEERS[n.cheer]) {
    const c = await one(env, 'cheers?select=id,created_at&from_id=eq.' + me.id + '&to_id=eq.' + them.id + '&kind=eq.' + n.cheer + '&order=created_at.desc&limit=1');
    if (c && Date.now() - new Date(c.created_at).getTime() < 10 * 60 * 1000) msg = { title: CHEERS[n.cheer][0] + ' ' + who, body: who + ' ' + CHEERS[n.cheer][1] + '.', url: '/#friends', tag: 'manna-cheer-' + me.username + '-' + n.cheer };
  }
  else if (kind === 'tag' && f && f.status === 'accepted') {
    // 1.1.33: only for a tag this person really sent in the last 10 minutes, still waiting for an answer
    const t = await one(env, 'workout_tags?select=id,payload,created_at&from_id=eq.' + me.id + '&to_id=eq.' + them.id + '&status=eq.pending&order=created_at.desc&limit=1');
    if (t && Date.now() - new Date(t.created_at).getTime() < 10 * 60 * 1000) {
      const wn = t.payload && typeof t.payload.n === 'string' ? t.payload.n.trim().slice(0, 40) : '';
      msg = { title: 'You worked out together 💪', body: who + ' logged ' + (wn ? wn : 'a workout') + ' with you. Add it to your history?', url: '/#today', tag: 'manna-tag-' + t.id };
    }
  }
  else if (kind === 'dm' && f && f.status === 'accepted') {
    const m = await one(env, 'dms?select=id,body,created_at,read_at&from_id=eq.' + me.id + '&to_id=eq.' + them.id + '&order=id.desc&limit=1');
    if (m && !m.read_at && Date.now() - new Date(m.created_at).getTime() < 2 * 60 * 1000) {
      const b = String(m.body || '').replace(/\s+/g, ' ').trim();
      msg = { title: (me.display && me.display.trim() ? me.display.trim().slice(0, 30) : '@' + me.username) + ' 💬', body: b.length > 90 ? b.slice(0, 89) + '…' : b, url: '/#friends', tag: 'manna-dm-' + me.username };
    }
  }
  else if (kind === 'kudos' && f && f.status === 'accepted') {
    const k = await one(env, 'kudos?select=ts,created_at&from_id=eq.' + me.id + '&owner=eq.' + them.id + '&order=created_at.desc&limit=1');
    if (k && Date.now() - new Date(k.created_at).getTime() < 10 * 60 * 1000) msg = { title: '👍 Kudos from ' + who, body: who + ' gave your workout kudos.', url: '/#friends', tag: 'manna-kudos-' + me.username };
  }
  else if (kind === 'comment' && f && f.status === 'accepted') {
    const c = await one(env, 'comments?select=body,created_at&from_id=eq.' + me.id + '&owner=eq.' + them.id + '&order=created_at.desc&limit=1');
    if (c && Date.now() - new Date(c.created_at).getTime() < 2 * 60 * 1000) { const b = String(c.body || '').replace(/\s+/g, ' ').trim(); msg = { title: who + ' commented 💬', body: b.length > 90 ? b.slice(0, 89) + '…' : b, url: '/#friends', tag: 'manna-cmt-' + me.username }; }
  }
  if (!msg) return res.status(200).json({ ok: true, sent: 0 });
  const r = await rest(env, 'push_subs?select=endpoint,sub,prefs&user_id=eq.' + them.id);
  const subs = r.ok ? await r.json().catch(() => []) : [];
  let sent = 0;
  await Promise.all(subs.filter(x => !(x.prefs && x.prefs.friends === false)).map(async x => {
    try { const st = await send(v, x.sub, msg); if (st < 300) sent++; else if (st === 404 || st === 410) await rest(env, 'push_subs?endpoint=eq.' + encodeURIComponent(x.endpoint), { method: 'DELETE' }).catch(() => {}); } catch {}
  }));
  return res.status(200).json({ ok: true, sent });
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader('cache-control', 'no-store');
  const env = supaEnv(), v = vapid();
  const ready = !!(env.ready && v);
  if (req.method === 'GET') {
    const slot = String(req.query?.run || '');
    if (slot) {
      if (slot !== 'tick') return res.status(400).json({ ok: false });
      if (!ready) return res.status(503).json({ ok: false, code: 'off' });
      // The database calls this every 5 minutes. Anyone else hammering the address gets a quick no.
      if (await overRate(env, 'tick', 'all', 3, 60)) return res.status(200).json({ ok: true, skipped: true });
      return tick(env, v, res);
    }
    return res.status(200).json({ ok: true, ready, key: ready ? b64u(v.pub) : null });
  }
  if (!ready) return res.status(503).json({ ok: false, code: 'off' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (await overRate(env, 'push', ip, 200, 3600)) return res.status(429).json({ ok: false, code: 'rate_limited' });
  if (req.method === 'DELETE') {
    const ep = String(body?.endpoint || '');
    if (!ep) return res.status(400).json({ ok: false });
    await rest(env, 'push_subs?endpoint=eq.' + encodeURIComponent(ep), { method: 'DELETE' }).catch(() => {});
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (body?.notify) return notify(env, v, req, body, res);
  const s = body?.sub;
  if (!s || !goodSub(s)) return res.status(400).json({ ok: false, code: 'bad_sub' });
  const token = bearer(req);
  const user = token ? await getUser(env, token).catch(() => null) : null;
  const row = {
    endpoint: s.endpoint, user_id: user ? user.id : null,
    sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } },
    prefs: cleanPrefs(body.prefs),
    tz: String(body.tz || '').slice(0, 60) || 'UTC',
  };
  const r = await rest(env, 'push_subs?on_conflict=endpoint', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
  if (!r.ok) return res.status(503).json({ ok: false, code: 'db' });
  // A welcome notification, so people can see it works straight away.
  let hello = 0;
  if (body.hello) { try { hello = await send(v, row.sub, { title: 'Reminders are on ✓', body: 'This is how Manna’s reminders will look. Change the times any time in Settings.', url: '/#settings', tag: 'manna-hello' }); } catch { hello = 599; } }
  return res.status(200).json({ ok: true, hello });
}
