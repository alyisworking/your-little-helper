// Your Little Helper — app logic. Saves to Supabase when config.js is filled in and the person is signed in,
// otherwise to this device (localStorage).
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pYmd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = pYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const dd = (a, b) => Math.round((pYmd(a) - pYmd(b)) / 864e5);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clampI = (v, a, b, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtTime = hm => { if (!hm) return ''; const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`; };
const fmtDate = s => { const d = pYmd(s); return `${WD[d.getDay()]}, ${MO[d.getMonth()].slice(0, 3)} ${d.getDate()}`; };
const LS = {
  get(k, d) { try { const v = localStorage.getItem('ls.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ls.' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('ls.' + k); } catch {} }
};

const CFG = window.LITTLE_STEPS_CONFIG || {};
const sb = CFG.url && CFG.key && window.supabase ? window.supabase.createClient(CFG.url, CFG.key) : null;

const DEF = { titleCase: 'title', templates: {}, skin: 'scrapbook', todayN: 3, sprint: 10, remind: 15, autoBreak: true, useAI: true, breakAfter: true, nudges: true, morning: '09:00', evening: '20:30', energy: '', energyDate: '', avail: 0, availDate: '' };
const S = { money: {}, tasks: {}, set: { ...DEF }, mode: 'boot', user: null, view: 'today', cal: '', calSel: today(), jDate: today(), j: null, jOk: false, stuck: false, stuckWhy: '', openId: null, focusId: null, q: '', pf: '', showDone: false, tmode: 'steps', busy: {}, game: null, gameStop: null };
const B = { now: { l: 'Do now', d: 'due soon or matters most', c: 'var(--acc)' }, next: { l: 'Up next', d: 'the next day or two', c: 'var(--acc2)' }, week: { l: 'Soon', d: 'this week-ish', c: 'var(--c3)' }, later: { l: 'Whenever', d: 'no rush, good-day tasks', c: 'var(--mute)' } };
const SKINS = [['notebook', 'Notebook', '#f6f3ea', '#fffefb', '#d2443c'], ['collage', 'Scrapbook collage', '#cfa877', '#fffdf8', '#e0465a'], ['scrapbook', 'Scrapbook', '#f9d3e1', '#fffbf8', '#d4243d'], ['bloom', 'Cherry bloom', '#fde8ef', '#fffcfd', '#c03a72'], ['peach', 'Peach sorbet', '#ffe2d2', '#fffaf6', '#d9553a'], ['lemon', 'Lemon gingham', '#fff4c2', '#fffdf3', '#2c5fc4'], ['matcha', 'Matcha', '#e4eddb', '#fbfdf7', '#4a7d2b'], ['ocean', 'Ocean', '#d9ecf4', '#fbfeff', '#0a7ca3'], ['pastel', 'Pastel grid', '#f1edfb', '#ffffff', '#7253d3'], ['kraft', 'Kraft & gold', '#ece2cf', '#fcf9f2', '#a8741f'], ['minimal', 'Clean & simple', '#f3f3f1', '#ffffff', '#161616'], ['night', 'Night desk', '#14131d', '#1f1d2c', '#ff8fb3'], ['forest', 'Forest night', '#111d17', '#1a2a22', '#7ccf8c'], ['cocoa', 'Cocoa', '#1d1511', '#2a201a', '#eaa27c']];
const STUCK = [
  ['overwhelmed', 'I feel overwhelmed', 'Shrink it. Forget the whole task. Only the next tiny step is on screen now. Do just that one.'],
  ['start', 'I don’t know where to start', 'Let’s break it into tiny steps so the first one takes under five minutes.'],
  ['perfect', 'I’m afraid it won’t be perfect', 'Aim for a messy first draft. Set a ten-minute sprint and make it bad on purpose. You can fix it later.'],
  ['motivation', 'I’m not motivated', 'Pick a small reward for after, then commit to only five minutes. Stopping after five is allowed.'],
  ['distracted', 'I’m distracted', 'Close other tabs, put your phone face down, and start a sprint. Reminders stay quiet until it ends.']
];

// ---------------- storage ----------------
const cloud = () => S.mode === 'cloud';
const Q = {};
let pending = 0;
function write(key, fn) { const q = Q[key] || (Q[key] = { busy: false, next: null }); q.next = fn; if (!q.busy) pump(q); }
async function pump(q) {
  q.busy = true; pending++;
  while (q.next) { const fn = q.next; q.next = null; try { const r = await fn(); if (r && r.error) throw r.error; } catch (e) { console.warn(e); toast('Couldn’t save that. Check your connection.'); } }
  q.busy = false; pending--;
}
const clean = o => JSON.parse(JSON.stringify(o));
const stamp = () => new Date().toISOString();
function saveTask(t, quiet) {
  t.remindAt = t.due && t.remind != null && +t.remind >= 0 ? dueStamp(t) - (+t.remind) * 60000 : null;
  S.tasks[t.id] = t;
  if (cloud()) { const row = { user_id: S.user.id, id: t.id, data: clean(t), updated_at: stamp() }; write('t' + t.id, () => sb.from('tasks').upsert(row, { onConflict: 'user_id,id' })); }
  else LS.set('tasks', S.tasks);
  if (!quiet) renderAll();
}
function delTask(id) {
  delete S.tasks[id];
  if (cloud()) write('t' + id, () => sb.from('tasks').delete().eq('id', id));
  else LS.set('tasks', S.tasks);
  renderAll();
}
function saveSet() {
  LS.set('skin', S.set.skin);
  if (cloud()) { const row = { user_id: S.user.id, data: clean(S.set), updated_at: stamp() }; write('set', () => sb.from('settings').upsert(row, { onConflict: 'user_id' })); }
  else LS.set('settings', S.set);
}
let jTimer = null;
function saveJ() {
  if (!S.j) return; const d = S.jDate, j = clean(S.j);
  const lab = $('#jSaved'); if (lab) lab.textContent = 'Saving…';
  clearTimeout(jTimer);
  jTimer = setTimeout(() => {
    const done = () => { const e = $('#jSaved'); if (e && S.jDate === d) e.textContent = 'Saved'; };
    if (cloud()) {
      if (!S.jOk) { toast('This page didn’t load, so it isn’t saving. Reopen it to try again.'); return; }
      write('j' + d, async () => { const r = await sb.from('journal').upsert({ user_id: S.user.id, day: d, data: j, updated_at: stamp() }, { onConflict: 'user_id,day' }); if (!r.error) done(); return r; });
    } else { LS.set('j.' + d, j); done(); }
  }, 700);
}
async function getJ(d) {
  if (cloud()) { const r = await sb.from('journal').select('data').eq('day', d).maybeSingle(); if (r.error) throw r.error; return r.data ? r.data.data : {}; }
  return LS.get('j.' + d, {});
}

const money$ = n => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(+n || 0);
function saveMoney(e) {
  S.money[e.id] = e; if (S.view === 'money') setTimeout(renderMoneyView, 0);
  if (cloud()) write('m' + e.id, () => sb.from('money').upsert({ user_id: S.user.id, id: e.id, day: e.day, data: clean(e), updated_at: stamp() }, { onConflict: 'user_id,id' }));
  else LS.set('money', S.money);
}
function delMoney(id) {
  if (!S.money[id]) return; delete S.money[id];
  if (cloud()) write('m' + id, () => sb.from('money').delete().eq('id', id));
  else LS.set('money', S.money);
}

// ---------------- boot & auth ----------------
async function boot() {
  applySkin(LS.get('skin', 'scrapbook'));
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!sb) { startLocal(); return; }
  sb.auth.onAuthStateChange((ev, ses) => {
    setTimeout(() => {
      if (ev === 'PASSWORD_RECOVERY') { showAuth('reset'); return; }
      if (ev === 'SIGNED_OUT') { if (S.mode === 'cloud') { S.user = null; S.tasks = {}; S.mode = 'boot'; showAuth('in'); } return; }
      if ((ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') && ses && ses.user && (!S.user || S.user.id !== ses.user.id) && authMode !== 'reset') startCloud(ses.user);
    }, 0);
  });
  const { data } = await sb.auth.getSession();
  if (data && data.session) { if (!S.user) startCloud(data.session.user); }
  else if (LS.get('localMode', false) && !CFG.inviteOnly) startLocal();
  else showAuth('in');
}
let authMode = 'in';
function showAuth(mode) {
  authMode = mode;
  $('#boot').hidden = true; $('#shell').hidden = true; $('#auth').hidden = false;
  const c = $('#authCard');
  const titles = { in: ['Welcome back', 'Sign in to your journal.'], up: ['Make your journal', CFG.inviteOnly ? 'You\u2019ll need the invite code you were sent.' : 'Free, private to you, and works on every device.'], forgot: ['Reset your password', 'We’ll email you a link.'], reset: ['Choose a new password', 'Then you’re straight back in.'] };
  const [h, p] = titles[mode];
  c.innerHTML = `<h2>${h}</h2><p class="mute" style="margin:0">${p}</p>
  <form id="authForm" novalidate>
    ${mode === 'up' && CFG.inviteOnly ? '<label class="fl">Invite code<input name="code" autocomplete="off" autocapitalize="off" spellcheck="false" required maxlength="80" placeholder="From the person who invited you"></label>' : ''}
    ${mode === 'up' ? '<label class="fl">Your first name<input name="name" autocomplete="given-name" required maxlength="40"></label>' : ''}
    ${mode !== 'reset' ? '<label class="fl">Email<input name="email" type="email" autocomplete="email" required></label>' : ''}
    ${mode !== 'forgot' ? `<label class="fl">${mode === 'reset' ? 'New password' : 'Password'}<input name="pw" type="password" minlength="${mode === 'in' ? 6 : 8}" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required></label>` : ''}
    <p class="err" id="authErr" role="alert"></p>
    <button class="btn pri" type="submit" style="min-height:50px">${{ in: 'Sign in', up: 'Create my journal', forgot: 'Send reset link', reset: 'Save password' }[mode]}</button>
  </form>
  <div class="alt">${mode === 'in' ? '<button class="linkbtn" data-a="auth" data-v="up">New here? Create an account</button><button class="linkbtn" data-a="auth" data-v="forgot">Forgot password?</button>' : mode === 'reset' ? '' : '<button class="linkbtn" data-a="auth" data-v="in">I already have an account</button>'}</div>
  ${(mode === 'in' || mode === 'up') && !CFG.inviteOnly ? '<p class="small mute" style="margin:16px 0 0">Just looking? <button class="linkbtn" data-a="localmode">Try it without an account</button> (saves on this device only).</p>' : ''}
  ${(mode === 'in' || mode === 'up') && CFG.inviteOnly ? '<p class="small mute" style="margin:16px 0 0">Invite only. Ask the person who shared this with you for the code.</p>' : ''}`;
  const first = c.querySelector('input'); if (first && matchMedia('(min-width:900px)').matches) first.focus();
}
async function authSubmit(f) {
  const err = $('#authErr'), btn = f.querySelector('button[type=submit]'); err.textContent = '';
  const email = f.email ? f.email.value.trim() : '', pw = f.pw ? f.pw.value : '';
  if (f.email && !/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'That email doesn’t look right.'; return; }
  if (f.pw && pw.length < (authMode === 'in' ? 6 : 8)) { err.textContent = 'Use at least 8 characters for the password.'; return; }
  btn.disabled = true;
  try {
    const site = location.origin + location.pathname;
    if (authMode === 'in') { const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; }
    else if (authMode === 'up') {
      if (CFG.inviteOnly && !f.code.value.trim()) { err.textContent = 'You need an invite code to join.'; btn.disabled = false; return; }
      const meta = { name: f.name.value.trim().slice(0, 40) }; if (CFG.inviteOnly) meta.invite_code = f.code.value.trim();
      const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: meta, emailRedirectTo: site } });
      if (error) throw error;
      if (!data.session) { err.style.color = 'var(--acc2)'; err.textContent = 'Check your email for a link to confirm your account, then sign in.'; }
    } else if (authMode === 'forgot') {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: site }); if (error) throw error;
      err.style.color = 'var(--acc2)'; err.textContent = 'If that email has an account, a reset link is on its way.';
    } else if (authMode === 'reset') {
      const { data, error } = await sb.auth.updateUser({ password: pw }); if (error) throw error;
      authMode = 'in'; toast('Password saved.'); startCloud(data.user);
    }
  } catch (e) {
    const m = String(e && e.message || e);
    err.style.color = '';
    err.textContent = /INVITE_CODE|database error saving new user/i.test(m) ? 'That invite code doesn’t match. Check it with the person who invited you.' : /invalid login/i.test(m) ? 'Email or password doesn’t match.' : /registered/i.test(m) ? 'That email already has an account. Try signing in.' : /rate|limit/i.test(m) ? 'Too many tries. Wait a minute and try again.' : m;
  } finally { btn.disabled = false; }
}
async function startCloud(user) {
  S.mode = 'cloud'; S.user = user; LS.set('localMode', false);
  $('#boot').hidden = false; $('#auth').hidden = true;
  const [t, s, mo, ad] = await Promise.all([sb.from('tasks').select('data'), sb.from('settings').select('data').maybeSingle(), sb.from('money').select('data'), CFG.inviteOnly ? sb.rpc('is_admin') : Promise.resolve({ data: true })]);
  S.admin = !!(ad && ad.data);
  S.money = {}; if (!mo.error) for (const r of (mo.data || [])) if (r.data && r.data.id) S.money[r.data.id] = r.data;
  if (t.error || s.error) { $('#boot').hidden = true; toast('Couldn’t load your journal. Check your connection and refresh.'); }
  S.tasks = {}; for (const r of (t.data || [])) if (r.data && r.data.id) S.tasks[r.data.id] = r.data;
  S.set = { ...DEF, ...(s.data ? s.data.data : {}) };
  applySkin(S.set.skin); LS.set('skin', S.set.skin);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz && S.set.tz !== tz && !s.error) { S.set.tz = tz; S.setOk = true; saveSet(); }
  showShell();
  const local = LS.get('tasks', {}); const n = Object.keys(local).length;
  if (n && !Object.keys(S.tasks).length) toast(`You have ${n} task${n > 1 ? 's' : ''} saved on this device.`, { label: 'Move them in', fn: () => { for (const x of Object.values(local)) saveTask(x, true); LS.del('tasks'); renderAll(); toast('Moved into your account.'); } }, 15000);
}
function startLocal() {
  S.mode = 'local'; S.user = null; S.admin = !CFG.inviteOnly;
  S.set = { ...DEF, ...LS.get('settings', {}) }; S.tasks = LS.get('tasks', {}); S.money = LS.get('money', {});
  applySkin(S.set.skin); showShell();
}
function showShell() {
  $('#boot').hidden = true; $('#auth').hidden = true; $('#shell').hidden = false;
  $$('.nv[data-a="share"]').forEach(b => { b.hidden = !!CFG.inviteOnly && !S.admin; if (CFG.inviteOnly) b.lastChild.textContent = 'Invite people'; });
  const name = S.user && S.user.user_metadata && S.user.user_metadata.name;
  $('#who').textContent = cloud() ? (name ? name + ' · ' : '') + (S.user.email || '') : 'Saved on this device';
  route(); loadJ(S.jDate); setTimeout(remTick, 3000);
}
async function refresh() {
  if (!cloud() || pending) return;
  const t = await sb.from('tasks').select('data'); if (t.error || pending) return;
  const m = {}; for (const r of t.data) if (r.data && r.data.id) m[r.data.id] = r.data;
  S.tasks = m; renderAll();
}

// ---------------- scoring ----------------
const openTasks = () => Object.values(S.tasks).filter(t => !t.done);
const leftMin = t => { const st = t.steps || []; return st.length ? st.filter(s => !s.done).reduce((a, s) => a + (+s.m || 0), 0) : (+t.est || 30); };
const nextStep = t => (t.steps || []).find(s => !s.done);
const enToday = () => S.set.energyDate === today() ? S.set.energy : '';
const avToday = () => S.set.availDate === today() ? +S.set.avail : 0;
// What the steps say about a task: how much is left, how big the pieces are, whether it's started.
function insight(t) {
  const st = t.steps || [], left = st.filter(x => !x.done), mins = leftMin(t);
  const big = left.filter(x => +x.m >= 20).length;
  const level = mins <= 15 && left.length <= 3 ? 'quick' : (mins >= 90 || left.length >= 7 || big >= 2) ? 'big' : 'medium';
  return { left: left.length, done: st.length - left.length, total: st.length, mins, big, level, started: st.length - left.length > 0 && left.length > 0, next: left[0] };
}
function score(t) {
  const T = today(); let s = 0; const why = []; const k = insight(t);
  let d = null;
  if (t.due) {
    d = dd(t.due, T);
    if (d < 0) { s += 95 + Math.min(-d * 3, 20); why.push('carried over, still doable'); }
    else if (d === 0) { s += 80; why.push(t.time ? `due today at ${fmtTime(t.time)}` : 'due today'); }
    else if (d === 1) { s += 60; why.push('due tomorrow'); }
    else if (d <= 3) { s += 45; why.push(`due in ${d} days`); }
    else if (d <= 7) { s += 30; why.push('due this week'); }
    else s += Math.max(8, 20 - (d - 7));
  } else s += 10;
  const imp = t.imp || 2; s += (imp - 1) * 12; if (imp === 3) why.push('matters a lot');
  // how much work is left vs. how much time is left
  if (d != null && d >= 0) {
    if (k.mins >= 60 && d <= 1) { s += 12; why.push(`about ${Math.round(k.mins / 15) * 15} min of work left, start now`); }
    else if (k.mins >= 90 && d <= 5) { s += 9; why.push('big job, give it a head start'); }
    else if (k.mins >= 45 && d <= 3) { s += 5; }
  }
  if (k.started) { s += 8; why.push(`${k.done} of ${k.total} steps done, keep the momentum`); }
  if (k.level === 'quick') { s += 10; why.push('quick win'); }
  if (k.next && +k.next.m <= 5) s += 3;
  const age = t.created ? dd(T, ymd(new Date(t.created))) : 0;
  if (age > 7 && !t.due) { s += Math.min(age - 7, 12); why.push('been waiting a while'); }
  if (!k.total && (+t.est || 0) >= 60) { s += 6; why.push('big, needs breaking down'); }
  // energy: match the size of the job to how you feel today
  const e = enToday(), te = t.energy || 'med';
  if (e === 'low') { if (te === 'high' || k.level === 'big') s -= 12; else if (te === 'low' || k.level === 'quick') { s += 8; why.push('fits low energy'); } }
  else if (e === 'high' && (te === 'high' || k.level === 'big')) { s += 8; why.push('good day for a big one'); }
  const av = avToday(); if (av && k.mins <= av) s += 4;
  if (t.ai && typeof t.ai.boost === 'number') s += t.ai.boost;
  return { s: Math.round(s), why, k };
}
const bucket = s => s >= 85 ? 'now' : s >= 55 ? 'next' : s >= 32 ? 'week' : 'later';
const ranked = () => openTasks().map(t => ({ t, ...score(t) })).sort((a, b) => b.s - a.s);
function pickOne() {
  const now = Date.now(), r = ranked().filter(x => !(x.t.snooze > now));
  if (S.focusId) { const f = r.find(x => x.t.id === S.focusId); if (f) return f; }
  const av = avToday(); if (av && r.length) { const fit = r.find(x => leftMin(x.t) <= av); if (fit && fit.s >= r[0].s - 25) return fit; }
  return r[0] || null;
}
function fmtDue(t) {
  if (!t.due) return { txt: '', cls: '' };
  const d = dd(t.due, today());
  let x = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : (d > 1 && d < 7) ? WD[pYmd(t.due).getDay()] : fmtDate(t.due).slice(5);
  if (t.time) x += ' ' + fmtTime(t.time);
  return { txt: x, cls: d < 0 ? 'late' : d === 0 ? 'tod' : '' };
}

// ---------------- quick-add parsing (parse.js, no AI) ----------------
const parseQuick = raw => window.Brain.parse(raw, { titleCase: S.set.titleCase || 'title' });
const localSteps = t => window.Brain.steps(t, S.set.templates || {}).map(x => ({ id: newId(), t: x.t, m: x.m, done: false }));
let qaDays = [];
const isPhone = () => matchMedia('(max-width:600px)').matches;
function applyDetails(o) {
  const v = id => $(id).value;
  if (v('#qaDue')) o.due = v('#qaDue'); if (v('#qaTime')) o.time = v('#qaTime');
  if (v('#qaEst')) { o.est = +v('#qaEst'); o.estSet = true; } if (v('#qaImp')) { o.imp = +v('#qaImp'); o.impSet = true; } if (v('#qaEn')) { o.energy = v('#qaEn'); o.enSet = true; }
  if (v('#qaProj')) o.project = v('#qaProj');
  if (v('#qaCat')) { o.catName = v('#qaCat'); o.catLabel = v('#qaCat'); }
  if (+v('#qaAmt') > 0) o.amount = Math.round(+v('#qaAmt') * 100) / 100;
  if (v('#qaLink').trim()) { let l = v('#qaLink').trim(); if (!/^https?:\/\//i.test(l)) l = 'https://' + l; o.link = l; }
  if (v('#qaRep')) { const [n, u] = v('#qaRep').split(':'); o.repeat = { n: +n, unit: u }; if (u === 'days') { o.repeat.days = qaDays.length ? [...qaDays].sort((a, b) => a - b) : [pYmd(o.due || today()).getDay()]; if (!o.due || !o.repeat.days.includes(pYmd(o.due).getDay())) o.due = window.Brain.firstOn(o.repeat.days, o.due && o.due > today() ? o.due : today()); } if (!o.due) o.due = today(); }
  return o;
}
function resetDetails() {
  ['#qaDue', '#qaTime', '#qaEst', '#qaImp', '#qaEn', '#qaProj', '#qaCat', '#qaAmt', '#qaLink', '#qaRep'].forEach(id => $(id).value = '');
  qaDays = []; $('#qaDaysW').hidden = true; syncChips();
}
function drawQaDays() { $('#qaDays').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => `<button type="button" data-a="qday" data-v="${i}" aria-pressed="${qaDays.includes(i)}">${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][i]}</button>`).join(''); }
function chipDate(k) { const T = today(), d = pYmd(T).getDay(); return { today: T, tomorrow: addDays(T, 1), weekend: addDays(T, d === 6 || d === 0 ? 0 : 6 - d), nextweek: addDays(T, ((8 - d) % 7) || 7) }[k]; }
function syncChips() {
  const has = !!$('#qaIn').value.trim(), focus = document.activeElement === $('#qaIn');
  $('#qaChips').hidden = !(has || focus);
  const due = $('#qaDue').value;
  const hit = due ? ['today', 'tomorrow', 'weekend', 'nextweek'].find(k => chipDate(k) === due) : null;
  $$('#qaChips [data-a=qchip]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === 'imp' ? String($('#qaImp').value === '3') : String(b.dataset.v === hit)));
}
function openMore() {
  const m = $('#more');
  if (isPhone()) { document.body.appendChild(m); m.classList.add('sheet'); m.hidden = false; $('#scrim').hidden = false; $('#qaIn').blur(); preview(); }
  else { m.hidden = !m.hidden; $('#moreBtn').setAttribute('aria-expanded', !m.hidden); }
}
function closeMore() {
  const m = $('#more'); if (!m.classList.contains('sheet')) return;
  m.classList.remove('sheet'); m.hidden = true; $('#qaPrev').after(m);
  if ($('#drawer').hidden && $('#modal').hidden && $('#ask').hidden) $('#scrim').hidden = true;
}
function preview() {
  const box = $('#qaPrev'), raw = $('#qaIn').value.trim(); syncChips();
  if (!raw) { box.hidden = true; $('#qaPrev2').innerHTML = '<span class="mute">Type your task in the box first, then add details here.</span>'; return; }
  const p = applyDetails(parseQuick(raw));
  box.hidden = false;
  box.innerHTML = $('#qaPrev2').innerHTML = `<span class="mute">Will add</span> <b>${esc(p.title)}</b>${window.Brain.describe(p, fmtDate, fmtTime).map(x => `<span class="pc">${esc(x)}</span>`).join('')}${p.money && !p.amount ? '<span class="pn tipn">Tip: add the amount, like $85, and it goes in your money tracker.</span>' : ''}${p.notes.length ? `<span class="pn">${esc(p.notes.join(' '))}</span>` : ''}`;
}

// ---------------- Claude (optional, through the Supabase edge function) ----------------
const aiOn = () => cloud() && !!CFG.ai && S.set.useAI !== false;
async function callAI(body) {
  const { data, error } = await sb.functions.invoke('little-steps-ai', { body });
  if (error) throw error;
  if (!data || data.error) throw new Error((data && data.error) || 'empty');
  return data;
}
async function breakdown(id, silent) {
  const t = S.tasks[id]; if (!t || S.busy[id]) return;
  if (!aiOn()) { t.steps = [...(t.steps || []).filter(s => s.done), ...localSteps(t)]; saveTask(t); if (!silent) toast('Added starter steps. Edit them to fit.'); return; }
  S.busy[id] = true; renderAll();
  try {
    const r = await callAI({ mode: 'breakdown', today: fmtDate(today()), task: { title: t.title, notes: (t.notes || '').slice(0, 400), due: t.due ? fmtDate(t.due) + (t.time ? ' at ' + fmtTime(t.time) : '') : '' } });
    const steps = (Array.isArray(r.steps) ? r.steps : []).filter(x => x && x.t).slice(0, 10).map(x => ({ id: newId(), t: String(x.t).slice(0, 140), m: clampI(x.m, 1, 30, 10), done: false }));
    if (!steps.length) throw new Error('no steps');
    const t2 = S.tasks[id]; if (!t2) return;
    t2.steps = [...(t2.steps || []).filter(s => s.done), ...steps];
    if (!t2.estSet && r.est) t2.est = clampI(r.est, 5, 600, 30);
    if (!t2.impSet && [1, 2, 3].includes(+r.imp)) t2.imp = +r.imp;
    if (!t2.enSet && ['low', 'med', 'high'].includes(r.energy)) t2.energy = r.energy;
    if (r.why) t2.ai = { ...(t2.ai || {}), why: String(r.why).slice(0, 180) };
    saveTask(t2, true);
  } catch (e) {
    console.warn(e);
    const t2 = S.tasks[id];
    if (t2 && !(t2.steps || []).some(s => !s.done)) { t2.steps = [...(t2.steps || []), ...localSteps(t2)]; saveTask(t2, true); }
    if (!silent) toast('Claude couldn’t be reached, so you got starter steps. Edit them to fit.');
  } finally { delete S.busy[id]; renderAll(); if (S.openId === id) renderDrawer(); }
}
// ---------------- add / complete ----------------
function addTask(o) {
  const ex = o.explicit || {};
  const t = { id: newId(), title: String(o.title || 'New task').slice(0, 200), raw: (o.raw || '').slice(0, 300), notes: '', due: o.due || '', time: o.time || '', est: o.est || 30, imp: o.imp || 2, energy: o.energy || 'med',
    project: o.project || '', catName: o.catName || '', amount: o.amount || 0, repeat: o.repeat || null, link: o.link || '', cat: o.cat || 'other', obj: o.obj || '', sub: o.sub || '',
    steps: [], done: false, doneAt: 0, created: Date.now(), remind: o.remind ?? (+S.set.remind), notified: false, estSet: !!(ex.est || o.estSet), impSet: !!(ex.imp || o.impSet), enSet: !!o.enSet };
  saveTask(t);
  if (S.set.autoBreak) breakdown(t.id, true);
  if (o.money && !t.amount) setTimeout(() => askAmount(t), 350);
  return t;
}
const doneToday = () => Object.values(S.tasks).filter(t => t.done && t.doneAt && ymd(new Date(t.doneAt)) === today());
function complete(t, el) {
  t.done = !t.done; t.doneAt = t.done ? Date.now() : 0;
  if (t.repeat && t.done) {
    const nt = { ...clean(t), id: newId(), due: window.Brain.nextDue(t.due, t.repeat, today()), done: false, doneAt: 0, notified: false, snooze: 0, created: Date.now(), spawned: null, steps: (t.steps || []).map(x => ({ ...x, id: newId(), done: false })) };
    t.spawned = nt.id; saveTask(nt, true);
    setTimeout(() => toast(`${window.Brain.repeatLabel(t.repeat)}: the next one is set for ${fmtDate(nt.due)}.`), 600);
  } else if (t.repeat && !t.done && t.spawned && S.tasks[t.spawned] && !(S.tasks[t.spawned].steps || []).some(x => x.done)) { delTask(t.spawned); t.spawned = null; }
  if (catOf(t) === 'Bills') { if (t.done && +t.amount > 0) saveMoney({ id: 'b' + t.id, day: today(), amount: +t.amount, label: t.title, cat: 'Bills', kind: 'bill', taskId: t.id }); else if (!t.done) delMoney('b' + t.id); }
  if (t.done) { if (S.focusId === t.id) S.focusId = null; S.stuck = false; burst(el); const n = doneToday().length; toast(n === 1 ? 'First win of the day. Nice.' : n < 4 ? `That’s ${n} today. Keep it rolling.` : `${n} wins today. You’re on fire.`); }
  saveTask(t);
}
function stepDone(t, el) {
  const s = nextStep(t); if (!s) { complete(t, el); return; }
  s.done = true; burst(el);
  if (catOf(t) === 'Bills' && !(+t.amount > 0) && /amount|balance/i.test(s.t)) setTimeout(() => askAmount(t), 300);
  if (!nextStep(t)) { complete(t, el); return; }
  toast('Step done. On to the next tiny one.'); saveTask(t);
}

// ---------------- categories & the tiny-step queue ----------------
const catOf = t => t.catName || window.Brain.labelFor(t.cat || 'other') || 'Other';
const catChip = (t, cls = 'cat') => { const l = catOf(t); return `<span class="${cls}" style="--cc:${window.Brain.catColor(l)}">${esc(l)}</span>`; };
// Every unfinished tiny step from every task, in the order to do them.
// A task's steps stay in their own order; across tasks, the most urgent step goes first.
function stepQueue(filter) {
  const now = Date.now();
  const heads = ranked().filter(x => !(x.t.snooze > now) && (!filter || filter(x.t))).map(x => {
    const all = x.t.steps || [], q = all.filter(st => !st.done);
    return { x, all, q: q.length ? q : [{ id: '', t: S.busy[x.t.id] ? 'Breaking it into tiny steps…' : 'Break it into tiny steps', m: 5, pseudo: true }], i: 0 };
  });
  const sc = h => { const st = h.q[h.i]; return h.x.s - 9 * h.i + (+st.m <= 5 ? 4 : 0) - (+st.m >= 20 ? 4 : 0); };
  const out = [];
  for (;;) {
    let best = null, bs = -Infinity;
    for (const h of heads) if (h.i < h.q.length) { const v = sc(h); if (v > bs) { bs = v; best = h; } }
    if (!best) break;
    const st = best.q[best.i];
    out.push({ t: best.x.t, st, s: Math.round(bs), first: best.i === 0, pos: st.pseudo ? 0 : best.all.indexOf(st) + 1, total: best.all.length, why: best.x.why });
    best.i++;
  }
  return out;
}
function stepRow(it, n) {
  const t = it.t, st = it.st, f = fmtDue(t);
  const meta = [esc(t.title), st.pseudo ? '' : `step ${it.pos} of ${it.total}`, `${+st.m || 5} min`, f.txt ? `<span class="${f.cls}">${esc(f.txt)}</span>` : '', t.repeat ? '\u21BB ' + esc(window.Brain.repeatLabel(t.repeat).replace('Every ', '').replace(/^day$/, 'daily')) : '', t.link && /link/i.test(st.t) ? `<a href="${esc(t.link)}" target="_blank" rel="noopener">open link \u2197</a>` : ''].filter(Boolean).join(' · ');
  return `<div class="srow${it.first ? '' : ' later'}" data-id="${t.id}">
    ${st.pseudo ? '<span class="chk ghostchk"></span>' : `<button class="chk" data-a="lstep" data-sid="${st.id}" aria-pressed="false" aria-label="Mark step done"></button>`}
    <div class="sb" data-a="open"><b>${esc(st.t)}</b><small>${meta}</small></div>
    ${catChip(t)}
    ${st.pseudo ? `<button class="btn sm" data-a="break"${S.busy[t.id] ? ' disabled' : ''}>Break down</button>` : n === 0 ? '<button class="btn sm pri" data-a="sprint">Start here</button>' : ''}
  </div>`;
}

// ---------------- money ----------------
function askAmount(t, then) {
  const d = $('#ask'); S.askId = t.id; S.askThen = then || null;
  d.innerHTML = `<h3>How much is “${esc(t.title)}”?</h3><p class="mute small" style="margin:4px 0 12px">It goes in your money tracker on the Today page when you mark it paid.</p>
  <form data-form="amount" class="amtf"><label class="cur"><span>$</span><input name="amt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${+t.amount > 0 ? t.amount : ''}" aria-label="Amount in dollars" required></label><button class="btn pri">Save</button><button type="button" class="btn ghost" data-a="askskip">Not sure yet</button></form>`;
  d.hidden = false; $('#scrim').hidden = false; setTimeout(() => d.querySelector('input').focus(), 30);
}
const SPEND = ['Groceries', 'Food & drinks', 'Transport', 'Shopping', 'Bills', 'Subscriptions', 'Home', 'Health', 'Education', 'Fun', 'Gifts', 'Other'];
function renderMoney() {
  const box = $('#money'); if (!box) return;
  const T = today(), ym = T.slice(0, 7), MON = MO[+ym.slice(5) - 1];
  const entries = Object.values(S.money).filter(e => e.day && e.day.slice(0, 7) === ym).sort((a, b) => b.day.localeCompare(a.day) || 0);
  const spent = entries.reduce((a, e) => a + (+e.amount || 0), 0);
  const bills = openTasks().filter(t => catOf(t) === 'Bills').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const dueMonth = bills.filter(t => !t.due || t.due.slice(0, 7) <= ym);
  const toPay = dueMonth.reduce((a, t) => a + (+t.amount || 0), 0), unknown = dueMonth.filter(t => !(+t.amount > 0)).length;
  const budget = +S.set.budget || 0, pct = budget ? Math.min(100, Math.round(spent / budget * 100)) : 0;
  box.innerHTML = `<div class="dh"><h3>Money in ${MON}</h3><a class="btn ghost sm" href="#money">See all →</a></div>
  <div class="mst"><div><small>Paid &amp; spent</small><b>${money$(spent)}</b></div><div><small>Bills still due</small><b>${money$(toPay)}</b>${unknown ? `<small>+ ${unknown} without an amount</small>` : ''}</div></div>
  ${budget ? `<div class="prog" style="margin:10px 0 4px"><div class="bar"><i style="width:${pct}%;${spent > budget ? 'background:var(--c3)' : ''}"></i></div>${pct}%</div><p class="small mute" style="margin:0">${money$(spent)} of your ${money$(budget)} budget${spent > budget ? '. Over budget, and that\u2019s okay. Just notice it.' : ''}</p>` : '<p class="small mute" style="margin:8px 0 0">Set a monthly budget in Themes &amp; settings if you like.</p>'}
  ${bills.length ? `<div class="mlist">${bills.slice(0, 5).map(t => { const f = fmtDue(t); return `<div class="mrow" data-id="${t.id}"><div class="mt" data-a="open"><b>${esc(t.title)}</b><small class="${f.cls}">${f.txt ? 'Due ' + esc(f.txt) : 'No due date'}</small></div>${+t.amount > 0 ? `<span class="amt">${money$(t.amount)}</span>` : '<button class="btn sm" data-a="setamt">Add amount</button>'}<button class="btn sm" data-a="billpaid">Paid</button></div>`; }).join('')}</div>` : '<p class="small mute" style="margin:10px 0 0">No bills waiting. Add one above, like “pay hydro bill dec 20 $64”.</p>'}
  <details class="spend"><summary>Log spending</summary><form data-form="spend" class="spf"><label class="cur"><span>$</span><input name="amt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" required aria-label="Amount"></label><input name="what" placeholder="What was it?" maxlength="60" aria-label="What was it"><select name="cat" aria-label="Category">${SPEND.map(c => `<option>${c}</option>`).join('')}</select><button class="btn pri">Add</button></form></details>
  ${entries.length ? `<ul class="mrec">${entries.slice(0, 5).map(e => `<li><span>${esc(e.label || e.cat)}<small>${esc(e.cat)} · ${esc(fmtDate(e.day).slice(5))}</small></span><b>${money$(e.amount)}</b><button class="btn ghost sm" data-a="delmoney" data-v="${esc(e.id)}" aria-label="Remove">✕</button></li>`).join('')}</ul>` : ''}`;
}
// One quote per day of the year (quotes.js). The same date always shows the same quote; Jan 1 starts the list again.
function quoteOfDay() {
  const Q = window.LH_QUOTES || []; if (!Q.length) return null;
  const d = new Date(), doy = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 864e5);
  const q = Q[doy % Q.length]; return { text: q[0], by: q[1] };
}


// ---------------- Money tab ----------------
const monthEq = t => { const a = +t.amount || 0, r = t.repeat; if (!r || !a) return 0; const n = +r.n || 1;
  return r.unit === 'day' ? a * 30.44 / n : r.unit === 'weekday' ? a * 21.7 : r.unit === 'days' ? a * (r.days || []).length * 4.35 : r.unit === 'week' ? a * 4.35 / n : r.unit === 'month' ? a / n : r.unit === 'year' ? a / (12 * n) : 0; };
const ymOf = d => d.slice(0, 7);
const money0 = n => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(+n || 0);
const monthName = ym => { const [y, m] = ym.split('-').map(Number); return `${MO[m - 1]} ${y}`; };
const shiftYm = (ym, k) => { const [y, m] = ym.split('-').map(Number); return ymd(new Date(y, m - 1 + k, 1)).slice(0, 7); };
const spentBetween = (a, b) => Object.values(S.money).filter(e => e.kind !== 'income' && e.day >= a && e.day <= b).reduce((x, e) => x + (+e.amount || 0), 0);
function renderMoneyView() {
  const box = $('#mview'); if (!box) return;
  S.mMonth = S.mMonth || today().slice(0, 7); S.mMode = S.mMode || 'week';
  const ym = S.mMonth, T = today(), isNow = ym === T.slice(0, 7);
  const entries = Object.values(S.money).filter(e => e.day && ymOf(e.day) === ym).sort((a, b) => b.day.localeCompare(a.day));
  const spent = entries.filter(e => e.kind !== 'income').reduce((a, e) => a + (+e.amount || 0), 0);
  const earned = entries.filter(e => e.kind === 'income').reduce((a, e) => a + (+e.amount || 0), 0);
  const budget = +S.set.budget || 0;
  const bills = openTasks().filter(t => catOf(t) === 'Bills').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const dueThis = bills.filter(t => t.due && ymOf(t.due) <= ym && (isNow || ymOf(t.due) === ym));
  const toPay = dueThis.reduce((a, t) => a + (+t.amount || 0), 0);
  const recurring = bills.filter(t => t.repeat), perMonth = recurring.reduce((a, t) => a + monthEq(t), 0);
  // chart data
  let bars = [];
  if (S.mMode === 'week') {
    const start = pYmd(T); start.setDate(start.getDate() - start.getDay() - 7 * 7);
    for (let i = 0; i < 8; i++) { const a = new Date(start); a.setDate(start.getDate() + 7 * i); const b = new Date(a); b.setDate(a.getDate() + 6); bars.push({ l: `${MO[a.getMonth()].slice(0, 3)} ${a.getDate()}`, v: spentBetween(ymd(a), ymd(b)), cur: i === 7 }); }
  } else {
    for (let i = 5; i >= 0; i--) { const m = shiftYm(ym, -i), [y, mo] = m.split('-').map(Number); bars.push({ l: MO[mo - 1].slice(0, 3), v: spentBetween(m + '-01', ymd(new Date(y, mo, 0))), cur: i === 0 }); }
  }
  const line = budget ? (S.mMode === 'week' ? budget * 12 / 52 : budget) : 0;
  const top = Math.max(1, line * 1.1, ...bars.map(b => b.v));
  // categories
  const byCat = {}; entries.filter(e => e.kind !== 'income').forEach(e => { const c = e.cat || 'Other'; byCat[c] = (byCat[c] || 0) + (+e.amount || 0); });
  const cb = S.set.catBudgets || {};
  const cats = [...new Set([...Object.keys(byCat), ...Object.keys(cb).filter(k => +cb[k] > 0)])].sort((a, b) => (byCat[b] || 0) - (byCat[a] || 0));
  const cmax = Math.max(1, ...cats.map(c => Math.max(byCat[c] || 0, +cb[c] || 0)));
  const repOpts = [['1:week', 'Every week'], ['2:week', 'Every 2 weeks'], ['1:month', 'Every month'], ['3:month', 'Every 3 months'], ['1:year', 'Every year']];
  box.innerHTML = `
  <div class="mhead"><h1>Money</h1><div class="mnav"><button class="btn sm" data-a="mprev" aria-label="Previous month">‹</button><b>${monthName(ym)}</b><button class="btn sm" data-a="mnext" aria-label="Next month"${isNow ? ' disabled' : ''}>›</button>${isNow ? '' : '<button class="btn sm" data-a="mnow">This month</button>'}</div></div>
  <div class="mtiles">
    <div class="card mt"><small>Spent${isNow ? ' this month' : ''}</small><b>${money$(spent)}</b>${earned ? `<small class="pos">+ ${money$(earned)} earned</small>` : ''}</div>
    <div class="card mt"><small>Budget left</small>${budget ? `<b class="${spent > budget ? 'neg' : ''}">${money$(budget - spent)}</b><div class="bar"><i style="width:${Math.min(100, Math.round(spent / budget * 100))}%;${spent > budget ? 'background:var(--c3)' : ''}"></i></div><small>of ${money$(budget)}</small>` : `<b>—</b><button class="linkbtn" data-a="setbudget">Set a monthly budget</button>`}</div>
    <div class="card mt"><small>Bills still due</small><b>${money$(toPay)}</b><small>${dueThis.length} bill${dueThis.length === 1 ? '' : 's'}${dueThis.some(t => !(+t.amount > 0)) ? ', some without amounts' : ''}</small></div>
    <div class="card mt"><small>Recurring per month</small><b>${money$(perMonth)}</b><small>${money$(perMonth * 12)} a year · ${recurring.length} payment${recurring.length === 1 ? '' : 's'}</small></div>
  </div>
  ${S.mBudgetEdit ? `<div class="card budf"><form data-form="budget" class="trow"><label class="fl" style="flex:1 1 200px">Monthly budget<span class="cur"><span>$</span><input name="b" type="number" inputmode="decimal" min="0" step="10" value="${budget || ''}" placeholder="e.g. 1500"></span></label><button class="btn pri">Save</button><button type="button" class="btn ghost" data-a="setbudget">Cancel</button></form></div>` : ''}
  <div class="mgrid">
    <div class="mcol">
      <div class="card"><div class="dh"><h3>Spending</h3>${seg('mmode', [['week', 'Weeks'], ['month', 'Months']], S.mMode)}</div>
        <div class="mbars">${bars.map(b => `<div class="mb${b.cur ? ' now' : ''}"><span class="v">${b.v ? money0(b.v) : ''}</span><div class="col"><i style="height:${Math.round(b.v / top * 100)}%"></i></div><span class="l">${b.l}</span></div>`).join('')}${line ? `<div class="bline" style="bottom:calc(20px + ${(line / top).toFixed(3)} * (100% - 44px))"><span>${S.mMode === 'week' ? 'weekly' : 'monthly'} budget ${money0(line)}</span></div>` : ''}</div>
        <p class="small mute" style="margin:8px 0 0">${S.mMode === 'week' ? 'The last 8 weeks, Sunday to Saturday.' : 'The 6 months up to ' + monthName(ym) + '.'} Includes paid bills and logged spending.</p></div>
      <div class="card"><div class="dh"><h3>By category</h3><button class="btn ghost sm" data-a="catbud">${S.mCatEdit ? 'Done' : 'Set category budgets'}</button></div>
        ${S.mCatEdit ? `<div class="cbe">${SPEND.map(c => `<label class="fl">${esc(c)}<span class="cur"><span>$</span><input type="number" min="0" step="10" data-cb="${esc(c)}" value="${+cb[c] > 0 ? cb[c] : ''}" placeholder="No limit"></span></label>`).join('')}</div>` : cats.length ? cats.map(c => { const v = byCat[c] || 0, lim = +cb[c] || 0, over = lim && v > lim; return `<div class="crow"><span class="cn">${esc(c)}</span><div class="cbar"><i style="width:${Math.round(v / cmax * 100)}%;${over ? 'background:var(--c3)' : ''}"></i>${lim ? `<em style="left:${Math.round(lim / cmax * 100)}%"></em>` : ''}</div><span class="cv">${money$(v)}${lim ? `<small${over ? ' class="neg"' : ''}> / ${money$(lim).replace('.00', '')}</small>` : ''}</span></div>`; }).join('') : '<p class="small mute" style="margin:0">Nothing spent yet this month.</p>'}
      </div>
    </div>
    <div class="mcol">
      <div class="card"><div class="dh"><h3>Recurring payments</h3><button class="btn ghost sm" data-a="addrec">${S.mRecAdd ? 'Cancel' : '+ Add'}</button></div>
        ${S.mRecAdd ? `<form data-form="rec" class="recf"><input name="name" placeholder="What is it? e.g. Netflix, rent, phone" required maxlength="60" aria-label="Name"><label class="cur"><span>$</span><input name="amt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" required aria-label="Amount"></label><select name="rep" aria-label="How often">${repOpts.map(([v, l]) => `<option value="${v}"${v === '1:month' ? ' selected' : ''}>${l}</option>`).join('')}</select><label class="fl">Next payment<input name="due" type="date" value="${T}"></label><button class="btn pri">Add payment</button></form>` : ''}
        ${recurring.length ? recurring.map(t => { const f = fmtDue(t); return `<div class="mrow" data-id="${t.id}"><div class="mt" data-a="open"><b>${esc(t.title)}</b><small class="${f.cls}">${esc(window.Brain.repeatLabel(t.repeat))} · next ${esc(f.txt || '—')}</small></div><span class="amt">${+t.amount > 0 ? money$(t.amount) : '<button class="btn sm" data-a="setamt">Add amount</button>'}</span><button class="btn sm" data-a="billpaid">Paid</button></div>`; }).join('') : `<p class="small mute" style="margin:6px 0 0">No recurring payments yet. Add rent, phone, subscriptions and so on, or type them above like “netflix monthly $18”.</p>`}
        ${bills.filter(t => !t.repeat).length ? `<h3 style="margin:14px 0 4px;font-size:15px">Other bills to pay</h3>${bills.filter(t => !t.repeat).map(t => { const f = fmtDue(t); return `<div class="mrow" data-id="${t.id}"><div class="mt" data-a="open"><b>${esc(t.title)}</b><small class="${f.cls}">${f.txt ? 'Due ' + esc(f.txt) : 'No due date'}</small></div><span class="amt">${+t.amount > 0 ? money$(t.amount) : '<button class="btn sm" data-a="setamt">Add amount</button>'}</span><button class="btn sm" data-a="billpaid">Paid</button></div>`; }).join('')}` : ''}
      </div>
      <div class="card"><h3>Log money</h3>
        <form data-form="spend2" class="spf2">${seg('mkind', [['spend', 'Spent'], ['income', 'Earned']], S.mKind || 'spend')}<label class="cur"><span>$</span><input name="amt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" required aria-label="Amount"></label><input name="what" placeholder="${S.mKind === 'income' ? 'Where from?' : 'What was it?'}" maxlength="60" aria-label="What"><select name="cat" aria-label="Category"${S.mKind === 'income' ? ' hidden' : ''}>${SPEND.map(c => `<option>${c}</option>`).join('')}</select><input name="day" type="date" value="${isNow ? T : ym + '-01'}" aria-label="Date"><button class="btn pri">Add</button></form>
        <h3 style="margin:16px 0 4px;font-size:15px">${monthName(ym)}</h3>
        ${entries.length ? `<ul class="mrec">${(S.mAll ? entries : entries.slice(0, 10)).map(e => `<li><span>${esc(e.label || e.cat)}<small>${esc(e.kind === 'income' ? 'Earned' : e.cat || 'Other')} · ${esc(fmtDate(e.day).slice(5))}</small></span><b class="${e.kind === 'income' ? 'pos' : ''}">${e.kind === 'income' ? '+' : ''}${money$(e.amount)}</b><button class="btn ghost sm" data-a="delmoney" data-v="${esc(e.id)}" aria-label="Remove">✕</button></li>`).join('')}</ul>${entries.length > 10 ? `<button class="btn ghost sm" data-a="mall" style="margin-top:8px">${S.mAll ? 'Show fewer' : `Show all ${entries.length}`}</button>` : ''}` : '<p class="small mute" style="margin:0">Nothing logged for this month yet.</p>'}
      </div>
    </div>
  </div>`;
}

// ---------------- render ----------------
const seg = (a, opts, val) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" data-a="${a}" data-v="${v}" aria-pressed="${String(v) === String(val)}">${l}</button>`).join('')}</div>`;
function renderAll() {
  if (S.mode === 'boot') return;
  const now = ranked().filter(x => bucket(x.s) === 'now').length;
  $$('.nNow').forEach(n => { n.hidden = !now; n.textContent = now; });
  const projs = [...new Set(Object.values(S.tasks).map(t => t.project).filter(Boolean))].sort();
  $('#projs').innerHTML = projs.map(p => `<option value="${esc(p)}">`).join('');
  if (S.view === 'today') renderToday();
  else if (S.view === 'tasks') renderTasks();
  else if (S.view === 'calendar') renderCal();
  else if (S.view === 'journal') renderJDone();
  else if (S.view === 'money') renderMoneyView();
  if (S.openId && !$('#drawer').hidden && !$('#drawer').contains(document.activeElement)) renderDrawer();
  try { if (navigator.setAppBadge) now ? navigator.setAppBadge(now) : navigator.clearAppBadge(); } catch {}
}
function greet() { const h = new Date().getHours(); return h < 5 ? 'Hello, night owl' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function renderToday() {
  const name = S.user && S.user.user_metadata && S.user.user_metadata.name;
  $('#hello').textContent = greet() + (name ? ', ' + name : '');
  pushBanner();
  const qd = quoteOfDay(); $('#affText').textContent = qd ? `\u201C${qd.text}\u201D` : ''; $('#affBy').textContent = qd ? '\u2014 ' + qd.by : '';
  renderMoney();
  $('#helloDate').textContent = fmtDate(today());
  $('#enSeg').innerHTML = seg('energy', [['low', 'Low'], ['med', 'Okay'], ['high', 'High']], enToday());
  $('#avSeg').innerHTML = seg('avail', [[15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2+ hours']], avToday());
  $('#ckNote').textContent = enToday() === 'low' ? 'Low-energy day. Easier steps float up, and that counts.' : enToday() === 'high' ? 'Good energy. Bigger jobs float up while it lasts.' : 'Your answers re-sort your steps.';
  const q = stepQueue(), box = $('#oneBox');
  const one = (S.focusId && q.find(it => it.t.id === S.focusId)) || q[0];
  if (!one) {
    const any = Object.keys(S.tasks).length;
    box.innerHTML = `<div class="card one tape empty"><h2>${any ? 'All clear for now' : 'Your page is empty'}</h2><p class="mute">${any ? 'Nothing is waiting. Rest counts too. Or brain-dump the next thing above.' : 'Type anything on your mind in the box above. It gets tidied, sorted and broken into tiny steps for you.'}</p></div>`;
  } else {
    const t = one.t, st = t.steps || [], dn = st.filter(s => s.done).length, ns = one.st.pseudo ? null : one.st, b = bucket(one.s), busy = S.busy[t.id];
    const sp = ns && +ns.m < +S.set.sprint ? Math.max(5, +ns.m) : S.set.sprint;
    box.innerHTML = `<div class="card one tape" data-id="${t.id}">
      <div class="otop"><span class="lbl">Your next tiny step</span>${catChip(t)}</div>
      <h2>${ns ? esc(ns.t) : busy ? 'Breaking it into tiny steps…' : 'Just start for five minutes'}</h2>
      <p class="otask" data-a="open">for <b>${esc(t.title)}</b>${ns ? ` · about ${+ns.m || 5} min` : ''}${t.repeat ? ' · \u21BB ' + esc(window.Brain.repeatLabel(t.repeat).toLowerCase()) : ''}</p>
      <p class="why"><span class="pill" style="--bc:${B[b].c}">${B[b].l}</span> ${esc((t.ai && t.ai.why) ? t.ai.why : one.why.join(' · '))}</p>
      ${st.length ? `<div class="prog"><div class="bar"><i style="width:${Math.round(dn / st.length * 100)}%"></i></div>step ${one.pos || dn + 1} of ${st.length}</div>` : ''}
      <div class="acts">
        <button class="btn pri big" data-a="sprint">Start a ${sp}-min sprint</button>${t.link ? `<a class="btn" href="${esc(t.link)}" target="_blank" rel="noopener">Open link \u2197</a>` : ''}
        ${ns ? '<button class="btn" data-a="stepdone">Step done</button>' : `<button class="btn" data-a="break"${busy ? ' disabled' : ''}>Break it down</button>`}
        <button class="btn ghost" data-a="notnow">Not now</button>
        <button class="btn ghost" data-a="stuck" aria-expanded="${S.stuck}">I’m stuck</button>
      </div>
      ${S.stuck ? `<div class="stuck"><b>What’s really going on?</b> <span class="mute small">Noticing is the first step.</span>${seg('why', STUCK.map(x => [x[0], x[1]]), S.stuckWhy)}${S.stuckWhy ? `<div class="tip">${esc(STUCK.find(x => x[0] === S.stuckWhy)[2])}<div class="acts" style="margin-top:10px">${S.stuckWhy === 'start' ? '<button class="btn pri" data-a="break">Break it down for me</button>' : `<button class="btn pri" data-a="sprint5">Start a ${S.stuckWhy === 'perfect' ? 10 : 5}-min sprint</button>`}</div></div>` : ''}</div>` : ''}
    </div>`;
  }
  const rest = q.filter(it => it !== one), shown = rest.slice(0, Math.max(0, (+S.set.todayN || 3) - 1));
  $('#deck').innerHTML = shown.length
    ? shown.map(it => `<div class="mini" data-id="${it.t.id}">${it.st.pseudo ? '<span class="chk s ghostchk"></span>' : `<button class="chk s" data-a="lstep" data-sid="${it.st.id}" aria-pressed="false" aria-label="Mark step done"></button>`}<div class="t" data-a="open">${esc(it.st.t)}<small>${esc(it.t.title)} · ${+it.st.m || 5} min</small></div>${catChip(it.t, 'cat sm')}</div>`).join('') + (rest.length > shown.length ? `<p class="small mute" style="margin:8px 0 0">${rest.length - shown.length} more steps are waiting on the <a href="#tasks">Tasks</a> page, so they don’t crowd you.</p>` : '')
    : `<p class="mute small" style="margin:0">${(+S.set.todayN || 3) <= 1 ? 'Showing one step at a time. You can change this in settings.' : 'Nothing else right now.'}</p>`;
  const w = doneToday();
  $('#wins').innerHTML = `<div class="big">${w.length}</div><p class="mute small" style="margin:2px 0 0">${w.length ? 'tasks done today. Every one counts.' : 'No wins yet. One tiny step is enough to start.'}</p>${w.length ? `<ul>${w.slice(0, 6).map(t => `<li>${esc(t.title)}</li>`).join('')}</ul>` : ''}`;
}
const LEVEL = { quick: ['Quick', 'var(--acc2)'], medium: ['', ''], big: ['Big job', 'var(--c3)'] };
function stepsHTML(t) {
  const st = t.steps || []; if (!st.length) return S.busy[t.id] ? '<div class="slist"><span class="busy">Breaking it into tiny steps…</span></div>' : (t.done ? '' : '<div class="slist"><button class="btn sm" data-a="break">Break it into tiny steps</button></div>');
  const nx = st.find(x => !x.done);
  return `<ol class="slist">${st.map(x => `<li class="${x.done ? 'sd' : ''}${nx && x.id === nx.id && !t.done ? ' sn' : ''}" data-sid="${x.id}"><button class="chk s" data-a="lstep" aria-pressed="${!!x.done}" aria-label="${x.done ? 'Mark step not done' : 'Mark step done'}"></button><span class="st">${nx && x.id === nx.id && !t.done ? '<em>Next</em>' : ''}${esc(x.t)}</span><span class="sm">${+x.m || 5} min</span></li>`).join('')}</ol>`;
}
function rowHTML(t, withSteps) {
  const sc = t.done ? null : score(t), f = fmtDue(t), st = t.steps || [], dn = st.filter(s => s.done).length;
  const lv = sc ? LEVEL[sc.k.level] : null;
  const meta = [f.txt ? `<span class="${f.cls}">${esc(f.txt)}</span>` : '', t.done ? '' : `${leftMin(t)} min left`, st.length ? `${dn}/${st.length} steps` : '', lv && lv[0] ? `<span class="lv" style="--bc:${lv[1]}">${lv[0]}</span>` : '', `${{ low: 'low', med: 'medium', high: 'high' }[t.energy || 'med']} energy`, t.project ? esc('#' + t.project) : '', t.repeat ? '\u21BB ' + esc(window.Brain.repeatLabel(t.repeat)) : '', t.link ? `<a href="${esc(t.link)}" target="_blank" rel="noopener">link \u2197</a>` : ''].filter(Boolean).join('<span aria-hidden="true">·</span>');
  return `<div class="row${t.done ? ' isdone' : ''}" data-id="${t.id}"><button class="chk" data-a="done" aria-pressed="${!!t.done}" aria-label="${t.done ? 'Mark not done' : 'Mark done'}"></button><div class="rbody"><div class="rmain" data-a="open"><div class="rt">${esc(t.title)} ${catChip(t, 'cat sm')}</div><div class="rm">${meta}</div>${sc ? `<div class="rw">${S.busy[t.id] && !withSteps ? '<span class="busy">Breaking it down…</span>' : esc(t.ai && t.ai.why ? t.ai.why : sc.why.join(' · '))}</div>` : ''}</div>${withSteps ? stepsHTML(t) : ''}</div></div>`;
}
function renderTasks() {
  const cats = [...new Set(Object.values(S.tasks).map(catOf))].sort((a, b) => window.Brain.cats.indexOf(a) - window.Brain.cats.indexOf(b));
  $('#pf').innerHTML = '<option value="">All categories</option>' + cats.map(c => `<option value="${esc(c)}"${c === S.pf ? ' selected' : ''}>${esc(c)}</option>`).join('');
  $('#sdBtn').setAttribute('aria-pressed', S.showDone);
  $$('[data-a=tmode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.tmode));
  const q = S.q.toLowerCase();
  const match = t => (!q || (t.title + ' ' + (t.notes || '') + ' ' + (t.project || '') + ' ' + (t.steps || []).map(x => x.t).join(' ')).toLowerCase().includes(q)) && (!S.pf || catOf(t) === S.pf);
  let h = '';
  if (S.tmode === 'task') {
    const g = { now: [], next: [], week: [], later: [] };
    ranked().filter(x => match(x.t)).forEach(x => g[bucket(x.s)].push(x.t));
    h = Object.keys(g).filter(k => g[k].length).map(k => `<div class="card grp"><h2><span class="pill" style="--bc:${B[k].c}">${g[k].length}</span>${B[k].l}<span class="d">${B[k].d}</span></h2>${g[k].map(t => rowHTML(t, true)).join('')}</div>`).join('');
  } else {
    const items = stepQueue(match), g = { now: [], next: [], week: [], later: [] };
    items.forEach(it => g[bucket(it.s)].push(it));
    let n = 0;
    h = Object.keys(g).filter(k => g[k].length).map(k => `<div class="card grp"><h2><span class="pill" style="--bc:${B[k].c}">${g[k].length}</span>${B[k].l}<span class="d">${{ now: 'do these first', next: 'after that', week: 'later this week', later: 'whenever you have a good day' }[k]}</span></h2>${g[k].map(it => stepRow(it, n++)).join('')}</div>`).join('');
  }
  if (S.showDone) { const d = Object.values(S.tasks).filter(t => t.done && match(t)).sort((a, b) => b.doneAt - a.doneAt).slice(0, 30); if (d.length) h += `<div class="card grp"><h2>Done<span class="d">your last ${d.length}</span></h2>${d.map(t => rowHTML(t)).join('')}</div>`; }
  $('#tlist').innerHTML = h || `<div class="card empty"><h2>${q || S.pf ? 'Nothing matches' : 'No tasks yet'}</h2><p class="mute">${q || S.pf ? 'Try a different search.' : 'Add one in the box above and its tiny steps land in the right spot automatically.'}</p></div>`;
}
function renderCal() {
  if (!S.cal) S.cal = today().slice(0, 7);
  const [y, m] = S.cal.split('-').map(Number), first = new Date(y, m - 1, 1), start = new Date(y, m - 1, 1 - first.getDay());
  const weeks = Math.ceil((first.getDay() + new Date(y, m, 0).getDate()) / 7);
  $('#calT').textContent = `${MO[m - 1]} ${y}`;
  const by = {}; Object.values(S.tasks).forEach(t => { if (t.due) (by[t.due] = by[t.due] || []).push(t); });
  const sortL = l => l.sort((a, b) => a.done - b.done || (a.time || '99').localeCompare(b.time || '99'));
  const col = t => t.done ? 'var(--mute)' : B[bucket(score(t).s)].c;
  const T = today(); let h = WD.map(d => `<div class="wd">${d}</div>`).join('');
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const k = ymd(d), list = sortL(by[k] || []);
    h += `<button class="day${d.getMonth() !== m - 1 ? ' out' : ''}${k === T ? ' tod' : ''}${k === S.calSel ? ' sel' : ''}" data-a="calday" data-d="${k}" aria-label="${fmtDate(k)}, ${list.length} tasks"><span class="num">${d.getDate()}</span>${list.slice(0, 3).map(t => `<span class="chip${t.done ? ' d' : ''}" style="--bc:${col(t)}">${esc(t.title)}</span>`).join('')}${list.length > 3 ? `<span class="more-n mute">+${list.length - 3} more</span>` : ''}<span class="dots">${list.slice(0, 6).map(t => `<i style="--bc:${col(t)}"></i>`).join('')}</span></button>`;
  }
  $('#cal').innerHTML = h;
  const sel = S.calSel, list = sortL(by[sel] || []);
  $('#dayp').innerHTML = `<h3>${sel === T ? 'Today' : esc(fmtDate(sel))}</h3><p class="mute small" style="margin:0 0 8px">${list.length ? `${list.length} task${list.length > 1 ? 's' : ''} due` : 'Nothing due. A free day.'}</p>${list.map(t => rowHTML(t)).join('')}<button class="btn" data-a="caladd" data-d="${sel}" style="margin-top:12px;width:100%">Add a task for this day</button>`;
}
function renderJ() {
  const box = $('#jbox'), d = S.jDate;
  if (!S.j) { box.innerHTML = '<div class="card"><p class="mute">Opening this page…</p></div>'; return; }
  const j = S.j;
  box.innerHTML = `<div class="jpage">
    <div class="jh"><h1>${d === today() ? 'Today’s page' : esc(fmtDate(d))}</h1><span class="saved" id="jSaved"></span><button class="btn sm" data-a="jprev" aria-label="Previous day">‹ Prev</button><button class="btn sm" data-a="jtoday">Today</button><button class="btn sm" data-a="jnext" aria-label="Next day">Next ›</button></div>
    <div class="jcol">
      <div class="card tape"><h3>Today I feel</h3>${seg('jmood', [['rough', 'Rough'], ['meh', 'Meh'], ['okay', 'Okay'], ['good', 'Good'], ['great', 'Great']], j.mood)}<h3 style="margin-top:16px">Energy</h3>${seg('jen', [['low', 'Low'], ['med', 'Okay'], ['high', 'High']], j.energy)}</div>
      <div class="card"><h3>Little joys of life</h3><ul class="joys">${(j.joys || []).map((x, i) => `<li><span>${esc(x)}</span><button class="btn ghost sm" data-a="joydel" data-i="${i}" aria-label="Remove">Remove</button></li>`).join('')}</ul><form class="joyf" data-form="joy"><input name="joy" placeholder="a hot cup of chai…" aria-label="Add a little joy"><button class="btn">Add</button></form></div>
      <div class="card"><h3>Done this day</h3><div id="jDone"></div></div>
    </div>
    <div class="card jcol" style="gap:0">
      <div class="q"><label for="jw">What went well?</label><textarea id="jw" data-j="well" rows="3">${esc(j.well)}</textarea></div>
      <div class="q"><label for="jb">What got in the way?</label>${(j.stuck || []).length ? `<p class="small mute" style="margin:0 0 6px">You noticed: ${esc([...new Set(j.stuck)].map(k => (STUCK.find(x => x[0] === k) || [0, k])[1].toLowerCase()).join(', '))}</p>` : ''}<textarea id="jb" data-j="better" rows="3">${esc(j.better)}</textarea></div>
      <div class="q"><label for="jt">One thing for tomorrow</label><div class="joyf"><input id="jt" data-j="tomorrow" value="${esc(j.tomorrow)}"><button class="btn" data-a="jtask">Make it a task</button></div></div>
      <div class="q"><label for="jn">Notes &amp; thoughts</label><textarea id="jn" data-j="notes" rows="6">${esc(j.notes)}</textarea></div>
      <p class="small mute" style="margin:0">${cloud() ? 'Private to you.' : 'Saved on this device only.'}</p>
    </div></div>`;
  renderJDone();
}
function renderJDone() {
  const e = $('#jDone'); if (!e) return;
  const list = Object.values(S.tasks).filter(t => t.done && t.doneAt && ymd(new Date(t.doneAt)) === S.jDate);
  e.innerHTML = list.length ? `<ul style="margin:0;padding-left:20px">${list.map(t => `<li>${esc(t.title)}</li>`).join('')}</ul>` : '<p class="mute small" style="margin:0">Finished tasks show up here by themselves.</p>';
}
async function loadJ(d) {
  S.jDate = d; S.j = null; S.jOk = false; if (S.view === 'journal') renderJ();
  let j = {}, ok = true;
  try { j = await getJ(d) || {}; } catch { ok = false; }
  if (S.jDate !== d) return;
  S.j = { mood: '', energy: '', joys: [], well: '', better: '', tomorrow: '', notes: '', stuck: [], ...j }; S.jOk = ok;
  if (!ok) toast('Couldn’t open that journal page. Try again in a moment.');
  if (S.view === 'journal') renderJ();
}
function logStuck(k) {
  const T = today();
  if (S.jDate === T && S.j) { S.j.stuck = [...(S.j.stuck || []), k]; saveJ(); return; }
  if (cloud()) write('j' + T, async () => { const j = await getJ(T); j.stuck = [...(j.stuck || []), k]; return sb.from('journal').upsert({ user_id: S.user.id, day: T, data: j, updated_at: stamp() }, { onConflict: 'user_id,day' }); });
  else { const j = LS.get('j.' + T, {}); j.stuck = [...(j.stuck || []), k]; LS.set('j.' + T, j); }
}

// ---------------- break room ----------------
const brkKey = () => 'breaks.' + today();
function renderBreaks() {
  const G = window.Games; if (!G) return;
  const n = LS.get(brkKey(), 0);
  $('#brkCount').textContent = n ? `${n} break${n > 1 ? 's' : ''} today` : 'a two-minute reset, no pressure';
  $('#gtiles').innerHTML = G.list.map(g => `<button class="card gt" data-a="game" data-v="${g.key}" aria-pressed="${S.game === g.key}"><div class="art">${g.art}</div><b>${esc(g.name)}</b><span>${esc(g.desc)}</span><em>${esc(g.tag)}</em></button>`).join('');
  if (!S.game) { $('#gstage').innerHTML = '<div class="empty"><h2>Pick something easy</h2><p class="mute">Choose a break above, or press Surprise me. When you’re done, your task will be right where you left it.</p></div>'; }
}
function openGame(key) {
  const G = window.Games; if (!G) return;
  if (S.gameStop) { try { S.gameStop(); } catch {} S.gameStop = null; }
  S.game = key; LS.set(brkKey(), LS.get(brkKey(), 0) + 1);
  renderBreaks();
  S.gameStop = G.mount($('#gstage'), key, { audio: () => { unlockAudio(); return actx; }, toast, burst });
  if (matchMedia('(max-width:900px)').matches) $('#gstage').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function randomGame() { const G = window.Games; if (!G) return; const ks = G.list.map(g => g.key).filter(k => k !== S.game); openGame(ks[Math.floor(Math.random() * ks.length)]); }

// ---------------- drawer & settings ----------------
const remindOpts = v => [[-1, 'No reminder'], [0, 'At the time'], [10, '10 min before'], [15, '15 min before'], [30, '30 min before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before']].map(([k, l]) => `<option value="${k}"${+v === k ? ' selected' : ''}>${l}</option>`).join('');
function renderDrawer() {
  const t = S.tasks[S.openId], d = $('#drawer'); if (!t) { closeAll(); return; }
  const b = t.done ? null : bucket(score(t).s); d.dataset.id = t.id;
  d.innerHTML = `<div class="dh">${b ? `<span class="pill" style="--bc:${B[b].c}">${B[b].l}</span>` : '<span class="pill">Done</span>'}<button class="btn ghost" data-a="close">Close</button></div>
  <label class="fl">Task<input data-f="title" value="${esc(t.title)}"></label>
  ${t.raw && t.raw !== t.title ? `<p class="small mute" style="margin:-6px 0 0">You typed: “${esc(t.raw)}”</p>` : ''}
  <div class="g2"><label class="fl">Due<input type="date" data-f="due" value="${esc(t.due)}"></label><label class="fl">Time<input type="time" data-f="time" value="${esc(t.time)}"></label></div>
  <div class="g2"><label class="fl">Total minutes<input type="number" min="5" step="5" data-f="est" value="${+t.est || 30}"></label><label class="fl">Remind me<select data-f="remind">${remindOpts(t.remind)}</select></label></div>
  <div class="fl">How much it matters${seg('dimp', [[1, 'A little'], [2, 'Some'], [3, 'A lot']], t.imp || 2)}</div>
  <div class="fl">Energy it takes${seg('den', [['low', 'Low'], ['med', 'Medium'], ['high', 'High']], t.energy || 'med')}</div>
  ${catOf(t) === 'Bills' || +t.amount > 0 ? `<label class="fl">Amount<span class="cur"><span>$</span><input type="number" inputmode="decimal" step="0.01" min="0" data-f="amount" value="${+t.amount > 0 ? t.amount : ''}" placeholder="0.00"></span></label>` : ''}
  <div class="g2"><label class="fl">Repeats<select data-f="repeat">${[['', 'Doesn\u2019t repeat'], ['1:day', 'Every day'], ['1:weekday', 'Every weekday'], ['1:days', 'On certain days\u2026'], ['1:week', 'Every week'], ['2:week', 'Every 2 weeks'], ['1:month', 'Every month'], ['3:month', 'Every 3 months'], ['1:year', 'Every year']].map(([v, l]) => `<option value="${v}"${(t.repeat ? t.repeat.n + ':' + t.repeat.unit : '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
  <label class="fl">Link${t.link ? ` <a href="${esc(/^https?:\/\//i.test(t.link) ? t.link : 'https://' + t.link)}" target="_blank" rel="noopener" style="font-weight:700">Open \u2197</a>` : ''}<input type="url" inputmode="url" data-f="link" value="${esc(t.link || '')}" placeholder="Paste a course, doc or meeting link"></label></div>
  ${t.repeat && t.repeat.unit === 'days' ? `<div class="fl">Repeat on<div class="dayp">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button type="button" data-a="rday" data-v="${i}" aria-pressed="${(t.repeat.days || []).includes(i)}" aria-label="${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]}">${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][i]}</button>`).join('')}</div></div>` : ''}
  <div class="g2"><label class="fl">Category<select data-f="catName">${window.Brain.cats.map(c => `<option${c === catOf(t) ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label class="fl">Project (optional)<input data-f="project" list="projs" value="${esc(t.project)}"></label></div>
  <label class="fl">Notes<textarea data-f="notes" rows="3">${esc(t.notes)}</textarea></label>
  <div class="dh" style="margin-top:6px"><h3 style="margin:0">Tiny steps</h3>${(t.steps || []).length ? `<button class="btn ghost sm" data-a="savetpl">Save as my template</button>` : ''}</div>
  ${S.busy[t.id] ? '<p class="busy">Claude is breaking it down…</p>' : ''}
  ${(t.steps || []).map(s => `<div class="step${s.done ? ' is-done' : ''}" data-sid="${s.id}"><button class="chk s" data-a="stepchk" aria-pressed="${!!s.done}" aria-label="Step done"></button><input data-st="t" value="${esc(s.t)}" aria-label="Step"><input data-st="m" type="number" min="1" value="${+s.m || 5}" aria-label="Minutes"><button class="btn ghost sm" data-a="stepdel">Remove</button></div>`).join('')}
  <form class="stepf" data-form="step"><input name="st" placeholder="Add a step" aria-label="New step"><input name="m" type="number" min="1" value="10" aria-label="Minutes"><button class="btn">Add</button></form>
  <div class="acts"><button class="btn" data-a="break"${S.busy[t.id] ? ' disabled' : ''}>${aiOn() ? 'Break down with Claude' : 'Suggest steps'}</button><button class="btn pri" data-a="sprint">Start sprint</button><button class="btn" data-a="done">${t.done ? 'Reopen' : 'Mark done'}</button><button class="btn ghost danger" data-a="del">Delete</button></div>`;
}
function openDrawer(id) { S.openId = id; $('#drawer').hidden = false; $('#scrim').hidden = false; renderDrawer(); }
function closeAsk() { $('#ask').hidden = true; if ($('#drawer').hidden && $('#modal').hidden) $('#scrim').hidden = true; S.askId = null; S.askThen = null; }
function closeAll() { $('#ask').hidden = true; closeMore(); S.openId = null; $('#drawer').hidden = true; $('#modal').hidden = true; $('#scrim').hidden = true; delete $('#drawer').dataset.id; }
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const INV_A = ['sunny', 'cozy', 'brave', 'tiny', 'happy', 'gentle', 'lucky', 'calm', 'sparkly', 'mellow', 'bouncy', 'kind', 'witty', 'cheery', 'snug', 'bright'];
const INV_B = ['otter', 'panda', 'fox', 'koala', 'robin', 'turtle', 'bunny', 'owl', 'hedgehog', 'seal', 'llama', 'duck', 'moth', 'frog', 'bee', 'whale'];
function newInviteCode() { const r = crypto.getRandomValues(new Uint32Array(3)); return `${INV_A[r[0] % INV_A.length]}-${INV_B[r[1] % INV_B.length]}-${1000 + r[2] % 9000}`; }
const inviteText = c => `Here\u2019s your invite to Your Little Helper, an ADHD-friendly planner that breaks tasks into tiny steps. Your personal invite code is ${c} (it works once).`;
async function renderInvites() {
  const m = $('#modal');
  if (!S.admin || !cloud()) { m.innerHTML = '<div class="dh"><h2>Invite people</h2><button class="btn ghost" data-a="close">Close</button></div><p>Only the owner can invite people.</p>'; return; }
  const { data, error } = await sb.from('invite_codes').select('*').order('created_at', { ascending: false });
  const rows = (data || []).map(r => `<div class="inv${r.used_at ? ' used' : ''}"><div><code>${esc(r.code)}</code>${r.note ? ` <span class="small">for <b>${esc(r.note)}</b></span>` : ''}<div class="small mute">${r.used_at ? `Used ${new Date(r.used_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}${r.used_email ? ' by ' + esc(r.used_email) : ''}` : 'Not used yet'}</div></div>${r.used_at ? '' : `<div class="acts"><button class="btn sm pri" data-a="sendinv" data-v="${esc(r.code)}">Send</button><button class="btn sm" data-a="copyinv" data-v="${esc(r.code)}">Copy</button><button class="btn sm ghost" data-a="delinv" data-v="${esc(r.code)}" aria-label="Delete code">Delete</button></div>`}</div>`).join('');
  m.innerHTML = `<div class="dh"><h2>Invite people</h2><button class="btn ghost" data-a="close">Close</button></div>
  <p class="small" style="margin:0 0 12px">Each code lets one person make an account, then it stops working, so it can\u2019t be passed on. Only you can see this page.</p>
  <div class="invnew"><input id="invNote" maxlength="40" placeholder="Who\u2019s it for? e.g. Maya" enterkeyhint="done"><button class="btn pri" data-a="mkinv">Make a code</button></div>
  ${error ? '<p class="small" style="color:var(--acc)">Couldn\u2019t load your codes. Check your connection.</p>' : rows ? `<div class="invl">${rows}</div>` : '<p class="small mute">No codes yet.</p>'}`;
}
async function renderSettings() {
  const st = S.set, m = $('#modal');
  const np = 'Notification' in window ? Notification.permission : 'unsupported';
  const ps = await pushState();
  m.innerHTML = `<div class="dh"><h2>Themes &amp; settings</h2><button class="btn ghost" data-a="close">Close</button></div>
  <div class="set">
    <div><h3>Theme</h3><div class="sw">${SKINS.map(([k, l, bg, p, a]) => `<button data-a="skin" data-v="${k}" aria-pressed="${st.skin === k}"><div class="pv" style="background:${bg}"><b style="background:${p}"></b><i style="background:${a}"></i></div>${l}</button>`).join('')}${(() => { const c = { ...CUSTOM_DEF, ...(st.custom || {}) }; return `<button data-a="skin" data-v="custom" aria-pressed="${st.skin === 'custom'}"><div class="pv" style="background:${c.bg}"><b style="background:${c.paper}"></b><i style="background:${c.acc}"></i></div>Make your own</button>`; })()}</div>${st.skin === 'custom' ? customEditor() : ''}</div>
    ${!CFG.inviteOnly ? `<div><h3>Share with friends</h3><p class="small" style="margin:0 0 8px">Anyone with the link can make their own free account. Everything they add is private to their account, so other people using the app can\u2019t see it.</p><div class="acts"><button class="btn pri" data-a="share">Share the app</button><button class="btn" data-a="copylink">Copy link</button></div></div>` : S.admin ? `<div><h3>Invite people</h3><p class="small" style="margin:0 0 8px">Make a one-time code for each person. Only you can see this.</p><div class="acts"><button class="btn pri" data-a="invites">Invite people</button></div></div>` : ''}
    <div><h3>Tidy my task titles</h3>${seg('sTC', [['title', 'Pay Telus Bill'], ['sentence', 'Pay Telus bill'], ['asis', 'Keep what I typed']], st.titleCase || 'title')}</div>
    <div><h3>My step templates</h3>${Object.keys(st.templates || {}).length ? Object.entries(st.templates).map(([k, v]) => `<div class="trow" style="justify-content:space-between;border-bottom:1px solid var(--line);padding:6px 0"><span><b>${esc(window.Brain.labelFor(k) || 'Other tasks')}</b> <span class="mute small">${v.length} steps</span></span><button class="btn ghost sm" data-a="deltpl" data-v="${esc(k)}">Remove</button></div>`).join('') : '<p class="small mute" style="margin:0">None yet. Open a task, edit its steps the way you like, then tap “Save as my template”. Similar tasks will use your steps from then on.</p>'}</div>
    <div><h3>Monthly budget (optional)</h3><label class="cur" style="max-width:220px"><span>$</span><input type="number" inputmode="decimal" min="0" step="10" data-s="budget" value="${+st.budget > 0 ? st.budget : ''}" placeholder="e.g. 1500"></label><p class="small mute" style="margin:6px 0 0">Shows how your paid bills and logged spending compare, on the Today page.</p></div>
    <div><h3>Today page shows</h3>${seg('sN', [[1, '1 thing at a time'], [3, '3 things'], [5, '5 things']], st.todayN)}</div>
    <div><h3>Focus sprint length</h3>${seg('sSp', [[5, '5 min'], [10, '10 min'], [15, '15 min'], [25, '25 min']], st.sprint)}<label class="trow" style="margin-top:10px"><input type="checkbox" data-s="breakAfter" ${st.breakAfter ? 'checked' : ''}> Suggest a break after each sprint</label></div>
    <div><h3>Default reminder for new tasks</h3><select data-s="remind">${remindOpts(st.remind)}</select><p class="small mute" style="margin:6px 0 0">Tasks without a time remind you at 9:00 am on the due day.</p></div>
    <div><h3>Gentle nudges</h3><div class="trow"><label class="trow"><input type="checkbox" data-s="nudges" ${st.nudges ? 'checked' : ''}> Morning check-in at</label><input type="time" data-s="morning" value="${esc(st.morning)}"><span>and journal reminder at</span><input type="time" data-s="evening" value="${esc(st.evening)}"></div></div>
    <div><h3>Tiny steps</h3><label class="trow"><input type="checkbox" data-s="autoBreak" ${st.autoBreak ? 'checked' : ''}> Break new tasks into tiny steps automatically</label>${CFG.ai && cloud() ? `<label class="trow" style="margin-top:8px"><input type="checkbox" data-s="useAI" ${st.useAI !== false ? 'checked' : ''}> Let Claude write the steps and judge priority</label>` : `<p class="small mute" style="margin:6px 0 0">${cloud() ? 'Claude isn’t switched on for this site yet, so simple starter steps are used. See the setup guide.' : 'Sign in to use Claude for steps and priority. Simple starter steps are used for now.'}</p>`}</div>
    <div><h3>Phone notifications</h3><p class="small" style="margin:0 0 8px">${{
      on: '<b>On for this device.</b> You\u2019ll get task reminders, a morning nudge with your first tiny step, and an evening journal reminder, even when the app is closed.',
      off: 'Get a nudge on this device before things are due, plus a morning “first tiny step” and an evening journal reminder, even when the app is closed.',
      denied: 'Notifications are blocked for this site. Turn them back on in your phone or browser settings, then come back here.',
      'ios-install': 'On iPhone or iPad: tap Share in Safari, then <b>Add to Home Screen</b>. Open the app from your Home Screen and turn notifications on here.',
      signin: 'Sign in to get reminders on your phone. For now, reminders show inside the app with a chime while it\u2019s open.',
      unsupported: 'This browser can\u2019t receive notifications when the app is closed. Reminders still show inside the app with a chime.',
      'off-site': 'Reminders show inside the app with a chime while it\u2019s open.'
    }[ps]}</p><div class="acts">${ps === 'off' ? '<button class="btn pri" data-a="pushon">Turn on phone notifications</button>' : ''}${ps === 'on' ? '<button class="btn" data-a="pushtest">Send a test</button><button class="btn ghost" data-a="pushoff">Turn off on this device</button>' : ''}${ps !== 'on' && np === 'default' && ps !== 'off' ? '<button class="btn" data-a="notif">Allow pop-ups while open</button>' : ''}</div>
    <p class="small mute" style="margin:8px 0 0">Each task\u2019s reminder time is set when you open it (“Remind me”). Morning and evening times are under Gentle nudges.</p></div>
    <div><h3>Install</h3><p class="small" style="margin:0 0 8px">${standalone() ? 'You’re using the installed app.' : deferredInstall ? 'Add Your Little Helper to your home screen or dock. It opens like an app.' : isIOS ? 'On iPhone or iPad: tap Share in Safari, then Add to Home Screen.' : 'Use your browser’s Install option (the icon in the address bar, or the menu) to add it like an app.'}</p>${deferredInstall && !standalone() ? '<button class="btn" data-a="install">Install the app</button>' : ''}</div>
    <div><h3>Account</h3><p class="small" style="margin:0 0 8px">${cloud() ? `Signed in as <b>${esc(S.user.email)}</b>. Your journal is private to you and syncs across devices.` : sb ? 'Saved on this device only. Make an account to keep it safe and use it on every device.' : 'Saved on this device only.'}</p><div class="acts">${cloud() ? '<button class="btn" data-a="signout">Sign out</button>' : sb ? '<button class="btn pri" data-a="toauth">Sign in or create an account</button>' : ''}<button class="btn" data-a="copy">Copy my data</button></div></div>
  </div>`;
}

// ---------------- timer ----------------
S.timer = LS.get('timer', null);
function startSprint(min, t) { const ns = t && nextStep(t); S.timer = { end: Date.now() + min * 60000, total: min, id: t ? t.id : null, label: ns ? ns.t : t ? t.title : 'Focus', paused: null, ask: false }; LS.set('timer', S.timer); unlockAudio(); drawTimer(); toast(`${min} minutes. Just this one thing.`); }
function drawTimer() {
  const tm = S.timer, el = $('#timer'); if (!tm) { el.hidden = true; return; } el.hidden = false;
  if (tm.ask) { el.innerHTML = `<span class="tl" style="display:block">Sprint done! Finished that step?</span><button class="btn pri" data-a="tyes">Yes</button>${S.set.breakAfter ? '<button class="btn" data-a="tbreak">Take a break</button>' : ''}<button class="btn" data-a="tmore">5 more min</button><button class="btn" data-a="tstop" aria-label="Close">✕</button>`; return; }
  const ms = tm.paused ?? Math.max(0, tm.end - Date.now()), s = Math.ceil(ms / 1000);
  el.innerHTML = `<span class="tt">${pad(Math.floor(s / 60))}:${pad(s % 60)}</span><span class="tl">${esc(tm.label)}</span><button class="btn" data-a="tpause">${tm.paused != null ? 'Resume' : 'Pause'}</button><button class="btn" data-a="tplus">+5</button><button class="btn" data-a="tstop">Stop</button>`;
}
function timerTick() { const tm = S.timer; if (!tm || tm.ask || tm.paused != null) return; if (Date.now() >= tm.end) { tm.ask = true; LS.set('timer', tm); notify(pick(['Time’s up! ⏰', 'Ding ding ding! \u{1F514}', 'Sprint complete \u{1F3C1}', 'Look at you go \u{1F525}'], String(Date.now())), 'Did you finish the step? Take a break or ride the momentum.'); } drawTimer(); }

// ---------------- notifications ----------------
let actx = null;
function unlockAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch {} }
function chime() { try { if (!actx) return; const t = actx.currentTime; [660, 880].forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0, t + i * .18); g.gain.linearRampToValueAtTime(.16, t + i * .18 + .02); g.gain.exponentialRampToValueAtTime(.001, t + i * .18 + .5); o.connect(g).connect(actx.destination); o.start(t + i * .18); o.stop(t + i * .18 + .55); }); } catch {} }
async function notify(title, body, tag) {
  toast(/[.!?\u2026)]$|\p{Extended_Pictographic}$/u.test(title.trim()) ? `${title} ${body}` : `${title}: ${body}`, null, 9000); chime();
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    const opts = { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: tag || 'ls-' + Date.now() };
    if (reg) await reg.showNotification(title, opts); else new Notification(title, opts);
  } catch {}
}
function dueStamp(t) { const [h, m] = (t.time || '09:00').split(':').map(Number); const d = pYmd(t.due); d.setHours(h, m, 0, 0); return d.getTime(); }
function remTick() {
  if (S.mode === 'boot') return;
  const now = Date.now();
  for (const t of openTasks()) {
    if (!t.due || t.notified || t.remind == null || +t.remind < 0) continue;
    const at = dueStamp(t) - (+t.remind) * 60000;
    if (now >= at && now - at < 12 * 3600e3) {
      const ns = nextStep(t); t.notified = true; saveTask(t, true);
      const key = `t:${t.id}:${t.remindAt}`, f = fmtDue(t).txt.replace(/^(Today|Tomorrow)/, m => m.toLowerCase());
      notify(pick(TASK_TITLES, key).replace('{t}', t.title), `Due ${f || 'soon'}. ${ns ? `Tiny step: ${ns.t} (${+ns.m || 5} min).` : 'Just start for five minutes.'} ${pick(TASK_ENDS, key + 'e')}`, 'task-' + t.id);
    }
  }
  if (S.set.nudges) {
    const T = today(), win = a => { if (!a) return false; const [h, m] = a.split(':').map(Number); const x = new Date(); x.setHours(h, m, 0, 0); return now >= x.getTime() && now - x.getTime() < 2 * 3600e3; };
    if (win(S.set.morning) && LS.get('nm', '') !== T) { LS.set('nm', T); const o = pickOne(); const [mt, lead] = pick(MORNING, T), q0 = stepQueue()[0]; void o; notify(mt, q0 ? `${lead} ${q0.st.t} (for ${q0.t.title}).` : 'Nothing on the list! Brain-dump what’s on your mind and pick one small thing.', 'morning'); }
    if (win(S.set.evening) && LS.get('ne', '') !== T) { LS.set('ne', T); const [et, eb] = pick(EVENING, T); notify(et, eb, 'evening'); }
  }
}

