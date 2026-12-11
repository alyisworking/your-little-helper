// Your Little Helper — the built-in "brain". No AI needed.
// 1) parse(): turns a brain-dump like "pay bill for telus on friday, dec 16" into
//    { title: "Pay Telus Bill", due: "2026-12-16", category: "Bills & money", est: 10, ... }
// 2) steps(): breaks a task into tiny steps using a template for its kind of task,
//    or your own saved template, scaled to how long the task takes.
(function (root) {
'use strict';
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WDN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WDC = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONC = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONRE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const END = '(?=[\\s,.;!?]|$)';

// Names that should keep their own capitals.
const PROPER = {
  telus: 'Telus', rogers: 'Rogers', bell: 'Bell', shaw: 'Shaw', fido: 'Fido', koodo: 'Koodo', freedom: 'Freedom', virgin: 'Virgin', chatr: 'Chatr', 'public mobile': 'Public Mobile',
  'bc hydro': 'BC Hydro', hydro: 'Hydro', fortis: 'Fortis', fortisbc: 'FortisBC', icbc: 'ICBC', cra: 'CRA', msp: 'MSP', rrsp: 'RRSP', tfsa: 'TFSA', fhsa: 'FHSA', ei: 'EI', sin: 'SIN', bc: 'BC', ubc: 'UBC', sfu: 'SFU', bcit: 'BCIT',
  visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex', paypal: 'PayPal', td: 'TD', rbc: 'RBC', bmo: 'BMO', cibc: 'CIBC', scotiabank: 'Scotiabank', tangerine: 'Tangerine', wealthsimple: 'Wealthsimple', vancity: 'Vancity', 'coast capital': 'Coast Capital',
  amazon: 'Amazon', netflix: 'Netflix', spotify: 'Spotify', disney: 'Disney', apple: 'Apple', google: 'Google', costco: 'Costco', ikea: 'IKEA', walmart: 'Walmart', sephora: 'Sephora', 'shoppers': 'Shoppers', 'london drugs': 'London Drugs', 'canada post': 'Canada Post', 'service canada': 'Service Canada', 'service bc': 'Service BC',
  linkedin: 'LinkedIn', youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', zoom: 'Zoom', slack: 'Slack', gmail: 'Gmail', canva: 'Canva', notion: 'Notion', github: 'GitHub', supabase: 'Supabase', iphone: 'iPhone', ipad: 'iPad', macbook: 'MacBook', airpods: 'AirPods',
  ceo: 'CEO', hr: 'HR', seo: 'SEO', kpi: 'KPI', kpis: 'KPIs', pr: 'PR', ux: 'UX', ui: 'UI', pdf: 'PDF', rsvp: 'RSVP', faq: 'FAQ', okr: 'OKR', okrs: 'OKRs', q1: 'Q1', q2: 'Q2', q3: 'Q3', q4: 'Q4', diy: 'DIY', id: 'ID', i: 'I'
};
const SMALL = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'so', 'yet', 'to', 'of', 'in', 'on', 'at', 'by', 'up', 'via', 'with', 'from', 'into', 'about', 'over', 'as', 'per', 'vs']);
const NOT_NAME = new Set(['the', 'a', 'an', 'my', 'our', 'your', 'her', 'his', 'their', 'them', 'him', 'back', 'everyone', 'team', 'about', 're', 'to', 'with', 'on', 'it', 'this', 'that', 'mom', 'dad', 'landlord', 'boss', 'manager', 'doctor', 'dentist', 'recruiter', 'client', 'clients', 'friend', 'friends', 'sister', 'brother', 'partner', 'roommate', 'neighbour', 'neighbor', 'school', 'work', 'bank']);
const cap = w => w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
const capWords = s => s.split(' ').map(w => PROPER[w.toLowerCase()] || (/[A-Z]/.test(w.slice(1)) ? w : cap(w))).join(' ');
function properize(s) {
  // multi-word names first
  for (const k of Object.keys(PROPER)) if (k.includes(' ')) s = s.replace(new RegExp('\\b' + k + '\\b', 'gi'), PROPER[k]);
  return s.replace(/[\p{L}\d']+/gu, w => { const p = PROPER[w.toLowerCase()]; return p && !(w.toLowerCase() === 'i' && w !== 'i') ? p : w; });
}
function formatTitle(t, mode) {
  if (mode === 'asis') return t;
  t = properize(t);
  if (mode === 'sentence') return cap(t);
  let first = true;
  return t.split(' ').map(w => {
    const bare = w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
    const low = bare.toLowerCase();
    let out;
    if (PROPER[low] && bare === PROPER[low]) out = w;
    else if (/[A-Z]/.test(bare.slice(1))) out = w;
    else if (!first && SMALL.has(low)) out = w.toLowerCase();
    else out = w.split('-').map(cap).join('-');
    first = false; return out;
  }).join(' ');
}

// ---------- kinds of tasks ----------
// Each kind: how to spot it, a tidy title, defaults, and step templates. {X} is the thing or person.
const CATS = [
  { key: 'message', label: 'Emails & Messages', est: 15, energy: 'med', imp: 2,
    test: /^(email|e-mail|message|msg|text|dm|reply(?: to)?|respond to|write (?:back )?to|follow(?:[ -])?up(?: with| on)?|send (?:a )?(?:note|message|email) to|thank)\b/i,
    obj: t => { const m = t.match(/^(?:email|e-mail|message|msg|text|dm|reply(?: to)?|respond to|write (?:back )?to|follow(?:[ -])?up(?: with| on)?|send (?:a )?(?:note|message|email) to|thank)\s+(\S+)/i); return m && !NOT_NAME.has(m[1].toLowerCase()) ? m[1] : ''; },
    title: (t, X) => X ? t.replace(new RegExp('\\b' + X + '\\b'), capWords(X)) : t,
    steps: X => [[`Find your last message with ${X ? capWords(X) : 'them'}`, 2], ['Jot down 3 bullet points of what to say', 5], ['Write it out. Messy is fine.', 8], ['Read it once, then hit send', 3]] },
  { key: 'call', label: 'Calls', est: 15, energy: 'med', imp: 2,
    test: /^(call|phone|ring|facetime|ring up|call back)\b/i,
    obj: t => { const m = t.match(/^(?:call back|ring up|call|phone|ring|facetime)\s+(\S+)/i); return m && !NOT_NAME.has(m[1].toLowerCase()) ? m[1] : (t.match(/^(?:call|phone)\s+(?:the\s+|my\s+)?(\S+)/i) || [])[1] || ''; },
    title: (t, X) => X ? t.replace(new RegExp('\\b' + X + '\\b'), capWords(X)) : t,
    steps: X => [[`Find the number for ${X ? capWords(X) : 'them'}`, 2], ['Write down the 2 or 3 things you need to ask', 5], ['Make the call. Voicemail counts: leave a short message.', 10], ['Note what you agreed to', 3]] },
  { key: 'bill', label: 'Bills', est: 10, energy: 'low', imp: 3,
    test: /\b(pay|bills?|invoice|rent|mortgage|credit card|utilities|tuition|transfer money|e-?transfer)\b/i,
    parse(t) {
      let m;
      if ((m = t.match(/^(?:pay\s+)?(?:the\s+|my\s+|our\s+)?bills?\s+(?:for|to|from|with|at|on)\s+(?:the\s+|my\s+)?(.+)$/i))) return { X: m[1], title: `Pay ${capWords(m[1])} bill` };
      if ((m = t.match(/^(?:pay\s+)?(?:the\s+|my\s+|our\s+)?(.+?)\s+bills?$/i))) return { X: m[1], title: `Pay ${capWords(m[1])} bill` };
      if ((m = t.match(/^(?:pay\s+)(?:the\s+|my\s+|our\s+)?(.+)$/i))) return { X: m[1], title: `Pay ${m[1]}` };
      return { X: '', title: t };
    },
    steps: X => [[X ? `Log in to ${capWords(X)} or find the bill` : 'Find the bill or log in to the account', 3], ['Check the amount and the due date', 2], ['Pay it and save the confirmation', 5], ['Write down when the next one is due', 2]] },
  { key: 'job', label: 'Job Application', est: 45, energy: 'high', imp: 2,
    test: /\b(apply|application|job|resume|résumé|cv|cover letter|interview|recruiter|linkedin|portfolio|networking|hiring manager)\b/i,
    parse(t) {
      let m;
      if ((m = t.match(/^apply\s+(?:for\s+(?:the\s+|a\s+)?(?:job|role|position)\s+)?(?:to|at|with|for)\s+(?:the\s+)?(.+)$/i))) { const X = m[1].replace(/\s+(?:job|role|position|posting|opening)$/i, ''); return { X, title: `Apply to ${capWords(X)}`, sub: 'apply' }; }
      if (/interview/i.test(t)) { m = t.match(/interview\s+(?:with|at|for)\s+(.+)$/i) || t.match(/^(?:prep(?:are)? for\s+)?(.+?)\s+interview/i); const X = m ? m[1].replace(/^(?:the|my|an?)\s+/i, '') : ''; return { X, title: X ? `Prep for ${capWords(X)} interview` : 'Prep for interview', sub: 'interview' }; }
      if (/\b(resume|résumé|cv|linkedin|portfolio)\b/i.test(t)) return { X: '', title: t, sub: 'update' };
      return { X: '', title: t, sub: /apply|application|cover letter/i.test(t) ? 'apply' : 'update' };
    },
    steps: (X, sub) => sub === 'interview'
      ? [['Reread the job posting', 5], [`Look up ${X ? capWords(X) : 'the company'}: recent news, products, values`, 10], ['Write 3 short stories: the situation, what you did, the result', 15], ['Write 3 questions to ask them', 5], ['Sort out the logistics: link or route, outfit, time', 5]]
      : sub === 'apply'
        ? [['Open the job posting and save a copy', 3], ['Highlight the 3 things they care about most', 5], ['Tweak your resume headline and 2 bullets to match', 15], ['Write a rough cover letter draft', 15], ['Proofread once, then submit', 5], ['Log it: date, link, contact', 2]]
        : [['Open the document or profile', 2], ['Pick one section to improve today', 2], ['Rewrite it with numbers and results', 15], ['Read it out loud once, then save', 3]] },
  { key: 'book', label: 'Appointments', est: 15, energy: 'low', imp: 2,
    test: /^(book|schedule|reschedule|reserve|make an? (?:appointment|reservation|booking))\b|\bappointment\b/i,
    parse(t) {
      const m = t.match(/^(book|schedule|reschedule|make)\s+(?:an?\s+|my\s+)?(dentist|doctor|physio|physiotherapist|massage|haircut|hair|eye exam|optometrist|vet|nails?|chiro|chiropractor|lashes|brows|facial)\b(.*)$/i);
      if (m && !/appointment/i.test(t)) return { X: m[2], title: `${cap(m[1].toLowerCase())} ${m[2]} appointment${m[3]}` };
      return { X: (t.match(/(?:book|schedule|reschedule|reserve)\s+(?:an?\s+|my\s+|the\s+)?(.+?)(?:\s+appointment)?$/i) || [])[1] || '', title: t };
    },
    steps: X => [[`Find the booking link or phone number${X ? ' for the ' + X.toLowerCase() : ''}`, 3], ['Check your calendar for 2 or 3 times that work', 3], ['Book it', 5], ['Add the date here so you get a reminder', 2]] },
  { key: 'admin', label: 'Paperwork', est: 40, energy: 'high', imp: 3,
    test: /\b(tax(?:es)?|forms?|paperwork|renew|license|licence|passport|claim|receipts?|expenses?|insurance|benefits|ei|cra|lease|contract|documents?|reimburse(?:ment)?|refund)\b/i,
    steps: () => [['Gather the documents and logins you need', 10], ['Fill in one section at a time', 15], ['Double-check names, numbers and dates', 5], ['Submit it and save the confirmation', 5]] },
  { key: 'laundry', label: 'House Work', est: 25, energy: 'low', imp: 1,
    test: /\b(laundry|wash(?:ing)? (?:clothes|sheets|towels)|fold (?:clothes|laundry)|change (?:the )?sheets)\b/i,
    steps: () => [['Gather everything into one basket', 3], ['Start the wash', 2], ['Switch to the dryer. Set a timer so you don’t forget.', 3], ['Fold while listening to something you like', 10], ['Put it all away', 5]] },
  { key: 'dishes', label: 'House Work', est: 15, energy: 'low', imp: 1,
    test: /\b(dishes|dishwasher|kitchen sink)\b/i,
    steps: () => [['Clear everything to one side of the sink', 2], ['Load or wash the easy stuff first', 5], ['Do the pots and pans', 5], ['Wipe the counter, done', 2]] },
  { key: 'clean', label: 'House Work', est: 30, energy: 'med', imp: 1,
    test: /\b(clean|tidy|vacuum|mop|dust|declutter|organi[sz]e (?:my |the )?(?:room|closet|desk|drawer|kitchen|bathroom|fridge|garage)|wipe)\b/i,
    steps: () => [['Put on music and grab a bag or basket', 2], ['Clear just one surface', 10], ['Move things that belong somewhere else', 10], ['Quick wipe or vacuum', 10], ['Stop and look at what you did', 1]] },
  { key: 'shop', label: 'Errands', est: 30, energy: 'med', imp: 2,
    test: /\b(groceries|grocery|shopping|shop for|buy|order|get more|restock|top up)\b/i,
    parse(t) { if (/^(?:get|do|go)\s+(?:the\s+)?groceries|^groceries$|^grocery shopping$/i.test(t)) return { X: 'groceries', title: 'Get groceries', sub: 'groceries' }; const m = t.match(/^(?:buy|order|get more|restock|shop for)\s+(?:a\s+|an\s+|some\s+|the\s+|new\s+)?(.+)$/i); return { X: m ? m[1] : '', title: t, sub: /grocer/i.test(t) ? 'groceries' : 'buy' }; },
    steps: (X, sub) => sub === 'groceries'
      ? [['Check the fridge and pantry', 5], ['Write the list', 5], ['Shop or order online', 30], ['Put it all away', 10]]
      : [[`Decide exactly what you need${X ? ' (' + X + ')' : ''}: size, colour, budget`, 5], ['Compare 2 or 3 options', 10], ['Buy it', 5], ['Note when it arrives or when to pick it up', 2]] },
  { key: 'cook', label: 'House Work', est: 45, energy: 'med', imp: 1,
    test: /\b(cook|meal prep|make (?:dinner|lunch|breakfast|food)|bake|recipe)\b/i,
    steps: () => [['Pick the recipe', 5], ['Check you have the ingredients', 5], ['Prep: wash, chop, measure', 15], ['Cook it', 20], ['Tidy as you go, then eat', 5]] },
  { key: 'errand', label: 'Errands', est: 30, energy: 'med', imp: 2,
    test: /\b(return|drop off|drop-off|post office|mail|ship|package|parcel|pick up|pickup|bank|pharmacy|refill|prescription|dry clean)\b/i,
    steps: () => [['Gather the thing, plus any receipt or ID', 5], ['Check the opening hours', 2], ['Go. Bundle another errand on the way if it’s easy.', 20], ['Done. Put any receipt somewhere safe.', 2]] },
  { key: 'meeting', label: 'Work', est: 20, energy: 'med', imp: 2,
    test: /\b(meeting|prep for|prepare for|1:1|one on one|agenda|standup|check-in with)\b/i,
    steps: () => [['Reread the invite or last notes', 5], ['Write the goal of the meeting in one sentence', 3], ['List 3 points or questions', 7], ['Open the links and files you’ll need', 5]] },
  { key: 'write', label: 'Work', est: 60, energy: 'high', imp: 2,
    test: /^(write|draft|finish|edit|proofread|outline|revise|rewrite)\b|\b(essay|report|blog|article|proposal|newsletter|caption|captions|brief|deck|slides|presentation|copy|script|bio|press release)\b/i,
    steps: () => [['Open a blank doc and give it a title', 2], ['Brain-dump bullet points, no sentences yet', 5], ['Put the bullets in order', 5], ['Write a messy first draft of one section', 15], ['Draft the next section', 15], ['Read it once and fix the obvious stuff', 10]] },
  { key: 'study', label: 'Learning', est: 30, energy: 'med', imp: 2,
    test: /\b(study|read|course|learn|homework|practice|review notes|lesson|chapter|module|lecture|webinar|tutorial)\b/i,
    steps: () => [['Set up a quiet spot and open the material', 2], ['Focus on just one part for 10 minutes', 10], ['Write 3 things you learned', 5], ['Quick recap: what’s next time?', 3]] },
  { key: 'move', label: 'Self-care', est: 35, energy: 'high', imp: 1,
    test: /\b(workout|work out|gym|run|walk|yoga|stretch|exercise|pilates|swim|bike|hike|dance class)\b/i,
    steps: () => [['Put on your shoes or workout clothes', 3], ['Warm up', 5], ['Do the main part', 20], ['Cool down and stretch', 5]] },
  { key: 'plan', label: 'Plans & Events', est: 45, energy: 'med', imp: 2,
    test: /\b(party|trip|vacation|holiday|birthday|wedding|shower|celebration|event|dinner party|reunion|getaway)\b/i,
    steps: () => [['Write the basics: who, when, where, budget', 10], ['Pick a date', 5], ['Book the main thing or send the invites', 15], ['Make a checklist for the rest', 10]] },
  { key: 'gift', label: 'Plans & Events', est: 30, energy: 'low', imp: 2,
    test: /\b(gift|present|card for)\b/i,
    steps: () => [['List 3 things they love', 5], ['Pick one gift idea', 5], ['Buy or order it', 15], ['Wrap it or write the card', 10]] },
  { key: 'fix', label: 'House Work', est: 45, energy: 'med', imp: 2,
    test: /\b(fix|repair|replace|install|set up|setup|assemble|hang)\b/i,
    steps: () => [['Figure out exactly what needs doing', 5], ['Look up how (one good video or guide)', 10], ['Gather the tools or parts', 5], ['Do it', 20], ['Test it and tidy up', 5]] },
  { key: 'research', label: 'Research', est: 30, energy: 'med', imp: 2,
    test: /\b(research|look into|compare|find out|figure out|decide|choose|pick)\b/i,
    steps: () => [['Write the question in one sentence', 3], ['Find 3 options', 15], ['Quick pros and cons for each', 10], ['Pick one. Good enough is good.', 5]] }
];
const GENERIC = { key: 'other', label: 'Other', est: 30, energy: 'med', imp: 2 };
const genericSteps = est => { const st = [['Open what you need and get set up', 3], ['Write one sentence about what “done” looks like', 3]]; let r = Math.max(est - 11, 10), i = 1; while (r > 0 && st.length < 7) { const m = Math.min(15, r); st.push([i === 1 ? 'Do the first rough piece' : `Keep going, piece ${i}`, m]); r -= m; i++; } st.push(['Quick check, then mark it done', 5]); return st; };
function categorize(t) { for (const c of CATS) if (c.test.test(t)) return c; return GENERIC; }

// ---------- parsing ----------
function parse(raw, opts = {}) {
  const now = opts.now ? new Date(opts.now) : new Date();
  const T = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const plus = n => { const d = new Date(T); d.setDate(d.getDate() + n); return d; };
  const o = { raw: String(raw || '').trim(), notes: [], explicit: {} };
  let s = ' ' + o.raw.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ') + ' ';
  const rm = (re, fn) => { s = s.replace(re, (...a) => fn(...a) === false ? a[0] : ' '); };
  let wd = null, partOfDay = '';
  const setDate = d => { if (!d) return false; o.due = ymd(d); o.explicit.due = 1; };
  const setTime = (h, mi, ap) => { h = +h; mi = +(mi || 0); if (ap) { ap = ap.toLowerCase().replace(/\./g, ''); if (ap[0] === 'p' && h < 12) h += 12; if (ap[0] === 'a' && h === 12) h = 0; } if (h > 23 || mi > 59) return false; o.time = pad(h) + ':' + pad(mi); o.explicit.time = 1; };
  const fut = (m, d, y) => { if (m < 0 || d < 1 || d > 31) return null; let yy = y ? +y : T.getFullYear(); if (yy < 100) yy += 2000; let dt = new Date(yy, m, d); if (dt.getMonth() !== m) return null; if (!y && dt < T) dt = new Date(yy + 1, m, d); return dt; };

  rm(/\s#([\p{L}\d][\p{L}\d_-]*)/gu, (m, p) => { o.project = p.replace(/[-_]/g, ' '); });
  rm(/\s(!{1,3})(?=[\s,.]|$)/g, (m, b) => { o.imp = Math.min(3, b.length + 1); o.explicit.imp = 1; });
  rm(/\s(urgent|asap|a\.s\.a\.p\.?)(?=[\s,.!]|$)/gi, () => { o.imp = 3; o.explicit.imp = 1; });
  rm(/\s(?:for\s|takes?\s|about\s|~)?(\d+(?:\.\d+)?)\s?(m|mins?|minutes?)\b/gi, (m, n) => { o.est = Math.round(+n); o.explicit.est = 1; });
  rm(/\s(?:for\s|takes?\s|about\s|~)?(\d+(?:\.\d+)?)\s?(h|hrs?|hours?)\b/gi, (m, n) => { o.est = Math.round(n * 60); o.explicit.est = 1; });
  rm(/\s(?:for\s|takes?\s|about\s)?(half an hour|an hour|a couple (?:of )?hours|a few minutes)\b/gi, (m, w) => { o.est = /half/i.test(w) ? 30 : /couple/i.test(w) ? 120 : /few/i.test(w) ? 10 : 60; o.explicit.est = 1; });
  // dates written out
  rm(new RegExp('\\s(?:on\\s|by\\s|due\\s|before\\s)?(\\d{4})-(\\d{1,2})-(\\d{1,2})' + END, 'g'), (m, y, mo, d) => setDate(fut(+mo - 1, +d, y)));
  rm(new RegExp('\\s(?:on\\s|by\\s|due\\s|before\\s)?' + MONRE + '\\s(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s(\\d{4}))?' + END, 'gi'), (m, mo, d, y) => setDate(fut(MON.indexOf(mo.slice(0, 3).toLowerCase()), +d, y)));
  rm(new RegExp('\\s(?:on\\s|by\\s|due\\s|before\\s)?(?:the\\s)?(\\d{1,2})(?:st|nd|rd|th)?\\s(?:of\\s)?' + MONRE + '(?:,?\\s(\\d{4}))?' + END, 'gi'), (m, d, mo, y) => setDate(fut(MON.indexOf(mo.slice(0, 3).toLowerCase()), +d, y)));
  rm(new RegExp('\\s(?:on\\s|by\\s|due\\s|before\\s)?(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?' + END, 'g'), (m, mo, d, y) => setDate(fut(+mo - 1, +d, y)));
  rm(/\s(?:on\s|by\s|due\s|before\s)?the\s(\d{1,2})(?:st|nd|rd|th)(?=[\s,.;!?]|$)/gi, (m, d) => { d = +d; if (d < 1 || d > 31) return false; let dt = new Date(T.getFullYear(), T.getMonth(), d); if (dt < T || dt.getDate() !== d) dt = new Date(T.getFullYear(), T.getMonth() + 1, d); return setDate(dt); });
  // times
  rm(/\s(?:at\s|@\s?|by\s|around\s)?(\d{1,2})(?::(\d{2}))?\s?(a\.?m\.?|p\.?m\.?)(?=[\s,.;!?]|$)/gi, (m, h, mi, ap) => setTime(h, mi, ap));
  rm(/\s(?:at|@|around)\s?(\d{1,2}):(\d{2})\b/gi, (m, h, mi) => setTime(h, mi));
  rm(/\s(?:at|@|around)\s(\d{1,2})(?=[\s,.;!?]|$)/gi, (m, h) => { h = +h; if (h > 12 || h < 1) return false; return setTime(h < 8 ? h + 12 : h, 0); });
  rm(/\s(?:at\s)?noon\b/gi, () => setTime(12, 0));
  rm(/\s(?:at\s)?midnight\b/gi, () => setTime(23, 59));
  // relative dates
  rm(/\s(?:on\s|by\s|due\s)?(?:the\s)?day after tomorrow\b/gi, () => { if (!o.due) setDate(plus(2)); });
  rm(/\s(?:by\s|due\s|for\s)?(today|tonight|this (?:morning|afternoon|evening))\b/gi, (m, w) => { if (!o.due) setDate(T); w = w.toLowerCase(); if (w !== 'today') partOfDay = w.replace('this ', '').replace('tonight', 'evening'); });
  rm(/\s(?:by\s|due\s|for\s)?(tomorrow|tmrw|tmr|tmw|tomoro)(?:\s(morning|afternoon|evening|night))?\b/gi, (m, w, p) => { if (!o.due) setDate(plus(1)); if (p) partOfDay = p.toLowerCase().replace('night', 'evening'); });
  rm(/\s(?:in\s)(\d+|a|one|two|three)\s(days?|weeks?)\b/gi, (m, n, u) => { n = { a: 1, one: 1, two: 2, three: 3 }[n.toLowerCase()] || +n; if (!o.due) setDate(plus(n * (/week/i.test(u) ? 7 : 1))); });
  rm(/\s(?:by\s|before\s)?(?:the\s)?(end of (?:the )?week|eow)\b/gi, () => { if (!o.due) setDate(plus((5 - T.getDay() + 7) % 7)); });
  rm(/\s(?:by\s|on\s|over\s)?(?:this\s)?(?:the\s)?weekend\b/gi, () => { if (!o.due) setDate(plus(T.getDay() === 0 ? 0 : (6 - T.getDay()))); });
  rm(/\s(?:by\s|before\s)?(?:the\s)?(end of (?:the )?month|eom)\b/gi, () => { if (!o.due) setDate(new Date(T.getFullYear(), T.getMonth() + 1, 0)); });
  rm(/\snext month\b/gi, () => { if (!o.due) setDate(new Date(T.getFullYear(), T.getMonth() + 1, Math.min(T.getDate(), 28))); });
  rm(/\s(?:by\s)?next week\b/gi, () => { if (!o.due) setDate(plus(7)); });
  rm(/\s(?:on\s|by\s|due\s|before\s)?(this\s|next\s)?(sun|mon|tues|tue|wed|weds|thurs|thur|thu|fri|sat)(?:day|nesday|rsday|sday|urday)?(?:\s(morning|afternoon|evening|night))?(?=[\s,.;!?]|$)/gi, (m, which, d, p) => {
    const i = WDN.findIndex(x => x.startsWith(d.toLowerCase().slice(0, 3)));
    wd = i; if (p) partOfDay = p.toLowerCase().replace('night', 'evening');
    if (!o.due) { let n = (i - T.getDay() + 7) % 7; if (which && /next/i.test(which)) n = n === 0 ? 7 : n + 7; setDate(plus(n)); }
  });
  rm(/\s(?:in the\s)?(morning|afternoon|evening)\b/gi, (m, p) => { partOfDay = p.toLowerCase(); });
  if (partOfDay && !o.time) { o.time = { morning: '09:00', afternoon: '14:00', evening: '19:00' }[partOfDay]; o.explicit.time = 1; }
  if (wd != null && o.due) {
    const dt = new Date(o.due + 'T12:00:00');
    if (dt.getDay() !== wd) o.notes.push(`${MONC[dt.getMonth()]} ${dt.getDate()} is a ${WDC[dt.getDay()]}, not a ${WDC[wd]}. I used the date.`);
  }

  // tidy the words that are left
  let t = s.replace(/[,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (let k = 0; k < 3; k++) t = t.replace(/^(?:(?:i|we)\s+)?(?:really\s+|still\s+|also\s+)?(?:need to|needs to|have to|has to|got to|gotta|must|should|want to|wanna|remember to|don'?t forget to|dont forget|remind me to|make sure (?:to|i)|todo:?|to-do:?|to do:?|task:?|pls|please|try to|maybe)\s+/i, '');
  t = t.replace(/^to\s+/i, '').replace(/\bre:\s*|\bre\s(?=\S)/gi, 'about ');
  for (let k = 0; k < 3; k++) t = t.replace(/\s+(?:on|by|at|due|before|for|this|next|the|in|and|or|due by|from|until)$/i, '');
  t = t.replace(/^[-–—•*·\s]+|[\s.!?:;-]+$/g, '').replace(/\s{2,}/g, ' ');
  if (!t) t = o.raw.replace(/[!#]/g, '').trim() || 'New task';

  const c = categorize(t);
  let X = '', sub = '';
  if (c.parse) { const r = c.parse(t); X = r.X || ''; sub = r.sub || ''; t = r.title || t; }
  else if (c.obj) { X = c.obj(t); if (c.title) t = c.title(t, X); }
  o.title = formatTitle(t, opts.titleCase || 'title');
  o.cat = c.key; o.catLabel = c.label; o.obj = X; o.sub = sub;
  if (!o.est) o.est = c.est;
  if (!o.imp) o.imp = c.imp;
  o.energy = c.energy;
  return o;
}

// ---------- steps ----------
function steps(task, templates) {
  const c = CATS.find(x => x.key === task.cat) || categorize(task.title || '');
  const X = task.obj || '';
  let st;
  const mine = templates && templates[c.key !== 'other' ? c.key : 'other'];
  if (mine && mine.length) { st = mine.map(s => [String(s.t).replace(/\{X\}/g, X ? capWords(X) : 'it'), +s.m || 5]); }
  else if (c.steps) st = c.steps(X, task.sub);
  else st = genericSteps(+task.est || 30);
  // stretch to fit a longer task
  const want = +task.est || 0, sum = st.reduce((a, s) => a + s[1], 0);
  if (task.estSet && want > sum * 1.4 && st.length < 8) {
    // add "keep going" time right after the main piece of work, before any wrap-up steps
    let at = 0; st.forEach((x, i) => { if (x[1] >= st[at][1]) at = i; });
    const main = st[at][0].replace(/[.:]$/, '').replace(/^\w/, c => c.toLowerCase());
    let extra = want - sum; const add = [];
    while (extra > 5 && st.length + add.length < 8) { const m = Math.min(15, extra); add.push([`Keep going (${main}): ${m} more minutes`, m]); extra -= m; }
    st.splice(at + 1, 0, ...add);
  }
  return st.map(([t, m]) => ({ t, m }));
}
// Turn a finished task's steps into a reusable template ({X} stands in for the thing or person).
function toTemplate(task) {
  const X = (task.obj || '').trim();
  return (task.steps || []).map(s => ({ t: X ? String(s.t).replace(new RegExp(X.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '{X}') : String(s.t), m: +s.m || 5 })).slice(0, 12);
}
function describe(p, fmtDate, fmtTime) {
  const bits = [];
  if (p.due) bits.push(fmtDate(p.due) + (p.time ? ' ' + fmtTime(p.time) : ''));
  else if (p.time) bits.push('Today ' + fmtTime(p.time));
  bits.push('~' + (p.est >= 60 && p.est % 60 === 0 ? p.est / 60 + ' h' : p.est + ' min'));
  if (p.project || p.catLabel) bits.push(p.project || p.catLabel);
  if (p.imp === 3) bits.push('important');
  return bits;
}
const CAT_LIST = ['Job Application', 'Work', 'Bills', 'Paperwork', 'House Work', 'Errands', 'Emails & Messages', 'Calls', 'Appointments', 'Learning', 'Self-care', 'Plans & Events', 'Research', 'Other'];
const CAT_COLOR = { 'Job Application': '#7b4fd0', 'Work': '#2f6fdf', 'Bills': '#d23b4e', 'Paperwork': '#b7791f', 'House Work': '#2b9a6a', 'Errands': '#e0702b', 'Emails & Messages': '#0b8ea3', 'Calls': '#0b8ea3', 'Appointments': '#c2417a', 'Learning': '#5c6bc0', 'Self-care': '#3aa17e', 'Plans & Events': '#d14b8f', 'Research': '#6b7280', 'Other': '#8a8a8a' };
const Brain = { cats: CAT_LIST, catColor: l => CAT_COLOR[l] || '#8a8a8a', parse, steps, toTemplate, describe, categorize: t => categorize(t).key, formatTitle, labelFor: k => ((CATS.find(c => c.key === k) || GENERIC).label) };
if (typeof module !== 'undefined' && module.exports) module.exports = Brain; else root.Brain = Brain;
})(typeof window !== 'undefined' ? window : globalThis);
