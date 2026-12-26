// Returns YouVersion's Verse of the Day as {ref, date}.
// Pass ?date=YYYY-MM-DD (the person's own local date) to get that exact day's verse.
// Without it, the date in New York is used. Cached at the edge.
// 1.1.33: YouVersion started refusing our plain request (406), so this now asks like a browser,
// reads YouVersion's own verse list first, then the page in two forms; ?debug=1 lists failed tries.
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const SEEN = new Map();   // verses already found, by date, so repeat or made-up requests don't ask YouVersion again
const REF = /^(?:[1-3] )?[A-Za-z]+(?: [A-Za-z]+)* \d{1,3}:\d{1,3}(?:-\d{1,3})?$/;
const BOOKS = { GEN:'Genesis',EXO:'Exodus',LEV:'Leviticus',NUM:'Numbers',DEU:'Deuteronomy',JOS:'Joshua',JDG:'Judges',RUT:'Ruth','1SA':'1 Samuel','2SA':'2 Samuel','1KI':'1 Kings','2KI':'2 Kings','1CH':'1 Chronicles','2CH':'2 Chronicles',EZR:'Ezra',NEH:'Nehemiah',EST:'Esther',JOB:'Job',PSA:'Psalm',PRO:'Proverbs',ECC:'Ecclesiastes',SNG:'Song of Songs',ISA:'Isaiah',JER:'Jeremiah',LAM:'Lamentations',EZK:'Ezekiel',DAN:'Daniel',HOS:'Hosea',JOL:'Joel',AMO:'Amos',OBA:'Obadiah',JON:'Jonah',MIC:'Micah',NAM:'Nahum',HAB:'Habakkuk',ZEP:'Zephaniah',HAG:'Haggai',ZEC:'Zechariah',MAL:'Malachi',MAT:'Matthew',MRK:'Mark',LUK:'Luke',JHN:'John',ACT:'Acts',ROM:'Romans','1CO':'1 Corinthians','2CO':'2 Corinthians',GAL:'Galatians',EPH:'Ephesians',PHP:'Philippians',COL:'Colossians','1TH':'1 Thessalonians','2TH':'2 Thessalonians','1TI':'1 Timothy','2TI':'2 Timothy',TIT:'Titus',PHM:'Philemon',HEB:'Hebrews',JAS:'James','1PE':'1 Peter','2PE':'2 Peter','1JN':'1 John','2JN':'2 John','3JN':'3 John',JUD:'Jude',REV:'Revelation' };
const BROWSER = {
  'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9',
};

function easternDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// Day of the year (1 to 366) for a YYYY-MM-DD date, which is how YouVersion numbers its daily verses.
function dayOfYear(s) {
  const [y, m, d] = s.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5);
}

// "JHN.3.16" or "JHN.3.16+JHN.3.17" -> "John 3:16" or "John 3:16-17"
function fromUsfm(list) {
  const a = (Array.isArray(list) ? list : [list]).map(x => String(x || '').split('+')).flat().filter(Boolean);
  const p = a.map(x => x.split('.'));
  if (!p.length || !BOOKS[p[0][0]] || p[0].length < 3) return null;
  const last = p[p.length - 1];
  let ref = BOOKS[p[0][0]] + ' ' + p[0][1] + ':' + p[0][2];
  if (p.length > 1 && last[0] === p[0][0] && last[1] === p[0][1] && last[2] !== p[0][2]) ref += '-' + last[2];
  return ref;
}