// Cheeky, attention-grabbing copy. {t} = task title. One is picked per reminder so they don't repeat.
const TASK_TITLES = [
  "Stop doom scrolling. {t} is calling.", "Phone down. {t} time.", "Plot twist: you do {t} now.",
  "Psst. {t} won't do itself.", "Your future self is begging: {t}", "This is your sign: {t}",
  "Hey you. Yes, you. {t}", "Close the app you're scrolling. {t} is up.", "Tiny step alert \u{1F6A8} {t}",
  "You vs. {t}. Round 1. Fight!", "Breaking news: {t} is due soon", "{t} is waiting. It's getting awkward.",
  "Quick, before your brain wanders off: {t}", "Don't make {t} send a second notification.",
  "Main character energy: {t}", "Reminder from your more organized self: {t}",
  "One more video? No. {t}.", "Deadline's sneaking up \u{1F440} {t}", "Let's get this over with: {t}",
  "5 minutes. That's all {t} needs."
];
const TASK_ENDS = [
  "Then you can scroll guilt-free.", "Tiny step, big win.", "Go go go!", "You've got this.",
  "Done is better than perfect.", "Future you says thanks.", "Start the timer, feel smug later.",
  "Your to-do list will never see it coming.", "Just the first step. That's it.", "Dopamine is on the other side."
];
const MORNING = [
  ["Rise and grind (gently) ☀️", "Before you open social media:"], ["Good morning, legend", "Today's main quest:"],
  ["Coffee first. Then this. ☕", "Your first tiny step:"], ["Today's quest has arrived \u{1F5FA}️", "Level 1:"],
  ["Don't open Instagram yet \u{1F645}", "Do this first:"], ["Wakey wakey, tasks are waiting", "Start small:"],
  ["New day, who dis?", "First up:"]
];
const EVENING = [
  ["Before you doom scroll in bed… \u{1F4D3}", "Two minutes in your journal: what went well today?"],
  ["Journal o'clock \u{1F570}️", "Name one good thing from today. Little joys count."],
  ["Your journal misses you", "Quick check-in: what went well, what got in the way?"],
  ["Brain dump time \u{1F9E0}", "Empty your head onto the page so it can rest tonight."],
  ["Plot twist: you did stuff today", "Write it down before you forget. Two minutes, tops."]
];
const pick = (arr, seed) => { let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return arr[h % arr.length]; };

