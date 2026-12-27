// Weekly recap email for people who haven't opened Manna in a while (1.1.37).
// This file only builds the email. Nothing here sends it: sending needs an
// email provider and a sender address that the owner sets up first.
// US law (CAN-SPAM) wants a way out that works without signing in, and a real postal address, in
// every email like this. So nothing is built without opts.unsub (a https link made for that person
// that turns recaps off in one step) and opts.address (a street address or a registered PO box).

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plu = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

// Who gets one: people who opened Manna before but not in the last `quietDays`,
// and who haven't had a recap in the last 7 days, and who haven't turned recaps off.
export function wantsRecap(u, now = Date.now(), quietDays = 7) {
  if (!u || !u.email || u.recapOff) return false;
  const last = Date.parse(u.lastSeen || '') || 0, sent = Date.parse(u.recapAt || '') || 0;
  if (!last) return false;
  if (now - last < quietDays * 864e5) return false;
  if (sent && now - sent < 7 * 864e5) return false;
  return true;
}

// s = { name, workouts, minutes, foodDays, streakBest, verse: { ref, text }, friends: [{ name, workouts }] }
export function buildRecap(s = {}, opts = {}) {
  const unsub = String(opts.unsub || ''), address = String(opts.address || '').trim();
  if (!/^https:\/\/\S+$/.test(unsub)) throw new Error('recap: needs an unsubscribe link');
  if (address.length < 10) throw new Error('recap: needs a postal address');
  const site = opts.site || 'https://themannaapp.vercel.app';
  const name = (s.name || '').trim().split(/\s+/)[0] || 'there';
  const lines = [];
  if (s.workouts > 0) lines.push('You did ' + plu(s.workouts, 'workout') + (s.minutes > 0 ? ' (' + s.minutes + ' min)' : '') + ' in your last active week.');
  if (s.foodDays > 0) lines.push('You logged food on ' + plu(s.foodDays, 'day') + '.');
  const fr = (s.friends || []).filter((f) => f && f.name && f.workouts > 0).slice(0, 3);
  if (fr.length) lines.push(fr.map((f) => f.name + ' did ' + plu(f.workouts, 'workout')).join(', ') + ' this week.');
  if (!lines.length) lines.push('Your plan is still there, right where you left it.');
  const v = s.verse && s.verse.text ? s.verse : { ref: 'Lamentations 3:22-23', text: 'It is of the LORD\'s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.' };
  const subject = 'Your week in Manna, ' + name;
  const text = ['Hi ' + name + ',', '', ...lines, '', '"' + v.text + '" ' + v.ref, '', 'No catching up needed. One meal, one workout or one verse is a great restart.', site, '', 'Stop these emails: ' + unsub, 'Manna by Morningfall Corp., ' + address].join('\n');
  const html = '<!doctype html><html><body style="margin:0;background:#111;color:#f0e6d2;font-family:Helvetica,Arial,sans-serif">'
    + '<div style="max-width:520px;margin:0 auto;padding:28px 22px">'
    + '<p style="font-size:22px;font-weight:700;margin:0 0 14px">Hi ' + esc(name) + ',</p>'
    + lines.map((l) => '<p style="font-size:16px;line-height:1.5;margin:0 0 10px">' + esc(l) + '</p>').join('')
    + '<blockquote style="margin:18px 0;padding:12px 16px;border-left:3px solid #c8b998;font-style:italic;font-size:15px;line-height:1.5">' + esc(v.text) + '<br><span style="font-style:normal;opacity:.8">' + esc(v.ref) + '</span></blockquote>'
    + '<p style="font-size:16px;margin:0 0 18px">No catching up needed. One meal, one workout or one verse is a great restart.</p>'
    + '<a href="' + esc(site) + '" style="display:inline-block;background:#f0e6d2;color:#111;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:999px">Open Manna</a>'
    + '<p style="font-size:12px;margin:26px 0 0"><a href="' + esc(unsub) + '" style="color:#f0e6d2">Stop these emails</a><br>Manna by Morningfall Corp., ' + esc(address) + '</p>'
    + '</div></body></html>';
  return { subject, text, html };
}