function refFromPage(html) {
  let ref = null;
  const t = html.match(/<title[^>]*>\s*Verse of the Day\s*[-–—]\s*([^<]+?)\s*[-–—]\s*Bible App/i);
  if (t) ref = t[1].trim();
  if (!ref) {
    const o = html.match(/property="og:description"\s+content="([^"]+)"/i) || html.match(/content="([^"]+)"\s+property="og:description"/i);
    const m = o && o[1].match(/^((?:[1-3] )?[A-Za-z]+(?: [A-Za-z]+)* \d{1,3}:\d{1,3}(?:-\d{1,3})?)\b/);
    if (m) ref = m[1];
  }
  if (!ref) {
    const u = html.match(/"usfm":\s*\[\s*"([1-3]?[A-Z]{2,3}\.\d+\.\d+)"(?:\s*,\s*"([1-3]?[A-Z]{2,3}\.\d+\.\d+)")*/);
    if (u) ref = fromUsfm([u[1], u[2]].filter(Boolean));
  }
  return ref && REF.test(ref) ? ref : null;
}

async function get(url, headers) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 6000);
  try {
    return await fetch(url, { headers, redirect: 'follow', signal: ac.signal });
  } finally { clearTimeout(timer); }
}

async function tryPage(url, want, tries) {
  const r = await get(url, BROWSER).catch(e => ({ ok: false, status: 'net ' + (e && e.name || 'error') }));
  if (!r.ok) { tries.push(url.replace('https://www.bible.com', '') + ' ' + r.status); return null; }
  const html = await r.text();
  const ref = refFromPage(html);
  if (!ref) { tries.push(url.replace('https://www.bible.com', '') + ' no verse'); return null; }
  const d = html.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})/);
  if (d) {
    const shown = d[3] + '-' + String(MONTHS.indexOf(d[1].toLowerCase()) + 1).padStart(2, '0') + '-' + String(d[2]).padStart(2, '0');
    const off = Math.abs(Date.parse(shown + 'T12:00:00Z') - Date.parse(want + 'T12:00:00Z')) / 864e5;
    // A nearby but different day means YouVersion ignored the day we asked for, so the verse would be wrong.
    if (off >= 1) { tries.push(url.replace('https://www.bible.com', '') + ' showed ' + shown); return null; }
  }
  return ref;
}

async function tryList(want, tries) {
  const url = 'https://nodejs.bible.com/api/moments/votd/3.1';
  const r = await get(url, { 'user-agent': BROWSER['user-agent'], accept: 'application/json', 'accept-language': 'en-US' }).catch(e => ({ ok: false, status: 'net ' + (e && e.name || 'error') }));
  if (!r.ok) { tries.push('votd list ' + r.status); return null; }
  const j = await r.json().catch(() => null);
  const day = dayOfYear(want);
  const it = j && Array.isArray(j.votd) ? j.votd.filter(x => +x.day === day)[0] : null;
  const ref = it ? fromUsfm(it.usfm || it.references) : null;
  if (!ref || !REF.test(ref)) { tries.push('votd list no verse'); return null; }
  return ref;
}

export default async function handler(req, res) {
  const tries = [];
  try {
    let want = String((req.query && req.query.date) || '');
    if (!/^\d{4}-\d\d-\d\d$/.test(want)) want = easternDate();
    // Only allow dates within two days of today, so nobody can use this to scrape the whole year.
    const diff = Math.abs(Date.parse(want + 'T12:00:00Z') - Date.parse(easternDate() + 'T12:00:00Z')) / 864e5;
    if (!(diff <= 2)) want = easternDate();
    const day = dayOfYear(want);
    // YouVersion's own list of daily verses answers reliably; its web page now turns most servers away (403/406).
    const ref = SEEN.get(want) || await tryList(want, tries)
      || await tryPage('https://www.bible.com/verse-of-the-day?day=' + day, want, tries)
      || await tryPage('https://www.bible.com/en/verse-of-the-day?day=' + day, want, tries)
      || (want === easternDate() ? await tryPage('https://www.bible.com/verse-of-the-day', want, tries) : null);
    if (!ref) throw new Error('YouVersion did not give a verse (' + tries.join('; ') + ')');
    if (SEEN.size > 20) SEEN.clear();
    SEEN.set(want, ref);
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(200).json(Object.assign({ ref, date: want, via: tries.length ? 'page' : 'list' }, req.query && req.query.debug ? { tries } : {}));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(502).json({ error: String(e && e.message || e) });
  }
}
