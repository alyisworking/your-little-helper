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
  ai: 'AI', chatgpt: 'ChatGPT', claude: 'Claude', anthropic: 'Anthropic', openai: 'OpenAI', coursera: 'Coursera', udemy: 'Udemy', edx: 'edX', duolingo: 'Duolingo', skillshare: 'Skillshare', masterclass: 'MasterClass', hubspot: 'HubSpot', jira: 'Jira', asana: 'Asana', figma: 'Figma', excel: 'Excel', powerpoint: 'PowerPoint',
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
const x = (X, alt) => !X ? alt : /^(your|the) /.test(X) ? X : capWords(X);
const FAMILY = new Set(['mom', 'mum', 'dad', 'grandma', 'grandpa', 'nana', 'papa']);
const REL = new Set(['landlord', 'boss', 'manager', 'friend', 'friends', 'partner', 'roommate', 'neighbour', 'neighbor', 'team', 'sister', 'brother', 'teacher', 'coach']);
const THE = new Set(['recruiter', 'client', 'clients', 'doctor', 'dentist', 'bank', 'school', 'hiring']);
const who = w => { const l = w.toLowerCase(); return FAMILY.has(l) ? cap(l) : REL.has(l) ? 'your ' + l : THE.has(l) ? 'the ' + l : NOT_NAME.has(l) ? '' : w; };
const has = (t, re) => re.test(t || '');
const CATS = [
  { key: 'message', label: 'Emails & Messages', est: 15, energy: 'med', imp: 2,
    test: /^(email|e-mail|message|msg|text|dm|whatsapp|reply(?: to)?|respond to|write (?:back )?to|follow(?:[ -])?up(?: with| on)?|send (?:a )?(?:note|message|email) to|thank)\b/i,
    obj: t => { const m = t.match(/^(?:email|e-mail|message|msg|text|dm|whatsapp|reply(?: to)?|respond to|write (?:back )?to|follow(?:[ -])?up(?: with| on)?|send (?:a )?(?:note|message|email) to|thank)\s+(?:my\s+|the\s+)?(\S+)/i); return m ? who(m[1]) : ''; },
    title: (t, X) => X && !/^(your|the) /.test(X) ? t.replace(new RegExp('\\b' + X + '\\b', 'i'), capWords(X)) : t,
    steps: (X, sub, t) => {
      const who = x(X, 'them');
      if (has(t, /^(text|msg|dm|message|whatsapp)\b/)) return [[`Open your chat with ${who}`, 1], ['Type what you want to say. Short is fine.', 3], ['Read it once and send', 1]];
      if (has(t, /^(reply|respond)/)) return [[`Open the message from ${who}`, 1], ['Decide your answer in one sentence', 3], ['Write the reply', 6], ['Read it once and send', 2]];
      if (has(t, /^follow/)) return [[`Find your last message with ${who}`, 2], ['Write a short, friendly nudge (2 or 3 sentences)', 5], ['Send it and note today’s date', 2]];
      if (has(t, /^thank/)) return [['Write 2 lines: what they did and how it helped', 5], ['Send it', 1]];
      return [[X ? `Find your last email with ${who}, or start a new one` : 'Open your inbox and start a new email', 2], ['Write the subject line and 3 bullet points', 5], ['Turn the bullets into short sentences', 7], ['Check names and typos, then send', 3]];
    } },
  { key: 'call', label: 'Calls', est: 15, energy: 'med', imp: 2,
    test: /^(call|phone|ring|facetime|ring up|call back)\b(?!\s+(?:bill|plan|payment))/i,
    obj: t => { const m = t.match(/^(?:call back|ring up|call|phone|ring|facetime)\s+(?:the\s+|my\s+)?(\S+)/i); return m && !['about', 're', 'to', 'back'].includes(m[1].toLowerCase()) ? (who(m[1]) || 'the ' + m[1].toLowerCase()) : ''; },
    title: (t, X) => X && !/^(your|the) /.test(X) ? t.replace(new RegExp('\\b' + X + '\\b', 'i'), capWords(X)) : t,
    steps: X => [[`Find the number for ${x(X, 'them')}`, 2], ['Write down what you need to ask or say', 5], ['Make the call. Voicemail counts: leave a short message.', 10], ['Write down what you agreed on, or the next step', 3]] },
  { key: 'bill', label: 'Bills', est: 10, energy: 'low', imp: 3, money: true,
    test: /\b(pay|bills?|invoice|rent|mortgage|credit card|utilities|tuition|subscription|membership|transfer money|e-?transfer)\b/i,
    parse(t) {
      let m;
      if ((m = t.match(/^(?:pay\s+)?(?:the\s+|my\s+|our\s+)?bills?\s+(?:for|to|from|with|at|on)\s+(?:the\s+|my\s+)?(.+)$/i))) return { X: m[1], title: `Pay ${capWords(m[1])} bill` };
      if ((m = t.match(/^(?:pay\s+)?(?:the\s+|my\s+|our\s+)?(.+?)\s+bills?$/i))) return { X: m[1], title: `Pay ${capWords(m[1])} bill` };
      if ((m = t.match(/^(?:pay\s+|renew\s+|cancel\s+)?(?:the\s+|my\s+|our\s+)?(.+?)\s+(subscription|membership)$/i))) return { X: m[1], title: t };
      if ((m = t.match(/^(?:pay\s+)(?:the\s+|my\s+|our\s+)?(.+)$/i))) return { X: m[1], title: `Pay ${m[1]}` };
      return { X: '', title: t };
    },
    steps: (X, sub, t) => {
      const who = x(X, 'the');
      if (has(t, /\brent\b/)) return [['Check the rent amount and how your landlord takes payment', 2], ['Send the e-transfer or payment', 5], ['Save the confirmation or receipt', 2], ['Set a reminder for next month', 1]];
      if (has(t, /credit card|visa|mastercard|amex/)) return [[`Log in to your ${X ? capWords(X) + ' ' : ''}credit card account`, 3], ['Check the statement balance and the minimum payment', 3], ['Pay the full balance if you can, or at least the minimum', 5], ['Save the confirmation number', 2]];
      if (has(t, /subscription|membership|netflix|spotify|disney|gym|apple|amazon prime/)) return [[`Log in to ${x(X, 'the account')}`, 3], ['Check the charge and the renewal date', 2], ['Decide: keep it or cancel it?', 3], ['Pay or cancel, then save the confirmation', 5]];
      if (has(t, /e-?transfer|transfer money|send money/)) return [['Check who you’re paying and how much', 2], ['Open your banking app', 1], ['Send the e-transfer', 3], ['Screenshot the confirmation', 1]];
      return [[`Open the ${who === 'the' ? '' : who + ' '}bill (email, app or website)`.replace('  ', ' '), 3], ['Check the amount owing and the due date', 2], [`Pay it in your banking app or the ${who === 'the' ? 'company’s' : who} app`, 5], ['Save the confirmation number', 2], ['Note when the next bill is due', 1]];
    } },
  { key: 'study', label: 'School & Learning', est: 45, energy: 'med', imp: 2,
    test: /\b(study|studying|courses?|class|classes|academy|literacy|learn|learning|homework|assignments?|essays?|practi[cs]e|review notes|lessons?|chapters?|modules?|lectures?|webinars?|workshops?|tutorials?|exams?|quiz(?:zes)?|midterms?|finals|certificat\w*|training|bootcamp|syllabus|thesis|dissertation|lab report|research paper|reading list|coursera|udemy|edx|duolingo|skillshare|khan academy|linkedin learning|masterclass)\b|^read\b/i,
    obj: t => t.replace(/^(?:finish|complete|do|start|continue|take|study(?:\s+for)?|learn(?:\s+about)?|watch|attend|work\s+on|go\s+to|sign\s+up\s+for|enrol{1,2}\s+in|register\s+for|read|practi[cs]e)\s+(?:the\s+|my\s+|a\s+|an\s+|some\s+)?/i, '').replace(/^(?:module|lesson|chapter|unit|week|part|section)\s+\d+\s+(?:of|in|from|for)\s+(?:the\s+|my\s+)?/i, '').replace(/\s+(?:course|class|program|programme)$/i, '').trim(),
    steps: (X, sub, t, task) => {
      const topic = X ? formatTitle(X, 'title') : 'it', link = task && task.link;
      const L = what => link ? [`Open the ${what} link`, 1] : [`Find the ${what} link and paste it into this task`, 2];
      if (has(t, /\b(exams?|quiz(?:zes)?|midterms?|finals)\b/)) return [L('study guide or syllabus'), ['List every topic that will be on it', 5], ['Rate each topic: know it, kind of, no idea', 3], ['Study the weakest topic for 20 minutes', 20], ['Quiz yourself with 5 practice questions', 10], ['Pick the next topic for your next session', 2]];
      if (has(t, /homework|assignment|essay|paper|lab report|thesis|dissertation|project/)) return [L('assignment brief'), ['Highlight what’s being asked, the due date and how it’s graded', 5], ['Research: find 3 good sources and save their links here', 20], ['Outline it in bullet points', 10], ['Write the first draft, messy is fine', 25], ['Check it against the brief, add citations, submit', 10]];
      if (has(t, /chapter|reading|^read\b|article|book\b/)) return [L('reading'), ['Skim the headings and summary first', 3], ['Read one section with a timer on', 15], ['Write 3 notes in your own words', 5], ['Write down one question you still have', 2]];
      if (has(t, /lecture|webinar|workshop|seminar|\bclass\b/) && !has(t, /course/)) return [L('class'), ['Skim the topic or slides beforehand', 5], ['Join and take notes', 45], ['Write your 3 biggest takeaways', 5], ['Note any homework or follow-ups', 2]];
      if (has(t, /course|academy|module|lesson|certific|training|bootcamp|tutorial|coursera|udemy|edx|duolingo|skillshare|khan|linkedin learning|masterclass/))
        return [L(`${topic}`), [`See how many lessons ${topic} has and pick today’s one`, 3], ['Watch or read one lesson', 20], ['Write 3 key ideas in your own words', 5], ['Do the quiz or practice exercise for that lesson', 10], ['Mark your progress and note where to start next time', 2]];
      return [link ? [`Open your ${topic} resource`, 1] : [`Find one good resource on ${topic} (course, article or video) and paste the link here`, 10], [`Write what you want to be able to do with ${topic} afterwards`, 3], ['Learn for 20 minutes, one section only', 20], ['Test yourself: explain it in 3 sentences or try a quick quiz', 10], ['Note what to learn next', 2]];
    } },
  { key: 'job', label: 'Job Application', est: 50, energy: 'high', imp: 2,
    test: /\b(apply|application|job|resume|résumé|cv|cover letter|interview|recruiter|linkedin|portfolio|networking|coffee chat|hiring manager)\b/i,
    parse(t) {
      let m;
      if ((m = t.match(/^apply\s+(?:for\s+(?:the\s+|a\s+)?(?:job|role|position)\s+)?(?:to|at|with|for)\s+(?:the\s+)?(.+)$/i))) { const X = m[1].replace(/\s+(?:job|role|position|posting|opening)$/i, ''); return { X, title: `Apply to ${capWords(X)}`, sub: 'apply' }; }
      if (/interview/i.test(t)) { m = t.match(/interview\s+(?:with|at|for)\s+(.+)$/i) || t.match(/^(?:prep(?:are)? for\s+)?(.+?)\s+interview/i); const X = m ? m[1].replace(/^(?:the|my|an?)\s+/i, '') : ''; return { X, title: X ? `Prep for ${capWords(X)} interview` : 'Prep for interview', sub: 'interview' }; }
      if (/cover letter/i.test(t)) { m = t.match(/cover letter\s+(?:for|to)\s+(.+)$/i); return { X: m ? m[1] : '', title: t, sub: 'cover' }; }
      if (/coffee chat|networking/i.test(t)) return { X: '', title: t, sub: 'network' };
      if (/\b(resume|résumé|cv|linkedin|portfolio)\b/i.test(t)) return { X: '', title: t, sub: 'update' };
      return { X: '', title: t, sub: /apply|application/i.test(t) ? 'apply' : 'update' };
    },
    steps: (X, sub) => {
      const co = x(X, 'the company');
      if (sub === 'interview') return [['Reread the job posting', 5], [`Look up ${co}: recent news, products, values`, 10], ['Write 3 short stories: the situation, what you did, the result', 15], ['Practise “tell me about yourself” out loud once', 5], ['Write 3 questions to ask them', 5], ['Sort out the logistics: link or route, outfit, time', 5]];
      if (sub === 'cover') return [[`Reread the ${X ? co + ' ' : ''}job posting`, 3], ['Note why you want this role, in one sentence', 3], ['Pick one result from your past work that fits', 5], ['Write the draft: why them, why you, that result', 20], ['Read it out loud once, fix and save', 5]];
      if (sub === 'network') return [['Pick who you’ll reach out to', 3], ['Write a short, warm message', 7], ['Send it', 1], ['Note the date so you can follow up in a week', 1]];
      if (sub === 'apply') return [[`Open the ${X ? co + ' ' : ''}posting and save a copy (postings disappear)`, 3], ['Highlight the 3 skills they mention most', 5], ['Tweak your resume: headline and 2 bullets that match', 15], [`Write a short cover letter: why ${co}, why you, one result`, 20], ['Proofread both once, then submit', 5], ['Log it: date, role, link, contact', 2]];
      return [['Open your resume or profile', 2], ['Pick one section to improve today', 2], ['Rewrite it with numbers and results', 15], ['Ask: would a recruiter get it in 6 seconds?', 3], ['Save it and update the date', 1]];
    } },
  { key: 'book', label: 'Appointments', est: 15, energy: 'low', imp: 2,
    test: /^(book|schedule|reschedule|reserve|make an? (?:appointment|reservation|booking))\b|\bappointment\b/i,
    parse(t) {
      const m = t.match(/^(book|schedule|reschedule|make)\s+(?:an?\s+|my\s+)?(dentist|doctor|physio|physiotherapist|massage|haircut|hair|eye exam|optometrist|vet|nails?|chiro|chiropractor|lashes|brows|facial|therapist|counsellor|counselor)\b(.*)$/i);
      if (m && !/appointment/i.test(t)) return { X: m[2], title: `${cap(m[1].toLowerCase())} ${m[2]} appointment${m[3]}` };
      return { X: (t.match(/(?:book|schedule|reschedule|reserve)\s+(?:an?\s+|my\s+|the\s+)?(.+?)(?:\s+appointment)?$/i) || [])[1] || '', title: t };
    },
    steps: (X, sub, t) => {
      const what = X ? X.toLowerCase() : '';
      const health = /dentist|doctor|physio|eye|optometrist|chiro|therapist|counsel|clinic|vet/.test(t);
      const st = [[`Find the ${what ? what + ' ' : ''}booking link or phone number`, 3], ['Check your calendar for 2 or 3 times that work', 3], [has(t, /^reschedule/) ? 'Cancel the old time and book the new one' : 'Book the appointment', 5], ['Add the date and time here so you get a reminder', 2]];
      if (health) st.push(['Note what to bring: care card, insurance, questions', 3]);
      return st;
    } },
  { key: 'admin', label: 'Paperwork', est: 40, energy: 'high', imp: 3,
    test: /\b(tax(?:es)?|forms?|paperwork|renew|license|licence|passport|claim|receipts?|expenses?|insurance|benefits|ei|cra|lease|contract|documents?|reimburse(?:ment)?|refund|sign)\b/i,
    steps: (X, sub, t) => {
      if (has(t, /\btax/)) return [['Make one folder for this year’s tax slips', 3], ['Gather your slips and receipts (check your email and CRA My Account)', 15], ['Open your tax software and fill in one section', 20], ['Review the summary page', 10], ['File it and save the confirmation', 5]];
      if (has(t, /insurance|policy/) && has(t, /renew/)) return [['Find your current policy and renewal date', 5], ['Optional: get 1 or 2 quotes to compare', 20], ['Renew online or call your broker', 15], ['Save the new policy documents', 3]];
      if (has(t, /renew|passport|licen[cs]e|\bid\b/)) return [['Check the expiry date and what the renewal needs', 5], ['Fill in the renewal form online', 15], ['Get photos or documents ready if needed', 15], ['Submit, pay, and save the confirmation', 5], ['Add the pickup or delivery date here', 2]];
      if (has(t, /claim|reimburse|refund|insurance|expense/)) return [['Find the receipts or documents', 5], ['Log in to the claim portal', 3], ['Fill in the claim, one section at a time', 10], ['Upload the receipts and submit', 5], ['Note the claim number', 1]];
      if (has(t, /sign|lease|contract/)) return [['Open the document', 2], ['Read the key parts: dates, money, cancellation', 10], ['Write down any questions and ask them', 5], ['Sign it and save a copy', 3]];
      return [['Gather the documents and logins you need', 10], ['Fill in one section at a time', 15], ['Double-check names, numbers and dates', 5], ['Submit it and save the confirmation', 5]];
    } },
  { key: 'laundry', label: 'House Work', est: 25, energy: 'low', imp: 1,
    test: /\b(laundry|wash(?:ing)? (?:clothes|sheets|towels)|fold (?:clothes|laundry)|change (?:the )?sheets)\b/i,
    steps: (X, sub, t) => has(t, /sheets/) ? [['Strip the bed', 3], ['Put the sheets in the wash', 2], ['Put fresh sheets on the bed', 7], ['Dry the old ones and put them away', 5]]
      : [['Gather everything into one basket', 3], ['Start the wash', 2], ['Move it to the dryer. Set a timer so you don’t forget.', 3], ['Fold while listening to something you like', 10], ['Put it all away', 5]] },
  { key: 'dishes', label: 'House Work', est: 15, energy: 'low', imp: 1,
    test: /\b(dishes|dishwasher|kitchen sink)\b/i,
    steps: (X, sub, t) => has(t, /unload|empty/) ? [['Open the dishwasher', 1], ['Put away the cutlery first', 3], ['Then plates and bowls', 4], ['Then cups', 2]]
      : [['Clear everything to one side of the sink', 2], ['Load or wash the easy stuff first', 5], ['Do the pots and pans', 5], ['Wipe the counter, done', 2]] },
  { key: 'clean', label: 'House Work', est: 30, energy: 'med', imp: 1,
    test: /\b(clean|tidy|vacuum|mop|dust|declutter|organi[sz]e (?:my |the )?(?:room|closet|desk|drawer|kitchen|bathroom|fridge|garage)|wipe|take out (?:the )?(?:trash|garbage|recycling)|trash|garbage|recycling)\b/i,
    steps: (X, sub, t) => {
      if (has(t, /trash|garbage|recycling/)) return [['Tie up the bags', 2], ['Check the recycling too', 2], ['Take them out', 3], ['Put fresh bags in', 1]];
      if (has(t, /bathroom|toilet|shower/)) return [['Spray the sink, toilet and shower, then let it sit', 3], ['Wipe the sink and mirror', 5], ['Scrub the toilet', 5], ['Rinse the shower or tub', 5], ['Quick sweep of the floor', 3]];
      if (has(t, /kitchen|stove|oven/)) return [['Clear the counters', 5], ['Dishes into the dishwasher or sink', 5], ['Wipe the counters and stove', 5], ['Take out the trash', 2], ['Sweep the floor', 3]];
      if (has(t, /fridge/)) return [['Toss anything expired', 5], ['Take out one shelf and wipe it', 5], ['Wipe the rest of the shelves', 10], ['Put things back, oldest at the front', 5]];
      if (has(t, /closet|drawer|declutter|organi/)) return [['Grab 3 bags: keep, donate, toss', 2], ['Empty one shelf or drawer', 5], ['Sort it into the bags', 10], ['Put the keep pile back neatly', 5], ['Put the donate bag by the door', 1]];
      if (has(t, /desk/)) return [['Clear everything off the desk', 3], ['Toss trash and put away dishes', 3], ['Wipe it down', 2], ['Put back only what you use daily', 5]];
      if (has(t, /vacuum|mop/)) return [['Pick up things on the floor', 5], ['Vacuum one room at a time', 15], ['Mop if needed', 10]];
      if (has(t, /bedroom|room/)) return [['Put on music and grab a basket', 2], ['Clothes into the hamper or closet', 5], ['Clear your nightstand and surfaces', 5], ['Make the bed', 3], ['Quick vacuum', 5]];
      return [['Put on music and grab a bag or basket', 2], ['Clear just one surface', 10], ['Move things that belong somewhere else', 10], ['Quick wipe or vacuum', 10], ['Stop and look at what you did', 1]];
    } },
  { key: 'shop', label: 'Errands', est: 30, energy: 'med', imp: 2,
    test: /\b(groceries|grocery|shopping|shop for|buy|order|get more|restock|top up)\b/i,
    parse(t) { if (/^(?:get|do|go)\s+(?:the\s+)?groceries|^groceries$|^grocery shopping$|^go grocery/i.test(t)) return { X: 'groceries', title: 'Get groceries', sub: 'groceries' }; const m = t.match(/^(?:buy|order|get more|restock|shop for)\s+(?:a\s+|an\s+|some\s+|the\s+|new\s+)?(.+)$/i); return { X: m ? m[1] : '', title: t, sub: /grocer/i.test(t) ? 'groceries' : 'buy' }; },
    steps: (X, sub) => sub === 'groceries'
      ? [['Check the fridge and pantry', 5], ['Write the list, grouped by aisle', 5], ['Shop, or order online', 30], ['Put it all away', 10]]
      : [[`Decide exactly what you need${X ? ' (' + X + ')' : ''}: size, colour, budget`, 5], ['Compare 2 or 3 options', 10], ['Buy it', 5], ['Note when it arrives or when to pick it up', 2]] },
  { key: 'cook', label: 'House Work', est: 45, energy: 'med', imp: 1,
    test: /\b(cook|meal prep|make (?:dinner|lunch|breakfast|food)|bake|recipe)\b/i,
    steps: (X, sub, t) => has(t, /meal prep/) ? [['Pick 2 or 3 meals for the week', 5], ['Write the grocery list', 5], ['Cook the base: grains, protein, veg', 40], ['Portion into containers', 10], ['Label and put them in the fridge', 5]]
      : [['Pick the recipe', 5], ['Check you have the ingredients', 5], ['Prep: wash, chop, measure', 15], ['Cook it', 20], ['Tidy as you go, then eat', 5]] },
  { key: 'errand', label: 'Errands', est: 30, energy: 'med', imp: 2,
    test: /\b(return|drop off|drop-off|post office|mail|ship|package|parcel|pick up|pickup|bank|pharmacy|refill|prescription|dry clean)\b/i,
    steps: (X, sub, t) => {
      if (has(t, /return/)) return [['Find the item and the receipt or order number', 3], ['Check the return policy and deadline', 3], ['Print or save the return label if needed', 5], ['Drop it off', 15], ['Keep the drop-off receipt until the refund lands', 1]];
      if (has(t, /pick ?up|pickup|prescription|refill|pharmacy/)) return [['Check it’s ready (app, email or call)', 2], ['Check the opening hours', 1], ['Bring your ID or order number', 1], ['Go pick it up', 20]];
      if (has(t, /mail|ship|post|package|parcel/)) return [['Pack it and write the address', 10], ['Go to the post office or drop box', 15], ['Keep the tracking number', 1]];
      return [['Gather what you need to bring, plus any receipt or ID', 5], ['Check the opening hours', 2], ['Go. Bundle another errand on the way if it’s easy.', 20], ['Done. Put any receipt somewhere safe.', 2]];
    } },
  { key: 'meeting', label: 'Work', est: 20, energy: 'med', imp: 2,
    test: /\b(meeting|prep for|prepare for|1:1|one on one|agenda|standup|check-in with)\b/i,
    steps: (X, sub, t, task) => has(t, /stand-?up|check-in/) ? [[task && task.link ? 'Open the meeting link' : 'Find the meeting link and paste it into this task', 1], ['Jot 3 lines: what you did, what\u2019s next, any blockers', 3], ['Join on time', 15]] : [[task && task.link ? 'Open the meeting link and reread the invite' : 'Find the invite and paste the meeting link into this task', 3], ['Write the goal of the meeting in one sentence', 3], ['Check dependencies: anything you need from someone before it?', 3], ['List 3 points or questions', 7], ['Open the files you\u2019ll need', 5]] },
  { key: 'write', label: 'Work', est: 60, energy: 'high', imp: 2,
    test: /^(write|draft|finish|edit|proofread|outline|revise|rewrite|create|design|make)\b|\b(essay|report|blog|article|proposal|newsletter|caption|captions|brief|deck|slides|presentation|copy|script|bio|press release|post|campaign|content calendar)\b/i,
    steps: (X, sub, t, task) => {
      const mats = task && task.link ? ['Open the link and gather any other materials you need', 5] : ['Gather the links, data and materials into this task', 5];
      const deps = ['Check dependencies: anything you need from someone? Ask now', 3];
      if (has(t, /report|analysis|recap|summary/)) return [['Write the question this report answers', 3], deps, mats, ['Outline the sections', 5], ['Write the key findings first', 20], ['Add the charts and details', 15], ['Proofread and share it', 5]];
      if (has(t, /deck|slides|presentation/)) return [['Write the one main message in a sentence', 3], mats, ['List 5 to 7 slide titles', 5], ['Fill each slide with 1 to 3 bullets', 20], ['Add visuals or charts', 15], ['Practise it once out loud', 10]];
      if (has(t, /caption|post\b|instagram|tiktok|reel/)) return [['Decide the goal of the post in one line', 2], ['Write 3 hook options', 5], ['Pick one and write the caption', 10], ['Pick or make the visual', 10], ['Schedule it or post it', 3]];
      if (has(t, /newsletter|campaign|email blast/)) return [['Write the one thing readers should do', 3], ['Draft the subject line, 3 options', 5], ['Write the body: hook, value, call to action', 20], ['Add images and links', 10], ['Send yourself a test, then schedule', 5]];
      if (has(t, /proofread|edit|revise/)) return [['Read it once without fixing anything', 10], ['Fix the big things: order and missing parts', 15], ['Fix the small things: typos and wording', 10], ['Save the final version', 1]];
      return [['Open a doc and write the title', 2], mats, deps, ['Brain-dump bullet points, no sentences yet', 5], ['Put the bullets in order', 5], ['Draft the first section, messy is fine', 15], ['Draft the rest', 15], ['Read it once and fix the obvious stuff', 10]];
    } },
  { key: 'work', label: 'Work', est: 60, energy: 'high', imp: 2,
    test: /\b(project|client|deliverables?|launch|roadmap|strategy|analysis|audit|stakeholders?|kick-?off|onboard\w*|pitch|spreadsheet|dashboard|okrs?|kpis?|q[1-4]|quarterly|sprint|ticket|jira|asana|figma|handoff|hand-off)\b|\bwork\b(?!\s*out)/i,
    steps: (X, sub, t, task) => [['Write the goal and what “done” looks like', 3], ['Check dependencies: who or what are you waiting on? Send those asks now', 5], [task && task.link ? 'Open the link and gather the other files and materials you need' : 'Gather the links, files and materials into this task', 5], ['Do the first piece, rough is fine', 25], ['Ask someone for a quick review or feedback', 3], ['Finish it, share it, and note any follow-ups', 10]] },
  { key: 'move', label: 'Self-care', est: 30, energy: 'high', imp: 1,
    test: /\b(workout|work out|gym|run|walk|yoga|stretch|exercise|pilates|swim|bike|hike|dance class|meditate|nap|rest)\b/i,
    steps: (X, sub, t) => has(t, /walk/) ? [['Put on shoes and grab your keys', 2], ['Walk for 10 minutes, any direction', 10], ['Turn around and come back', 10]]
      : has(t, /meditate|nap|rest/) ? [['Find a quiet spot and silence your phone', 2], ['Set a timer', 1], ['Rest or breathe until it rings', 15]]
      : [['Put on your shoes or workout clothes', 3], ['Warm up', 5], ['Do the main part', 20], ['Cool down and stretch', 5], ['Drink some water', 1]] },
  { key: 'plan', label: 'Plans & Events', est: 45, energy: 'med', imp: 2,
    test: /\b(party|trip|vacation|holiday|birthday|wedding|shower|celebration|event|dinner party|reunion|getaway|travel)\b/i,
    steps: (X, sub, t) => has(t, /trip|vacation|travel|getaway/) ? [['Write the basics: where, when, budget', 10], ['Book transport', 20], ['Book where you’ll stay', 20], ['Make a packing list', 10], ['Save confirmations in one place', 5]]
      : [['Write the basics: who, when, where, budget', 10], ['Pick a date', 5], ['Book the place or send the invites', 15], ['Make a checklist for the rest', 10]] },
  { key: 'gift', label: 'Plans & Events', est: 30, energy: 'low', imp: 2,
    test: /\b(gift|present|card for)\b/i,
    steps: () => [['List 3 things they love', 5], ['Pick one gift idea and set a budget', 5], ['Buy or order it', 15], ['Wrap it or write the card', 10]] },
  { key: 'fix', label: 'House Work', est: 45, energy: 'med', imp: 2,
    test: /\b(fix|repair|replace|install|set up|setup|assemble|hang|update)\b/i,
    steps: () => [['Figure out exactly what needs doing', 5], ['Look up how (one good video or guide)', 10], ['Gather the tools or parts', 5], ['Do it', 20], ['Test it and tidy up', 5]] },
  { key: 'habit', label: 'Habits', est: 5, energy: 'low', imp: 1,
    test: /^(take|water|feed|drink|floss|brush|charge|plug in|empty|stretch|journal|meditate|make the bed|walk the dog|check)\b|\b(vitamins?|meds|medication|plants|skincare|sunscreen)\b/i,
    steps: (X, sub, t, task) => [['Get what you need for it', 1], [`Do it: ${t}`, 5], ['Tick it off. That’s a win.', 1]] },
  { key: 'research', label: 'Research', est: 30, energy: 'med', imp: 2,
    test: /\b(research|look into|compare|find out|figure out|decide|choose|pick)\b/i,
    steps: () => [['Write the question in one sentence', 3], ['Find 3 options', 15], ['Quick pros and cons for each', 10], ['Pick one. Good enough is good.', 5]] }
];
const GENERIC = { key: 'other', label: 'Other', est: 30, energy: 'med', imp: 2 };
const genericSteps = (est, title) => { const st = [[title ? `Open what you need for “${title}”` : 'Open what you need and get set up', 3], ['Write one sentence about what “done” looks like', 3]]; let r = Math.max(est - 11, 10), i = 1; while (r > 0 && st.length < 7) { const m = Math.min(15, r); st.push([i === 1 ? 'Do the first rough piece' : `Keep going, piece ${i}`, m]); r -= m; i++; } st.push(['Quick check, then mark it done', 5]); return st; };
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

  rm(/\s((?:https?:\/\/|www\.)[^\s<>"]+)/gi, (m, u) => { o.link = /^www\./i.test(u) ? 'https://' + u : u; });
  const setRep = (n, unit) => { o.repeat = { n: Math.max(1, +n || 1), unit }; };
  rm(/\s(?:every\s+(?:single\s+)?day|daily|each\s+day|everyday)\b/gi, () => setRep(1, 'day'));
  rm(/\s(?:every\s+weekday|on\s+weekdays|weekdays)\b/gi, () => setRep(1, 'weekday'));
  rm(/\s(?:every\s+(?:other|2|two)\s+weeks?|bi-?weekly|fortnightly)\b/gi, () => setRep(2, 'week'));
  rm(/\severy\s+(\d+|two|three|four)\s+(days?|weeks?|months?)\b/gi, (m, n, u) => setRep({ two: 2, three: 3, four: 4 }[n.toLowerCase()] || n, u.toLowerCase().replace(/s$/, '')));
  const DAY = '(?:sun|mon|tues|tue|wed|weds|thurs|thur|thu|fri|sat)(?:day|nesday|rsday|sday|urday)?s?';
  const dayIdx = w => WDN.findIndex(x => x.startsWith(w.toLowerCase().slice(0, 3)));
  const setDays = m => { const ds = [...new Set((m.match(new RegExp(DAY, 'gi')) || []).map(dayIdx).filter(i => i >= 0))].sort((a, b) => a - b); if (ds.length < 2) return false; o.repeat = { n: 1, unit: 'days', days: ds }; if (!o.due) setDate(firstOn(ds, T)); };
  rm(new RegExp(`\\s(?:every|each|on)\\s+${DAY}(?:\\s*(?:,|&|\\/|\\+|and|\\s)\\s*(?:and\\s+)?${DAY})+(?=[\\s,.;!?]|$)`, 'gi'), m => setDays(m));
  rm(new RegExp(`\\s${DAY}(?:\\s*(?:\\/|&|\\+)\\s*${DAY})+(?=[\\s,.;!?]|$)`, 'gi'), m => setDays(m));
  rm(/\s(?:every|each)\s+(sun|mon|tues|tue|wed|weds|thurs|thur|thu|fri|sat)(?:day|nesday|rsday|sday|urday)?s?\b/gi, (m, d) => { setRep(1, 'week'); const i = WDN.findIndex(x => x.startsWith(d.toLowerCase().slice(0, 3))); if (!o.due) { const n = (i - T.getDay() + 7) % 7; setDate(plus(n)); } });
  rm(/\s(?:every\s+week|weekly|each\s+week)\b/gi, () => setRep(1, 'week'));
  rm(/\s(?:every\s+other\s+month)\b/gi, () => setRep(2, 'month'));
  rm(/\s(?:every\s+month|monthly|each\s+month)\b/gi, () => setRep(1, 'month'));
  rm(/\s(?:every\s+year|yearly|annually|each\s+year)\b/gi, () => setRep(1, 'year'));
  rm(/\s#([\p{L}\d][\p{L}\d_-]*)/gu, (m, p) => { o.project = p.replace(/[-_]/g, ' '); });
  rm(/\s(!{1,3})(?=[\s,.]|$)/g, (m, b) => { o.imp = Math.min(3, b.length + 1); o.explicit.imp = 1; });
  rm(/\s(urgent|asap|a\.s\.a\.p\.?)(?=[\s,.!]|$)/gi, () => { o.imp = 3; o.explicit.imp = 1; });
  const setAmt = v => { const n = parseFloat(String(v).replace(/,/g, '')); if (!(n > 0)) return false; o.amount = Math.round(n * 100) / 100; o.explicit.amount = 1; };
  rm(/\s(?:for\s|of\s|is\s|costs?\s|about\s)?(?:CA?\$|\$)\s?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?=[\s,;!?]|\.(?:\s|$)|$)/gi, (m, v) => setAmt(v));
  rm(/\s(?:for\s|of\s)?(\d+(?:\.\d{1,2})?)\s?(?:dollars|bucks|cad)\b/gi, (m, v) => setAmt(v));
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
  if (o.repeat && !o.due) { if (o.repeat.unit === 'weekday') { let n = 0; while ([0, 6].includes(plus(n).getDay())) n++; setDate(plus(n)); } else setDate(T); }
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
  o.cat = c.key; o.catLabel = c.label; o.money = !!c.money; o.obj = X; o.sub = sub;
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
  else if (c.steps) st = c.steps(X, task.sub, String(task.title || '').toLowerCase(), task);
  else st = (+task.est || 30) <= 10 ? [['Get what you need for it', 1], [`Do it: ${task.title}`, Math.max(2, (+task.est || 5) - 2)], ['Tick it off', 1]] : genericSteps(+task.est || 30, task.title);
  if (task.repeat) st = st.filter(s => !/next (one|bill|time it|month)|reminder for next|next one is due|next bill is due/i.test(s[0]));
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
  if (p.repeat) bits.push(repeatLabel(p.repeat));
  if (p.link) { try { bits.push('\u{1F517} ' + new URL(p.link).hostname.replace(/^www\./, '')); } catch { bits.push('\u{1F517} link'); } }
  if (p.amount) bits.push('$' + p.amount.toFixed(2));
  if (p.catLabel) bits.push(p.catLabel);
  if (p.project) bits.push('#' + p.project);
  if (p.imp === 3) bits.push('important');
  return bits;
}
function repeatLabel(r) {
  if (!r) return '';
  const n = +r.n || 1;
  if (r.unit === 'weekday') return 'Every weekday';
  if (r.unit === 'days') { const d = [...(r.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)); if (d.join() === '1,2,3,4,5') return 'Every weekday'; if (d.join() === '6,0') return 'Every weekend'; if (d.length === 7) return 'Every day'; return 'Every ' + d.map(i => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]).join(', '); }
  if (n === 1) return { day: 'Every day', week: 'Every week', month: 'Every month', year: 'Every year' }[r.unit] || '';
  return `Every ${n} ${r.unit}s`;
}
// The next date a repeating task is due, after the one just finished (never in the past).
function nextDue(due, r, todayStr) {
  const pd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
  const T = todayStr ? pd(todayStr) : new Date(new Date().setHours(0, 0, 0, 0));
  let d = due ? pd(due) : new Date(T); const n = Math.max(1, +r.n || 1), day0 = d.getDate();
  const step = () => {
    if (r.unit === 'day') d.setDate(d.getDate() + n);
    else if (r.unit === 'weekday') { do d.setDate(d.getDate() + 1); while ([0, 6].includes(d.getDay())); }
    else if (r.unit === 'days') { const ds = (r.days && r.days.length) ? r.days : [d.getDay()]; do d.setDate(d.getDate() + 1); while (!ds.includes(d.getDay())); }
    else if (r.unit === 'week') d.setDate(d.getDate() + 7 * n);
    else if (r.unit === 'month') { const m = d.getMonth() + n, y = d.getFullYear(); const last = new Date(y, m + 1, 0).getDate(); d = new Date(y, m, Math.min(day0, last)); }
    else if (r.unit === 'year') d = new Date(d.getFullYear() + n, d.getMonth(), Math.min(day0, new Date(d.getFullYear() + n, d.getMonth() + 1, 0).getDate()));
    else d.setDate(d.getDate() + 1);
  };
  step(); let guard = 0; while (d <= T && guard++ < 1000) step();
  return ymd(d);
}
// First date on or after "from" that falls on one of the given weekdays (0 = Sunday).
function firstOn(days, from) { const d = new Date(from); d.setHours(0, 0, 0, 0); for (let i = 0; i < 7; i++) { if (days.includes(d.getDay())) return d; d.setDate(d.getDate() + 1); } return d; }
const CAT_LIST = ['Job Application', 'Work', 'Bills', 'Paperwork', 'House Work', 'Errands', 'Emails & Messages', 'Calls', 'Appointments', 'School & Learning', 'Self-care', 'Plans & Events', 'Habits', 'Research', 'Other'];
const CAT_COLOR = { 'Job Application': '#7b4fd0', 'Work': '#2f6fdf', 'Bills': '#d23b4e', 'Paperwork': '#b7791f', 'House Work': '#2b9a6a', 'Errands': '#e0702b', 'Emails & Messages': '#0b8ea3', 'Calls': '#0b8ea3', 'Appointments': '#c2417a', 'School & Learning': '#5c6bc0', 'Self-care': '#3aa17e', 'Plans & Events': '#d14b8f', 'Habits': '#e0702b', 'Research': '#6b7280', 'Other': '#8a8a8a' };
const Brain = { firstOn: (days, from) => ymd(firstOn(days, from ? new Date(from + 'T00:00:00') : new Date())), repeatLabel, nextDue, cats: CAT_LIST, catColor: l => CAT_COLOR[l] || '#8a8a8a', parse, steps, toTemplate, describe, categorize: t => categorize(t).key, formatTitle, labelFor: k => ((CATS.find(c => c.key === k) || GENERIC).label) };
if (typeof module !== 'undefined' && module.exports) module.exports = Brain; else root.Brain = Brain;
})(typeof window !== 'undefined' ? window : globalThis);