// ---------------- phone notifications (web push) ----------------
const isIOS2 = /iphone|ipad|ipod/i.test(navigator.userAgent);
const pushCapable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:';
const pushReady = () => cloud() && CFG.push && pushCapable();
async function pushState() {
  if (!cloud()) return 'signin';
  if (!CFG.push) return 'off-site';
  if (!pushCapable()) return isIOS2 && !standalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); return sub ? 'on' : 'off'; } catch { return 'off'; }
}
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function pushOn() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('denied');
  const r = await fetch(`${CFG.url}/functions/v1/little-helper-push`); const { publicKey } = await r.json();
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(publicKey) });
  const j = sub.toJSON();
  const { error } = await sb.from('push_subs').upsert({ endpoint: j.endpoint, user_id: S.user.id, keys: j.keys, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }, { onConflict: 'endpoint' });
  if (error) throw error;
  LS.set('pushAsked', true);
}
async function pushOff() {
  const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
  if (sub) { await sb.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
}
async function pushTest() {
  const { data } = await sb.auth.getSession();
  const r = await fetch(`${CFG.url}/functions/v1/little-helper-push`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session ? data.session.access_token : '') }, body: JSON.stringify({ test: true }) });
  const j = await r.json(); return j.sent || 0;
}
async function pushBanner() {
  const el = $('#pushAsk'); if (!el) return;
  const st = await pushState();
  const show = (st === 'off' || st === 'ios-install') && !LS.get('pushAsked', false);
  el.hidden = !show; if (!show) return;
  el.innerHTML = st === 'ios-install'
    ? '<p><b>Want reminders on your iPhone?</b> Tap Share in Safari, then <b>Add to Home Screen</b>. Open the app from there and turn them on.</p><button class="btn ghost sm" data-a="pushlater">Got it</button>'
    : '<p><b>Get reminders on this device?</b> You\u2019ll get a nudge before things are due, even when the app is closed.</p><button class="btn pri sm" data-a="pushon">Turn on</button><button class="btn ghost sm" data-a="pushlater">Not now</button>';
}

// ---------------- UI bits ----------------
function toast(msg, act, ms = 4500) {
  const el = document.createElement('div'); el.className = 'toast';
  el.innerHTML = `<span></span>${act ? `<button class="btn sm">${esc(act.label)}</button>` : ''}`;
  el.firstChild.textContent = msg;
  if (act) el.querySelector('button').onclick = () => { act.fn(); el.remove(); };
  const box = $('#toasts'); box.appendChild(el); const max = matchMedia('(max-width:600px)').matches ? 1 : 3; while (box.children.length > max) box.firstChild.remove();
  setTimeout(() => el.remove(), ms);
}
function burst(el) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches || !el) return;
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, cols = ['var(--acc)', 'var(--acc2)', 'var(--c3)'];
  for (let i = 0; i < 14; i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'cf'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = '<use href="#i-star" fill="currentColor"/>';
    const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 70;
    s.style.cssText = `left:${cx}px;top:${cy}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--c:${cols[i % 3]}`;
    document.body.appendChild(s); setTimeout(() => s.remove(), 950);
  }
}
// ---- "Make your own" theme: a few choices, the rest of the palette is worked out from them
const CUSTOM_DEF = { bg: '#f9d3e1', paper: '#fffbf8', ink: '#33192a', acc: '#d4243d', acc2: '#3a68d1', pattern: 'stars', font: 'Plus Jakarta Sans', radius: 16 };
const FONTS = ['Plus Jakarta Sans', 'Nunito', 'Lexend', 'Atkinson Hyperlegible', 'DM Sans', 'Quicksand', 'Fredoka', 'Lora'];
const PATTERNS = [['none', 'Plain'], ['stars', 'Stars'], ['hearts', 'Hearts'], ['dots', 'Dots'], ['grid', 'Grid'], ['stripes', 'Stripes'], ['gingham', 'Gingham'], ['waves', 'Waves']];
const hex = h => { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return isNaN(n) ? [0, 0, 0] : [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const toHex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mixC = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v * (1 - t) + y[i] * t)); };
const lumC = h => { const [r, g, b] = hex(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const contrastC = (a, b) => { const x = lumC(a), y = lumC(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function customVars(c) {
  c = { ...CUSTOM_DEF, ...(c || {}) };
  const dark = lumC(c.bg) < .2, tint = mixC(c.acc, c.bg, .72), enc = s => encodeURIComponent(s);
  const pat = {
    none: ['none', 'auto'],
    stars: [`url("data:image/svg+xml,${enc(`<svg xmlns='http://www.w3.org/2000/svg' width='72' height='72'><g fill='${tint}'><path d='M18 7l2.6 5.4 6 .8-4.4 4.1 1.1 5.9L18 20.3l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z'/><path d='M54 43l2.6 5.4 6 .8-4.4 4.1 1.1 5.9L54 56.3l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z'/></g></svg>`)}")`, '72px 72px'],
    hearts: [`url("data:image/svg+xml,${enc(`<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><g fill='${tint}'><path d='M16 24s-8-5-8-10.5A4.5 4.5 0 0 1 16 11a4.5 4.5 0 0 1 8 2.5C24 19 16 24 16 24z'/><path d='M48 56s-8-5-8-10.5A4.5 4.5 0 0 1 48 43a4.5 4.5 0 0 1 8 2.5C56 51 48 56 48 56z'/></g></svg>`)}")`, '64px 64px'],
    dots: [`radial-gradient(${tint} 1.6px, transparent 2px)`, '22px 22px'],
    grid: [`linear-gradient(${tint} 1px, transparent 1px), linear-gradient(90deg, ${tint} 1px, transparent 1px)`, '26px 26px'],
    stripes: [`repeating-linear-gradient(45deg, ${tint} 0 2px, transparent 2px 18px)`, 'auto'],
    gingham: [`linear-gradient(90deg, ${tint}88 50%, transparent 50%), linear-gradient(${tint}88 50%, transparent 50%)`, '26px 26px'],
    waves: [`url("data:image/svg+xml,${enc(`<svg xmlns='http://www.w3.org/2000/svg' width='60' height='24'><path d='M0 12q15-10 30 0t30 0' fill='none' stroke='${tint}' stroke-width='2'/></svg>`)}")`, '60px 24px']
  }[c.pattern] || ['none', 'auto'];
  const onacc = contrastC('#ffffff', c.acc) >= contrastC('#161616', c.acc) ? '#ffffff' : '#161616';
  return { dark, vars: { '--bg': c.bg, '--paper': c.paper, '--ink': c.ink, '--acc': c.acc, '--acc2': c.acc2, '--c3': dark ? '#f2c14e' : '#c4860f', '--mute': mixC(c.ink, c.paper, .42), '--soft': mixC(c.acc, c.paper, .9), '--line': mixC(c.ink, c.paper, .86), '--tape': c.acc + '55', '--onacc': onacc, '--pat': pat[0], '--ps': pat[1], '--f': `'${c.font}', system-ui, -apple-system, 'Segoe UI', sans-serif`, '--r': (+c.radius || 16) + 'px' } };
}
function loadFont(f) {
  if (!f || f === 'Plus Jakarta Sans') return;
  const id = 'font-' + f.replace(/\W/g, ''); if (document.getElementById(id)) return;
  const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet';
  const w = /^(Atkinson Hyperlegible|Kalam|Caveat)$/.test(f) ? '400;700' : /^(Quicksand|Fredoka|Lora)$/.test(f) ? '400;500;600;700' : '400;500;600;700;800';
  l.href = `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, '+')}:wght@${w}&display=swap`;
  document.head.appendChild(l);
}
const CUSTOM_KEYS = ['--bg', '--paper', '--ink', '--acc', '--acc2', '--c3', '--mute', '--soft', '--line', '--tape', '--onacc', '--pat', '--ps', '--f', '--r'];
function applySkin(k) {
  const root = document.documentElement;
  CUSTOM_KEYS.forEach(p => root.style.removeProperty(p)); root.style.removeProperty('color-scheme');
  let bg;
  if (k === 'custom') {
    const c = S.set.custom || LS.get('customTheme', null) || CUSTOM_DEF, cv = customVars(c);
    root.dataset.skin = 'custom'; for (const [p, v] of Object.entries(cv.vars)) root.style.setProperty(p, v);
    root.style.colorScheme = cv.dark ? 'dark' : 'light'; loadFont(c.font); bg = c.bg; LS.set('customTheme', c);
  } else {
    if (!SKINS.some(s => s[0] === k)) k = 'scrapbook';
    root.dataset.skin = k; bg = SKINS.find(s => s[0] === k)[2];
    if (k === 'notebook') loadFont('Kalam'); if (k === 'collage') loadFont('Caveat');
  }
  const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = bg;
}
let customSave = null;
function setCustom(patch, rerender) {
  S.set.custom = { ...CUSTOM_DEF, ...(S.set.custom || {}), ...patch }; S.set.skin = 'custom'; applySkin('custom');
  clearTimeout(customSave); customSave = setTimeout(saveSet, 500);
  if (rerender) renderSettings();
}
function customEditor() {
  const c = { ...CUSTOM_DEF, ...(S.set.custom || {}) };
  FONTS.forEach(loadFont);
  const col = (k, l) => `<label class="cpick"><input type="color" data-cc="${k}" value="${esc(c[k])}"><span>${l}</span></label>`;
  const warn = contrastC(c.ink, c.paper) < 4.5 ? '<p class="small" style="color:var(--acc);margin:8px 0 0">Heads up: the text colour is hard to read on the card colour. Try a darker text or a lighter card.</p>' : '';
  return `<div class="cedit">
    <div class="cpicks">${col('bg', 'Background')}${col('paper', 'Cards')}${col('ink', 'Text')}${col('acc', 'Main colour')}${col('acc2', 'Second colour')}</div>${warn}
    <h3 style="margin-top:14px">Pattern</h3>${seg('cpat', PATTERNS, c.pattern)}
    <h3 style="margin-top:14px">Font</h3><div class="seg">${FONTS.map(f => `<button type="button" data-a="cfont" data-v="${esc(f)}" aria-pressed="${f === c.font}" style="font-family:'${esc(f)}',sans-serif">${esc(f === 'Atkinson Hyperlegible' ? 'Atkinson (easy to read)' : f === 'Lexend' ? 'Lexend (easy to read)' : f)}</button>`).join('')}</div>
    <h3 style="margin-top:14px">Corners</h3>${seg('crad', [[4, 'Sharp'], [16, 'Soft'], [26, 'Extra round']], c.radius)}
    <div class="acts" style="margin-top:14px"><button class="btn sm" data-a="cfrom">Start from a theme above</button><button class="btn ghost sm" data-a="creset">Reset</button></div>
  </div>`;
}
const VIEWS = ['today', 'tasks', 'calendar', 'money', 'journal', 'breaks'];
function route() {
  const v = (location.hash || '#today').slice(1); const nv = VIEWS.includes(v) ? v : 'today';
  if (S.view === 'breaks' && nv !== 'breaks' && S.gameStop) { try { S.gameStop(); } catch {} S.gameStop = null; S.game = null; }
  S.view = nv;
  $$('.view').forEach(e => e.hidden = e.id !== 'v-' + S.view);
  $$('[data-v].nv, .tabbar a').forEach(a => { if (a.dataset.v === S.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (S.view === 'journal') renderJ();
  if (S.view === 'breaks') renderBreaks();
  renderAll();
}
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; $$('.installBtn').forEach(b => b.hidden = false); });
window.addEventListener('appinstalled', () => { deferredInstall = null; $$('.installBtn').forEach(b => b.hidden = true); toast('Installed. Find Your Little Helper with your other apps.'); });

// ---------------- events ----------------
window.addEventListener('hashchange', () => { if (S.mode !== 'boot') route(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refresh(); remTick(); timerTick(); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target; unlockAudio();
  if (f.id === 'authForm') { authSubmit(f); return; }
  if (f.id === 'qa') {
    const raw = $('#qaIn').value.trim(); if (!raw) return;
    const o = applyDetails(parseQuick(raw));
    const t = addTask(o);
    if (o.notes && o.notes.length) toast(o.notes.join(' '), null, 7000);
    $('#qaIn').value = ''; $('#qaPrev').hidden = true; resetDetails(); closeMore();
    toast(`Added “${t.title}” to ${B[bucket(score(t).s)].l}${t.due ? ' · ' + fmtDue(t).txt : ''}`, { label: 'Undo', fn: () => delTask(t.id) });
    return;
  }
  if (f.dataset.form === 'step') { const t = S.tasks[S.openId]; const x = f.st.value.trim(); if (!t || !x) return; t.steps = [...(t.steps || []), { id: newId(), t: x.slice(0, 140), m: clampI(f.m.value, 1, 240, 10), done: false }]; saveTask(t); renderDrawer(); $('#drawer [name=st]').focus(); return; }
  if (f.dataset.form === 'amount') { const t = S.tasks[S.askId]; const v = Math.round((parseFloat(f.amt.value) || 0) * 100) / 100; if (t && v > 0) { t.amount = v; saveTask(t); toast(`Saved ${money$(v)} for “${t.title}”.`); } const then = S.askThen; closeAsk(); if (then && t) then(t); return; }
  if (f.dataset.form === 'spend') { const v = Math.round((parseFloat(f.amt.value) || 0) * 100) / 100; if (!(v > 0)) return; saveMoney({ id: newId(), day: today(), amount: v, label: f.what.value.trim().slice(0, 60) || f.cat.value, cat: f.cat.value, kind: 'spend' }); renderMoney(); toast(`Logged ${money$(v)}.`); return; }
  if (f.dataset.form === 'budget') { S.set.budget = Math.max(0, +f.b.value || 0); saveSet(); S.mBudgetEdit = false; renderMoneyView(); renderMoney(); toast(S.set.budget ? `Budget set to ${money$(S.set.budget)} a month.` : 'Budget cleared.'); return; }
  if (f.dataset.form === 'spend2') { const v = Math.round((parseFloat(f.amt.value) || 0) * 100) / 100; if (!(v > 0)) return; const inc = S.mKind === 'income'; saveMoney({ id: newId(), day: f.day.value || today(), amount: v, label: f.what.value.trim().slice(0, 60) || (inc ? 'Income' : f.cat.value), cat: inc ? 'Income' : f.cat.value, kind: inc ? 'income' : 'spend' }); renderMoneyView(); toast(`${inc ? 'Added' : 'Logged'} ${money$(v)}.`); return; }
  if (f.dataset.form === 'rec') { const name = f.name.value.trim(), v = Math.round((parseFloat(f.amt.value) || 0) * 100) / 100; if (!name) return; const [n, u] = f.rep.value.split(':');
    const p = parseQuick(/^pay\b/i.test(name) ? name : 'pay ' + name);
    addTask({ ...p, cat: 'bill', catLabel: 'Bills', catName: 'Bills', money: false, amount: v, due: f.due.value || today(), repeat: { n: +n, unit: u } });
    S.mRecAdd = false; renderMoneyView(); toast(`Added ${p.title}: ${money$(v)} ${window.Brain.repeatLabel({ n: +n, unit: u }).toLowerCase()}.`); return; }
  if (f.dataset.form === 'joy') { const x = f.joy.value.trim(); if (!x || !S.j) return; S.j.joys = [...(S.j.joys || []), x.slice(0, 140)]; saveJ(); renderJ(); $('#jbox [name=joy]').focus(); }
});
document.addEventListener('click', e => {
  if (e.target.closest('a[target=_blank]')) return;
  const el = e.target.closest('[data-a]'); if (!el) return; unlockAudio();
  const a = el.dataset.a, v = el.dataset.v, host = el.closest('[data-id]'), t = host ? S.tasks[host.dataset.id] : null;
  switch (a) {
    case 'auth': showAuth(v); break;
    case 'localmode': LS.set('localMode', true); startLocal(); break;
    case 'toauth': closeAll(); S.mode = 'boot'; showAuth('up'); break;
    case 'signout': closeAll(); LS.set('localMode', false); sb.auth.signOut(); break;
    case 'more': openMore(); break;
    case 'moreclose': closeMore(); break;
    case 'qaadd': if (!$('#qaIn').value.trim()) { toast('Type your task in the box first.'); closeMore(); $('#qaIn').focus(); break; } $('#qa').requestSubmit(); break;
    case 'qchip': if (v === 'imp') $('#qaImp').value = $('#qaImp').value === '3' ? '' : '3'; else { const d = chipDate(v); $('#qaDue').value = $('#qaDue').value === d ? '' : d; } preview(); $('#qaIn').focus(); break;
    case 'qday': { const d = +v; qaDays = qaDays.includes(d) ? qaDays.filter(x => x !== d) : [...qaDays, d]; drawQaDays();
      if (qaDays.length) { const cur = $('#qaDue').value; if (!cur || !qaDays.includes(pYmd(cur).getDay())) $('#qaDue').value = window.Brain.firstOn(qaDays, cur && cur > today() ? cur : today()); }
      preview(); break; }
    case 'sprint': if (t) startSprint(Math.max(5, Math.min(+S.set.sprint, (nextStep(t) && +nextStep(t).m) || +S.set.sprint)), t); break;
    case 'sprint5': if (t) startSprint(S.stuckWhy === 'perfect' ? 10 : 5, t); break;
    case 'stepdone': if (t) stepDone(t, el); break;
    case 'done': if (t) { complete(t, el); if (S.openId) renderDrawer(); } break;
    case 'notnow': if (t) { t.snooze = Date.now() + 2 * 3600e3; if (S.focusId === t.id) S.focusId = null; S.stuck = false; saveTask(t); toast('Okay, tucked away for 2 hours.', { label: 'Undo', fn: () => { t.snooze = 0; saveTask(t); } }); } break;
    case 'stuck': S.stuck = !S.stuck; S.stuckWhy = ''; renderToday(); break;
    case 'why': S.stuckWhy = v; logStuck(v); renderToday(); break;
    case 'break': if (t) { S.stuck = false; breakdown(t.id); } break;
    case 'open': if (t) openDrawer(t.id); break;
    case 'focus': if (t) { S.focusId = t.id; S.stuck = false; t.snooze = 0; saveTask(t); scrollTo({ top: 0, behavior: 'smooth' }); } break;
    case 'energy': S.set.energy = S.set.energy === v && S.set.energyDate === today() ? '' : v; S.set.energyDate = today(); saveSet(); renderAll(); break;
    case 'avail': S.set.avail = +S.set.avail === +v && S.set.availDate === today() ? 0 : +v; S.set.availDate = today(); saveSet(); renderAll(); break;
    case 'showdone': S.showDone = !S.showDone; renderAll(); break;
    case 'close': closeAll(); break;
    case 'settings': $('#modal').hidden = false; $('#scrim').hidden = false; renderSettings(); break;
    case 'skin': if (v !== 'custom') S.set.lastPreset = v; else if (S.set.skin !== 'custom') S.set.lastPreset = S.set.skin; S.set.skin = v; if (v === 'custom' && !S.set.custom) S.set.custom = { ...CUSTOM_DEF }; applySkin(v); saveSet(); renderSettings(); break;
    case 'cpat': setCustom({ pattern: v }, true); break;
    case 'cfont': setCustom({ font: v }, true); break;
    case 'crad': setCustom({ radius: +v }, true); break;
    case 'creset': setCustom({ ...CUSTOM_DEF }, true); break;
    case 'cfrom': { const prev = S.set.lastPreset || 'scrapbook', cs = getComputedStyle(document.documentElement); applySkin(prev); const g = n => cs.getPropertyValue(n).trim(); const pick = { bg: g('--bg'), paper: g('--paper'), ink: g('--ink'), acc: g('--acc'), acc2: g('--acc2') }; for (const k in pick) { if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(pick[k])) pick[k] = toHex(hex(pick[k])); else delete pick[k]; } setCustom(pick, true); toast(`Copied the colours from ${(SKINS.find(s => s[0] === prev) || [0, 'Scrapbook'])[1]}. Now make it yours.`); break; }
    case 'invites': $('#modal').hidden = false; $('#scrim').hidden = false; renderInvites(); break;
    case 'mkinv': (async () => { const note = ($('#invNote') && $('#invNote').value.trim().slice(0, 40)) || null; let err;
      for (let k = 0; k < 3; k++) { const code = newInviteCode(); ({ error: err } = await sb.from('invite_codes').insert({ code, note })); if (!err) { await renderInvites(); toast(`Code ready${note ? ' for ' + note : ''}: ${code}`); return; } }
      toast('Couldn\u2019t make a code. Try again.'); })(); break;
    case 'sendinv': { const url = location.origin + location.pathname, text = inviteText(v); if (navigator.share) navigator.share({ title: 'Your Little Helper', text, url }).catch(() => {}); else navigator.clipboard.writeText(text + ' ' + url).then(() => toast('Invite copied. Paste it in a message.'), () => toast(v)); break; }
    case 'copyinv': navigator.clipboard.writeText(v).then(() => toast('Code copied.'), () => toast(v)); break;
    case 'delinv': (async () => { const { error } = await sb.from('invite_codes').delete().eq('code', v).is('used_at', null); toast(error ? 'Couldn\u2019t delete it.' : 'Code deleted. It won\u2019t work now.'); renderInvites(); })(); break;
    case 'share': if (CFG.inviteOnly) { $('#modal').hidden = false; $('#scrim').hidden = false; renderInvites(); break; } { const url = location.origin + location.pathname, text = 'I\u2019m using Your Little Helper, an ADHD-friendly planner that breaks tasks into tiny steps. Make your own private account' + ':'; if (navigator.share) navigator.share({ title: 'Your Little Helper', text, url }).catch(() => {}); else navigator.clipboard.writeText(text + ' ' + url).then(() => toast('Invite copied. Paste it anywhere.'), () => toast(url)); break; }
    case 'copylink': navigator.clipboard.writeText(location.origin + location.pathname).then(() => toast('Link copied.'), () => toast(location.origin + location.pathname)); break;
    case 'sN': S.set.todayN = +v; saveSet(); renderSettings(); renderAll(); break;
    case 'sSp': S.set.sprint = +v; saveSet(); renderSettings(); renderAll(); break;
    case 'notif': (async () => { try { await Notification.requestPermission(); } catch {} renderSettings(); if (Notification.permission === 'granted') notify('Notifications: on \u2705', 'Now go do one tiny thing.'); })(); break;
    case 'notiftest': notify('Stop doom scrolling. Your task is calling.', 'This is what a reminder looks like. Tiny step: breathe. Then go.', 'test'); break;
    case 'install': if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.finally(() => { deferredInstall = null; $$('.installBtn').forEach(b => b.hidden = true); if (!$('#modal').hidden) renderSettings(); }); } else { $('#modal').hidden = false; $('#scrim').hidden = false; renderSettings(); } break;
    case 'copy': { const data = JSON.stringify({ tasks: Object.values(S.tasks), money: Object.values(S.money), settings: S.set }, null, 2); navigator.clipboard.writeText(data).then(() => toast('Copied your data.'), () => toast('Couldn’t copy here.')); break; }
    case 'calprev': case 'calnext': { const [y, m] = S.cal.split('-').map(Number); S.cal = ymd(new Date(y, m - 1 + (a === 'calnext' ? 1 : -1), 1)).slice(0, 7); renderCal(); break; }
    case 'caltoday': S.cal = today().slice(0, 7); S.calSel = today(); renderCal(); break;
    case 'calday': S.calSel = el.dataset.d; renderCal(); if (matchMedia('(max-width:900px)').matches) $('#dayp').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); break;
    case 'caladd': $('#qaDue').value = el.dataset.d; $('#more').hidden = false; $('#moreBtn').setAttribute('aria-expanded', 'true'); scrollTo({ top: 0, behavior: 'smooth' }); $('#qaIn').focus(); break;
    case 'jprev': loadJ(addDays(S.jDate, -1)); break;
    case 'jnext': loadJ(addDays(S.jDate, 1)); break;
    case 'jtoday': loadJ(today()); break;
    case 'jmood': if (S.j) { S.j.mood = S.j.mood === v ? '' : v; saveJ(); renderJ(); } break;
    case 'jen': if (S.j) { S.j.energy = S.j.energy === v ? '' : v; saveJ(); renderJ(); } break;
    case 'joydel': if (S.j) { S.j.joys.splice(+el.dataset.i, 1); saveJ(); renderJ(); } break;
    case 'jtask': if (S.j && S.j.tomorrow.trim()) { const o = parseQuick(S.j.tomorrow); if (!o.due) o.due = addDays(S.jDate, 1); const nt = addTask(o); toast(`Added for ${fmtDue(nt).txt || 'tomorrow'}.`); } break;
    case 'dimp': if (t) { t.imp = +v; t.impSet = true; saveTask(t); renderDrawer(); } break;
    case 'den': if (t) { t.energy = v; t.enSet = true; saveTask(t); renderDrawer(); } break;
    case 'lstep': if (t) { const s = (t.steps || []).find(x => x.id === (el.dataset.sid || el.closest('[data-sid]').dataset.sid)); if (!s) break;
      if (!s.done && s !== nextStep(t)) { /* doing a later step first is fine */ }
      s.done = !s.done;
      if (s.done && catOf(t) === 'Bills' && !(+t.amount > 0) && /amount|balance/i.test(s.t)) setTimeout(() => askAmount(t), 300);
      if (s.done) { burst(el); if (!nextStep(t)) { complete(t, el); break; } if (S.tmode === 'steps') toast(`Nice. Next for “${t.title}”: ${nextStep(t).t}`); }
      else if (t.done) { t.done = false; t.doneAt = 0; }
      saveTask(t); } break;
    case 'tmode': S.tmode = v; renderAll(); break;
    case 'stepchk': if (t) { const s = (t.steps || []).find(x => x.id === el.closest('[data-sid]').dataset.sid); if (s) { s.done = !s.done; if (s.done) burst(el); saveTask(t); renderDrawer(); } } break;
    case 'stepdel': if (t) { t.steps = (t.steps || []).filter(x => x.id !== el.closest('[data-sid]').dataset.sid); saveTask(t); renderDrawer(); } break;
    case 'del': if (t) { if (el.dataset.sure) { const keep = clean(t); closeAll(); delTask(t.id); toast('Deleted.', { label: 'Undo', fn: () => saveTask(keep) }); } else { el.dataset.sure = '1'; el.textContent = 'Tap again to delete'; } } break;
    case 'tpause': { const tm = S.timer; if (tm.paused != null) { tm.end = Date.now() + tm.paused; tm.paused = null; } else tm.paused = Math.max(0, tm.end - Date.now()); LS.set('timer', tm); drawTimer(); break; }
    case 'tplus': S.timer.end += 300000; if (S.timer.paused != null) S.timer.paused += 300000; LS.set('timer', S.timer); drawTimer(); break;
    case 'tstop': S.timer = null; LS.set('timer', null); drawTimer(); break;
    case 'tmore': S.timer = { ...S.timer, end: Date.now() + 300000, ask: false, paused: null }; LS.set('timer', S.timer); drawTimer(); break;
    case 'tyes': { const tt = S.tasks[S.timer.id]; S.timer = null; LS.set('timer', null); drawTimer(); if (tt && !tt.done) stepDone(tt, el); else toast('Nice work.'); break; }
    case 'tbreak': { const tt = S.tasks[S.timer.id]; if (tt && !tt.done) stepDone(tt, el); S.timer = null; LS.set('timer', null); drawTimer(); location.hash = '#breaks'; setTimeout(randomGame, 50); break; }
    case 'savetpl': if (t) { const k = t.cat || 'other'; S.set.templates = { ...(S.set.templates || {}), [k]: window.Brain.toTemplate(t) }; saveSet(); toast(`Saved. New “${window.Brain.labelFor(k) || 'other'}” tasks will use these steps.`); } break;
    case 'deltpl': { const tp = { ...(S.set.templates || {}) }; delete tp[v]; S.set.templates = tp; saveSet(); renderSettings(); break; }
    case 'sTC': S.set.titleCase = v; saveSet(); renderSettings(); break;
    case 'game': openGame(v); break;
    case 'mprev': S.mMonth = shiftYm(S.mMonth, -1); renderMoneyView(); break;
    case 'mnext': S.mMonth = shiftYm(S.mMonth, 1); renderMoneyView(); break;
    case 'mnow': S.mMonth = today().slice(0, 7); renderMoneyView(); break;
    case 'mmode': S.mMode = v; renderMoneyView(); break;
    case 'mall': S.mAll = !S.mAll; renderMoneyView(); break;
    case 'mkind': S.mKind = v; renderMoneyView(); break;
    case 'setbudget': S.mBudgetEdit = !S.mBudgetEdit; renderMoneyView(); break;
    case 'catbud': S.mCatEdit = !S.mCatEdit; renderMoneyView(); break;
    case 'addrec': S.mRecAdd = !S.mRecAdd; renderMoneyView(); break;
    case 'rday': if (t && t.repeat) { const d = +v; let ds = [...(t.repeat.days || [])]; ds = ds.includes(d) ? ds.filter(x => x !== d) : [...ds, d]; if (!ds.length) { toast('Pick at least one day.'); break; } ds.sort((a, b) => a - b); t.repeat = { ...t.repeat, days: ds };
      if (!t.due || !ds.includes(pYmd(t.due).getDay()) || t.due < today()) { t.due = window.Brain.firstOn(ds, today()); t.notified = false; }
      saveTask(t); renderDrawer(); } break;
    case 'pushon': el.disabled = true; pushOn().then(() => { toast('Phone notifications are on.'); notify('You\u2019re in! \u{1F389}', 'Reminders will show up here. No more \u201COh no, that was due today?\u201D', 'test'); }).catch(e => toast(String(e && e.message) === 'denied' ? 'Notifications were blocked. You can allow them in your browser or phone settings.' : 'Couldn\u2019t turn them on. Try again in a moment.')).finally(() => { el.disabled = false; pushBanner(); if (!$('#modal').hidden) renderSettings(); }); break;
    case 'pushoff': pushOff().then(() => { toast('Turned off on this device.'); renderSettings(); }); break;
    case 'pushtest': pushTest().then(n => toast(n ? 'Test sent. It should pop up in a few seconds.' : 'Nothing was sent. Try turning notifications off and on again.')).catch(() => toast('Couldn\u2019t send a test right now.')); break;
    case 'pushlater': LS.set('pushAsked', true); $('#pushAsk').hidden = true; break;
    case 'setamt': if (t) askAmount(t); break;
    case 'billpaid': if (t) { if (+t.amount > 0) complete(t, el); else askAmount(t, tt => complete(tt, el)); } break;
    case 'askskip': closeAsk(); break;
    case 'delmoney': delMoney(v); renderMoney(); if (S.view === 'money') renderMoneyView(); break;
    case 'randbreak': e.preventDefault(); if (location.hash !== '#breaks') location.hash = '#breaks'; setTimeout(randomGame, 30); break;
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.cc) { renderSettings(); return; }
  if (el.dataset.cb) { const cb = { ...(S.set.catBudgets || {}) }; const v = +el.value; if (v > 0) cb[el.dataset.cb] = v; else delete cb[el.dataset.cb]; S.set.catBudgets = cb; saveSet(); return; }
  if (el.dataset.f) {
    const t = S.tasks[S.openId]; if (!t) return; const f = el.dataset.f; let v = el.value;
    if (f === 'title') { v = v.trim(); if (!v) { el.value = t.title; return; } }
    if (f === 'est') { v = clampI(v, 5, 1440, 30); t.estSet = true; }
    if (f === 'remind') v = +v;
    if (f === 'repeat') {
      const [n, u] = v.split(':'); v = u ? { n: +n, unit: u } : null;
      if (v && v.unit === 'days') { v.days = [t.due ? pYmd(t.due).getDay() : new Date().getDay()]; }
      if (v && !t.due) t.due = today();
    }
    if (f === 'link') { v = v.trim(); if (v && !/^https?:\/\//i.test(v)) v = 'https://' + v; }
    if (f === 'amount') { v = Math.max(0, Math.round((parseFloat(v) || 0) * 100) / 100); if (t.done && S.money['b' + t.id]) saveMoney({ ...S.money['b' + t.id], amount: v }); }
    t[f] = v; if (['due', 'time', 'remind'].includes(f)) t.notified = false; saveTask(t); if (f === 'catName' || f === 'link' || f === 'repeat') renderDrawer(); return;
  }
  if (el.dataset.st) { const t = S.tasks[S.openId]; const s = t && (t.steps || []).find(x => x.id === el.closest('[data-sid]').dataset.sid); if (!s) return; if (el.dataset.st === 't') { if (el.value.trim()) s.t = el.value.trim(); else el.value = s.t; } else s.m = clampI(el.value, 1, 240, 5); saveTask(t); return; }
  if (el.dataset.s) { const k = el.dataset.s; S.set[k] = el.type === 'checkbox' ? el.checked : (k === 'remind' || k === 'budget') ? +el.value : el.value; saveSet(); if (k === 'budget') renderMoney(); if (k === 'breakAfter') drawTimer(); return; }
  if (el.id === 'pf') { S.pf = el.value; renderAll(); }
  if (el.id === 'qaRep') { $('#qaDaysW').hidden = el.value !== '1:days'; drawQaDays(); }
  if (el.closest && el.closest('#more')) preview();
});
document.addEventListener('input', e => { const el = e.target; if (el.dataset.cc) { setCustom({ [el.dataset.cc]: el.value }); return; } if (el.id === 'qaIn' || (el.closest && el.closest('#more'))) preview(); if (el.dataset.j && S.j) { S.j[el.dataset.j] = el.value; saveJ(); } if (el.id === 'q') { S.q = el.value; renderAll(); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && (!$('#drawer').hidden || !$('#modal').hidden)) closeAll();
  if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey && !$('#shell').hidden && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); scrollTo({ top: 0 }); $('#qaIn').focus(); }
});
setInterval(timerTick, 1000); setInterval(remTick, 20000);
let lastDay = today(); setInterval(() => { if (today() !== lastDay) { lastDay = today(); renderAll(); } }, 60000);
drawTimer();
$('#qaCat').insertAdjacentHTML('beforeend', window.Brain.cats.map(c => `<option>${esc(c)}</option>`).join(''));
$('#qaIn').addEventListener('focus', syncChips); $('#qaIn').addEventListener('blur', () => setTimeout(syncChips, 150));
boot();
})();
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'invNote') { e.preventDefault(); const b = document.querySelector('[data-a="mkinv"]'); if (b) b.click(); } });
